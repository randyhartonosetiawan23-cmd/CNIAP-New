//! Syslog Receiver Service
//!
//! High-performance UDP Syslog listener for MikroTik DNS logs.
//! Parses logs using Regex and batches inserts to PostgreSQL.

use chrono::Utc;
use dashmap::DashMap;
use regex::Regex;
use sqlx::{Pool, Postgres};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::net::UdpSocket;
use tokio::sync::mpsc;
use tracing::{debug, error, info, warn};

use crate::services::syslog::models::{DHCPLog, DNSLog};

/// Syslog Receiver Service
/// Binds to UDP port and parses incoming DNS logs from MikroTik
pub struct SyslogService {
    dns_db_pool: Pool<Postgres>,
    dhcp_db_pool: Option<Pool<Postgres>>,
    bind_address: String,
    dns_dedup: Arc<DashMap<String, Instant>>,
}

impl SyslogService {
    /// Reuse existing pools to avoid separate connection managers during collector startup.
    pub fn from_pools(
        dns_db_pool: Pool<Postgres>,
        dhcp_db_pool: Option<Pool<Postgres>>,
        port: u16,
    ) -> Self {
        Self {
            dns_db_pool,
            dhcp_db_pool,
            bind_address: format!("0.0.0.0:{}", port),
            dns_dedup: Arc::new(DashMap::new()),
        }
    }

    pub async fn start(&self) -> anyhow::Result<()> {
        let socket = UdpSocket::bind(&self.bind_address).await?;
        info!("📡 Syslog Receiver listening on UDP {}", self.bind_address);

        let mut buf = [0u8; 2048];

        // [2026-05-12] Antigravity
        // CHANGE  : Rewritten DNS regex to match actual MikroTik RouterOS log format (captured from live hardware)
        // REASON  : Previous regex matched hypothetical format -- live router emits a different format entirely
        // IMPACT  : traffic_dns_logs table, L7 domain forensics, all DNS-based user telemetry
        // REF     : RAW SYSLOG capture: "dns query from 10.20.0.162: #5147888 macclog002-as.rj.link. AAAA"
        //
        // Live MikroTik DNS format (two variants observed):
        //   Variant A: "dns query from <IP>: #<id> <domain>. <TYPE>"
        //   Variant B: "dns,packet --- got query from <IP>:<PORT>:"  (followed by detail lines, no domain on this line)
        //
        // We capture Variant A only — it has both IP and domain in a single line.
        let dns_regex = Regex::new(
            r"dns query from\s+(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}):\s+#\d+\s+([\w\.\-]+?)\.?\s+(\w+)\s*$",
        )
        .expect("Invalid DNS Regex");

        // [2026-05-12] Antigravity
        // Regex for MikroTik DHCP Log (Case-insensitive)
        // Example: <13>May 12 11:00:00 MikroTik dhcp,info Assigned 192.168.1.254 to BA:20:D5:6A:A3:E4 from host iPhone
        let dhcp_regex = Regex::new(
            r"(?i)dhcp(?:,info)?.*assigned\s+(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})\s+to\s+([0-9A-Fa-f:]{17})\s+from\s+host\s+([^\s,]+)",
        )
        .expect("Invalid DHCP Regex");

        let (tx, rx) = mpsc::channel::<DNSLog>(5000);
        let (dhcp_tx, dhcp_rx) = mpsc::channel::<DHCPLog>(1000);

        let pool = self.dns_db_pool.clone();
        let pool_dhcp = self.dhcp_db_pool.clone();

        // Spawn database writer tasks
        tokio::spawn(async move {
            Self::batch_writer(pool, rx).await;
        });

        if let Some(pool_dhcp) = pool_dhcp {
            tokio::spawn(async move {
                Self::dhcp_writer(pool_dhcp, dhcp_rx).await;
            });
        } else {
            info!("Syslog DHCP writer disabled (DB pool unavailable)");
        }

        loop {
            match socket.recv_from(&mut buf).await {
                Ok((size, src)) => {
                    let nas_ip = src.ip().to_string();
                    if let Ok(log_line) = std::str::from_utf8(&buf[..size]) {
                        // [2026-05-18] engineer@sistem.id
                        // CHANGE  : Downgraded RAW SYSLOG logging from info to debug
                        // REASON  : RouterOS sends thousands of DNS/packet logs per minute.
                        //           Formatting these at info level caused significant CPU burn
                        //           (string allocation + tracing overhead on every UDP packet).
                        // IMPACT  : RAW SYSLOG lines no longer appear at RUST_LOG=info (production).
                        //           Still visible at RUST_LOG=debug for dev troubleshooting.
                        // REF     : none
                        debug!("[RAW SYSLOG] [{}] {}", nas_ip, log_line);
                        // ─── DNS Telemetry ────────────────────────────────────
                        if log_line.contains("dns") {
                            if let Some(captures) = dns_regex.captures(log_line) {
                                if let (Some(ip), Some(domain), Some(qtype)) =
                                    (captures.get(1), captures.get(2), captures.get(3))
                                {
                                    let dedup_key =
                                        format!("{}:{}:{}", nas_ip, ip.as_str(), domain.as_str());
                                    let now = Instant::now();
                                    let is_dup = self
                                        .dns_dedup
                                        .get(&dedup_key)
                                        .map(|v| now.duration_since(*v) < Duration::from_secs(30))
                                        .unwrap_or(false);
                                    if is_dup {
                                        debug!("[SYSLOG DNS] Dedup skip: {}", dedup_key);
                                    } else {
                                        self.dns_dedup.insert(dedup_key, now);
                                        // Prune stale entries periodically
                                        if self.dns_dedup.len() > 10_000 {
                                            self.dns_dedup.retain(|_, v| {
                                                now.duration_since(*v) < Duration::from_secs(60)
                                            });
                                        }
                                        let log = DNSLog {
                                            timestamp: Utc::now(),
                                            nas_ip: nas_ip.clone(),
                                            client_ip: ip.as_str().to_string(),
                                            domain: domain.as_str().to_string(),
                                            query_type: qtype.as_str().to_string(),
                                            syslog_facility: None,
                                            syslog_severity: None,
                                        };

                                        if tx.send(log).await.is_err() {
                                            crate::metrics::inc_dns_queue_drops();
                                        }
                                    }
                                }
                            } else {
                                crate::metrics::inc_dns_parse_errors();
                            }
                        }

                        // ─── DHCP Telemetry (Device Naming) ───────────────────
                        if log_line.contains("dhcp") {
                            if let Some(captures) = dhcp_regex.captures(log_line) {
                                if let (Some(ip), Some(mac), Some(host)) =
                                    (captures.get(1), captures.get(2), captures.get(3))
                                {
                                    let log = DHCPLog {
                                        timestamp: Utc::now(),
                                        client_ip: ip.as_str().to_string(),
                                        mac: mac.as_str().to_uppercase().to_string(),
                                        hostname: host.as_str().to_string(),
                                    };

                                    let _ = dhcp_tx.send(log).await;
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
        // [2026-06-02] Codex
        // CHANGE  : Reduce DNS batch size and flush cadence to shorten each write transaction.
        // REASON  : Large multi-row inserts were holding the syslog pool for several seconds under load.
        // IMPACT  : traffic_dns_logs inserts complete in smaller units and release the dedicated pool sooner.
        // REF     : DATABASE-CONNECTION-POOL-OPTIMIZATION
        let mut batch = Vec::with_capacity(50);
        let batch_size = 50;
        let mut interval = tokio::time::interval(tokio::time::Duration::from_secs(5));

        loop {
            tokio::select! {
                Some(log) = rx.recv() => {
                    batch.push(log);
                    if batch.len() >= batch_size {
                        if let Err(e) = Self::flush_batch(&pool, &mut batch).await {
                            crate::metrics::inc_dns_write_errors();
                            error!("Failed to flush DNS logs: {}", e);
                        }
                    }
                }
                _ = interval.tick() => {
                    if !batch.is_empty() {
                        if let Err(e) = Self::flush_batch(&pool, &mut batch).await {
                            crate::metrics::inc_dns_write_errors();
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

        let batch_len = batch.len();
        let mut query_builder = sqlx::QueryBuilder::new(
            "INSERT INTO traffic_dns_logs (timestamp, nas_ip, client_ip, domain, query_type) ",
        );

        query_builder.push_values(batch.drain(..), |mut b, log| {
            b.push_bind(log.timestamp)
                .push_bind(log.nas_ip)
                .push_bind(log.client_ip)
                .push_bind(log.domain)
                .push_bind(log.query_type);
        });

        // [2026-06-04] Codex
        // CHANGE  : Remove explicit DNS telemetry transaction wrapping and synchronous_commit override.
        // REASON  : DEV audit snapshots showed small DNS inserts pausing after `BEGIN`/`SET LOCAL`, which left PgBouncer-backed sessions idle in transaction and amplified SQLx acquire timeouts.
        // IMPACT  : DNS inserts use default Postgres transaction handling, improving stability without altering table shape or ingest semantics.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-04
        // [2026-06-05] Codex
        // CHANGE  : Mark syslog DNS batch inserts as non-persistent SQLx statements.
        // REASON  : PgBouncer transaction pooling cannot safely retain SQLx prepared statement state between server connections.
        // IMPACT  : DNS log writes avoid prepared-statement reuse; query shape and schema remain unchanged.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-05
        // [2026-06-05] Codex
        // CHANGE  : Add slow-path instrumentation around DNS telemetry writes.
        // REASON  : DEV audit showed Postgres sessions idle server-side while SQLx futures still held pool slots; duration and pool state are needed before further tuning.
        // IMPACT  : Logs only when DNS write latency exceeds 2s; no ingest/schema/API behavior change.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-05
        let mut backoff_ms = 100u64;
        for attempt in 0..=3 {
            let started = Instant::now();
            let acquire_started = Instant::now();
            let conn_result = pool.acquire().await;
            let acquire_elapsed = acquire_started.elapsed();
            let mut conn = match conn_result {
                Ok(c) => c,
                Err(e) => {
                    if attempt < 3 {
                        warn!(
                            "[SYSLOG DNS] acquire failed (attempt {}): {}, retrying in {}ms",
                            attempt + 1,
                            e,
                            backoff_ms
                        );
                        tokio::time::sleep(Duration::from_millis(backoff_ms)).await;
                        backoff_ms *= 2;
                        continue;
                    }
                    return Err(e.into());
                },
            };
            let execute_started = Instant::now();
            let result = query_builder
                .build()
                .persistent(false)
                .execute(&mut *conn)
                .await;
            let execute_elapsed = execute_started.elapsed();
            let elapsed = started.elapsed();
            match result {
                Ok(result) => {
                    if elapsed.as_secs_f64() > 2.0 {
                        warn!(
                            target: "cniap_engine::db_latency",
                            "[db_latency] writer=syslog-dns batch_size={} rows_affected={} total_ms={} acquire_ms={} execute_ms={} pool_size={} pool_idle={}",
                            batch_len,
                            result.rows_affected(),
                            elapsed.as_millis(),
                            acquire_elapsed.as_millis(),
                            execute_elapsed.as_millis(),
                            pool.size(),
                            pool.num_idle()
                        );
                    }
                    debug!("Flushed DNS logs batch to DB");
                    return Ok(());
                },
                Err(e) => {
                    if attempt < 3 {
                        warn!(
                            "[SYSLOG DNS] execute failed (attempt {}): {}, retrying in {}ms",
                            attempt + 1,
                            e,
                            backoff_ms
                        );
                        tokio::time::sleep(Duration::from_millis(backoff_ms)).await;
                        backoff_ms *= 2;
                    } else {
                        error!("[SYSLOG DNS] flush failed after 4 attempts: {}", e);
                        return Err(e.into());
                    }
                },
            }
        }
        Ok(())
    }

    /// [2026-05-12] Antigravity
    /// DHCP Writer - Persists device hostnames to device_fingerprints table
    async fn dhcp_writer(pool: Pool<Postgres>, mut rx: mpsc::Receiver<DHCPLog>) {
        while let Some(log) = rx.recv().await {
            let mut backoff_ms = 100u64;
            for attempt in 0..=3u32 {
                match sqlx::query(
                    r#"
                    INSERT INTO device_fingerprints (mac, hostname, last_seen)
                    VALUES ($1, $2, $3)
                    ON CONFLICT (mac) DO UPDATE
                    SET hostname = EXCLUDED.hostname, last_seen = EXCLUDED.last_seen
                    "#,
                )
                .bind(&log.mac)
                .bind(&log.hostname)
                .bind(log.timestamp)
                .execute(&pool)
                .await
                {
                    Ok(_) => {
                        debug!("Upserted DHCP fingerprint for {}", log.mac);
                        break;
                    },
                    Err(e) => {
                        if attempt < 3 {
                            warn!(
                                "[SYSLOG DHCP] write failed (attempt {}): {}, retrying in {}ms",
                                attempt + 1,
                                e,
                                backoff_ms
                            );
                            tokio::time::sleep(Duration::from_millis(backoff_ms)).await;
                            backoff_ms *= 2;
                        } else {
                            error!(
                                "[SYSLOG DHCP] write failed after 4 attempts for {}: {}",
                                log.mac, e
                            );
                        }
                    },
                }
            }
        }
    }
}
