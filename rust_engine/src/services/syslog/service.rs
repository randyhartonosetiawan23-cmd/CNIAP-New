//! Syslog Receiver Service
//!
//! High-performance UDP Syslog listener for MikroTik DNS logs.
//! Parses logs using Regex and batches inserts to PostgreSQL.

use chrono::Utc;
use regex::Regex;
use sqlx::{Pool, Postgres, postgres::PgPoolOptions};
use tokio::net::UdpSocket;
use tokio::sync::mpsc;
use tracing::{debug, error, info};

use crate::services::syslog::models::DNSLog;

/// Syslog Receiver Service
/// Binds to UDP port and parses incoming DNS logs from MikroTik
pub struct SyslogService {
    db_pool: Pool<Postgres>,
    bind_address: String,
}

impl SyslogService {
    /// Create a new Syslog service with a fresh DB pool
    pub async fn new(db_url: &str, port: u16) -> anyhow::Result<Self> {
        let pool = PgPoolOptions::new()
            .max_connections(5)
            .connect(db_url)
            .await?;

        Ok(Self {
            db_pool: pool,
            bind_address: format!("0.0.0.0:{}", port),
        })
    }

    pub async fn start(&self) -> anyhow::Result<()> {
        let socket = UdpSocket::bind(&self.bind_address).await?;
        info!("📡 Syslog Receiver listening on UDP {}", self.bind_address);

        let mut buf = [0u8; 2048];

        // Regex for MikroTik DNS Log
        // Example: <13>Jan  1 12:00:00 MikroTik dns,packet query from 192.168.1.15:1234: is google.com. A
        let dns_regex = Regex::new(
            r"query from\s+(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}):\d+:\s+is\s+([\w\.-]+)\.\s+(\w+)",
        )
        .expect("Invalid Regex");

        let (tx, rx) = mpsc::channel::<DNSLog>(5000);

        let pool = self.db_pool.clone();

        // Spawn database writer task
        tokio::spawn(async move {
            Self::batch_writer(pool, rx).await;
        });

        loop {
            match socket.recv_from(&mut buf).await {
                Ok((size, _src)) => {
                    if let Ok(log_line) = std::str::from_utf8(&buf[..size]) {
                        // Fast filter: only process DNS logs
                        if !log_line.contains("dns") {
                            continue;
                        }

                        if let Some(captures) = dns_regex.captures(log_line) {
                            if let (Some(ip), Some(domain), Some(qtype)) =
                                (captures.get(1), captures.get(2), captures.get(3))
                            {
                                let log = DNSLog {
                                    timestamp: Utc::now(),
                                    client_ip: ip.as_str().to_string(),
                                    domain: domain.as_str().to_string(),
                                    query_type: qtype.as_str().to_string(),
                                    syslog_facility: None,
                                    syslog_severity: None,
                                };

                                if let Err(e) = tx.send(log).await {
                                    error!("Failed to queue DNS log: {}", e);
                                }
                            }
                        }
                    }
                },
                Err(e) => {
                    error!("Error receiving UDP packet: {}", e);
                },
            }
        }
    }

    /// Consumes logs from channel and writes to DB in batches
    async fn batch_writer(pool: Pool<Postgres>, mut rx: mpsc::Receiver<DNSLog>) {
        let mut batch = Vec::with_capacity(100);
        let batch_size = 100;
        let mut interval = tokio::time::interval(tokio::time::Duration::from_secs(5));

        loop {
            tokio::select! {
                Some(log) = rx.recv() => {
                    batch.push(log);
                    if batch.len() >= batch_size {
                        if let Err(e) = Self::flush_batch(&pool, &mut batch).await {
                            error!("Failed to flush DNS logs: {}", e);
                        }
                    }
                }
                _ = interval.tick() => {
                    if !batch.is_empty() {
                        if let Err(e) = Self::flush_batch(&pool, &mut batch).await {
                            error!("Failed to flush DNS logs (interval): {}", e);
                        }
                    }
                }
            }
        }
    }

    async fn flush_batch(pool: &Pool<Postgres>, batch: &mut Vec<DNSLog>) -> anyhow::Result<()> {
        if batch.is_empty() {
            return Ok(());
        }

        let mut query_builder = sqlx::QueryBuilder::new(
            "INSERT INTO traffic_dns_logs (timestamp, client_ip, domain, query_type) ",
        );

        query_builder.push_values(batch.drain(..), |mut b, log| {
            b.push_bind(log.timestamp)
                .push_bind(log.client_ip)
                .push_bind(log.domain)
                .push_bind(log.query_type);
        });

        let query = query_builder.build();
        query.execute(pool).await?;

        debug!("Flushed DNS logs batch to DB");
        Ok(())
    }
}
