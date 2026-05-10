//! # Telemetry Consumer Service
//!
//! Consumes Zabbix telemetry updates from Go Engine via RabbitMQ
//! and persists them to TimescaleDB (device_status and device_metrics).

use std::sync::Arc;
use std::time::Duration;

use async_rs::Runtime;
use futures_util::StreamExt;
use lapin::{
    Connection, ConnectionProperties,
    options::{
        BasicAckOptions, BasicConsumeOptions, QueueBindOptions, QueueDeclareOptions,
    },
    types::FieldTable,
};
use sqlx::{PgPool, Row};
use tracing::{error, info, warn};

use crate::config::Config;
use crate::models::TelemetryUpdate;

pub struct TelemetryConsumer {
    pool: PgPool,
    config: Arc<Config>,
}

impl TelemetryConsumer {
    pub fn new(pool: PgPool, config: Arc<Config>) -> Self {
        TelemetryConsumer { pool, config }
    }

    pub async fn start(&self) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        let rabbitmq_url = if self.config.rabbitmq_url.is_empty() {
            "amqp://guest:guest@localhost:5672".to_string()
        } else {
            self.config.rabbitmq_url.clone()
        };

        info!("[telemetry_consumer] Connecting to RabbitMQ: {}", rabbitmq_url);

        // Connect with retry logic following policy_consumer pattern
        let conn = self.connect_with_retry(&rabbitmq_url, 5).await?;
        let channel = conn.create_channel().await?;

        let queue_name = "go.telemetry.nas.update";
        let _queue = channel
            .queue_declare(
                queue_name.into(),
                QueueDeclareOptions {
                    durable: true,
                    ..Default::default()
                },
                FieldTable::default(),
            )
            .await?;

        // [CRITICAL] Bind the queue to the cniap.direct exchange
        // REASON  : Go Engine publishes to the exchange with routing key, so we must bind.
        channel
            .queue_bind(
                queue_name.into(),
                "cniap.direct".into(),
                queue_name.into(),
                QueueBindOptions::default(),
                FieldTable::default(),
            )
            .await?;

        info!("[telemetry_consumer] Subscribed and bound to queue: {}", queue_name);

        let mut consumer = channel
            .basic_consume(
                queue_name.into(),
                "rust_engine_telemetry_consumer".into(),
                BasicConsumeOptions::default(),
                FieldTable::default(),
            )
            .await?;

        while let Some(delivery) = consumer.next().await {
            match delivery {
                Ok(delivery) => {
                    // Go Engine wraps messages in an envelope
                    if let Ok(envelope) = serde_json::from_slice::<serde_json::Value>(&delivery.data) {
                        if let Some(payload) = envelope.get("payload") {
                            if let Ok(update) = serde_json::from_value::<TelemetryUpdate>(payload.clone()) {
                                info!("[telemetry_consumer] Received update for host {}", update.zabbix_host_id);
                                if let Err(e) = self.process_update(update).await {
                                    error!("[telemetry_consumer] Failed to process update: {}", e);
                                }
                            }
                        }
                    }

                    let _ = delivery.ack(BasicAckOptions::default()).await;
                },
                Err(e) => {
                    error!("[telemetry_consumer] Consumer error: {}", e);
                },
            }
        }

        Ok(())
    }

    async fn connect_with_retry(
        &self,
        url: &str,
        max_retries: u32,
    ) -> Result<Connection, Box<dyn std::error::Error + Send + Sync>> {
        let mut retries = 0;
        loop {
            match self.connect_once(url).await {
                Ok(conn) => {
                    info!("[telemetry_consumer] Connected to RabbitMQ");
                    return Ok(conn);
                },
                Err(e) => {
                    retries += 1;
                    if retries >= max_retries {
                        return Err(e);
                    }
                    warn!("[telemetry_consumer] Connection failed (attempt {}/{}): {}. Retrying...", retries, max_retries, e);
                    tokio::time::sleep(Duration::from_secs(2u64.pow(retries))).await;
                },
            }
        }
    }

    async fn connect_once(
        &self,
        url: &str,
    ) -> Result<Connection, Box<dyn std::error::Error + Send + Sync>> {
        let props = ConnectionProperties::default();
        if url.starts_with("amqps://") {
            // [SSL/mTLS] Support standard CNIAP mTLS
            let pfx_der = tokio::fs::read("/app/certs/rabbitmq/client.p12").await?;
            let ca_pem = tokio::fs::read_to_string("/app/certs/rabbitmq/ca.crt").await?;
            let config = lapin::tcp::OwnedTLSConfig {
                identity: Some(lapin::tcp::OwnedIdentity::PKCS12 {
                    der: pfx_der,
                    password: "changeit".to_string(),
                }),
                cert_chain: Some(ca_pem),
            };
            match Connection::connect_with_config(url, props, config, Runtime::tokio_current()).await {
                Ok(conn) => return Ok(conn),
                Err(e) => {
                    if std::env::var("ENVIRONMENT").unwrap_or_default() == "development" {
                        let fallback = url.replace("amqps://", "amqp://").replace(":5671/", ":5672/");
                        warn!("[telemetry_consumer] mTLS failed, falling back to plain AMQP: {}", e);
                        return Ok(Connection::connect(&fallback, ConnectionProperties::default()).await?);
                    }
                    return Err(Box::new(e));
                }
            }
        }
        Ok(Connection::connect(url, props).await?)
    }

    async fn process_update(&self, update: TelemetryUpdate) -> Result<(), sqlx::Error> {
        // 1. Update DeviceStatus (UPSERT)
        let res = sqlx::query(
            r#"
            UPDATE device_status 
            SET 
                is_online = $1,
                cpu_percent = $2,
                memory_percent = $3,
                traffic_in_bps = $4,
                traffic_out_bps = $5,
                latency_ms = $6,
                uptime_seconds = $7,
                last_seen = NOW()
            FROM nas 
            WHERE device_status.nas_id = nas.id 
              AND nas.zabbix_host_id = $8
            RETURNING nas.id, nas.nasname
            "#,
        )
        .bind(update.is_online)
        .bind(update.cpu_percent as f32)
        .bind(update.memory_percent as f32)
        .bind(update.traffic_in_bps)
        .bind(update.traffic_out_bps)
        .bind(update.latency_ms as f32)
        .bind(update.uptime_seconds)
        .bind(update.zabbix_host_id)
        .fetch_optional(&self.pool)
        .await?;

        if let Some(row) = res {
            // [COMPAT] In some CNIAP versions, NAS ID is INT4, not UUID.
            let nas_id: i32 = row.get("id");
            let nasname: String = row.get("nasname");

            // Update assets in NAS table if present
            if update.mac_address.is_some() || update.model.is_some() || update.vendor.is_some() {
                let _ = sqlx::query(
                    r#"
                    UPDATE nas
                    SET
                        management_mac = COALESCE($1, management_mac),
                        model = COALESCE($2, model),
                        firmware_version = COALESCE($3, firmware_version),
                        vendor = COALESCE($4, vendor)
                    WHERE id = $5
                    "#,
                )
                .bind(update.mac_address)
                .bind(update.model)
                .bind(update.firmware_version)
                .bind(update.vendor)
                .bind(nas_id)
                .execute(&self.pool)
                .await;
            }

            sqlx::query(
                r#"
                INSERT INTO device_metrics (
                    time, device_id, device_ip, 
                    cpu_percent, memory_percent, 
                    bytes_in, bytes_out, 
                    packets_in, packets_out,
                    speed_in, speed_out,
                    uptime_seconds, extra
                ) VALUES (
                    NOW(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12
                )
                "#,
            )
            .bind(nas_id)
            .bind(nasname)
            .bind(update.cpu_percent as f32)
            .bind(update.memory_percent as f32)
            .bind(update.traffic_in_bps)
            .bind(update.traffic_out_bps)
            .bind(update.packets_in)
            .bind(update.packets_out)
            .bind(update.speed_in)
            .bind(update.speed_out)
            .bind(update.uptime_seconds)
            .bind(serde_json::json!({
                "source": "go_engine_telemetry",
                "interfaces": update.interfaces
            }))
            .execute(&self.pool)
            .await?;
        }

        Ok(())
    }
}

pub fn spawn_telemetry_consumer(
    pool: PgPool,
    config: Arc<Config>,
) -> tokio::task::JoinHandle<()> {
    tokio::spawn(async move {
        let consumer = TelemetryConsumer::new(pool, config);
        loop {
            if let Err(e) = consumer.start().await {
                error!("[telemetry_consumer] Consumer crashed: {}. Restarting in 5s...", e);
                tokio::time::sleep(Duration::from_secs(5)).await;
            }
        }
    })
}
