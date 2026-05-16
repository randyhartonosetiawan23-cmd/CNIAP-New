//! RabbitMQ queue module for Rust Engine
//!
//! Responsibilities:
//!   - Consume control messages from FastAPI
//!   - Publish flow statistics and top talkers
//!   - Auto-recovery connection with lapin
//!
//! Reference: https://docs.rs/lapin/latest/lapin/

#![allow(dead_code)]

use crate::utils::tls;
use anyhow::Context as _;
use async_rs::Runtime;
use futures_util::stream::StreamExt;
use lapin::{Channel, Connection, ConnectionProperties, options::*, types::FieldTable};
use log::{error, info, warn};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::RwLock;

const EXCHANGE_NAME: &str = "cniap.direct";
const RECONNECT_DELAY_SECS: u64 = 5;

/// Message envelope for all cross-engine messages
#[derive(Debug, Serialize, Deserialize)]
pub struct MessageEnvelope<T> {
    pub message_id: String,
    pub source: String,
    pub destination: String,
    pub message_type: String,
    pub timestamp: String,
    pub payload: T,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub correlation_id: Option<String>,
}

/// Queue client for RabbitMQ communication
#[derive(Clone)]
pub struct QueueClient {
    url: String,
    connection: Arc<RwLock<Option<Connection>>>,
    channel: Arc<RwLock<Option<Channel>>>,
}

impl QueueClient {
    /// Create a new queue client
    pub fn new(url: String) -> Self {
        Self {
            url,
            connection: Arc::new(RwLock::new(None)),
            channel: Arc::new(RwLock::new(None)),
        }
    }

    /// Connect to RabbitMQ with auto-recovery
    pub async fn connect(&self) -> anyhow::Result<()> {
        info!("[queue] Connecting to RabbitMQ...");

        let make_props = || ConnectionProperties::default();

        let conn = if self.url.starts_with("amqps://") {
            info!("[queue] Using AMQPS mTLS connection");

            let amqps_result = async {
                // Load Certificates
                let pfx_der = tokio::fs::read("/app/certs/rabbitmq/client.p12")
                    .await
                    .context("Failed to read RabbitMQ client PKCS12 certificate")?;
                let ca_pem = tokio::fs::read_to_string("/app/certs/rabbitmq/ca.crt")
                    .await
                    .context("Failed to read RabbitMQ CA certificate")?;

                let config = lapin::tcp::OwnedTLSConfig {
                    identity: Some(lapin::tcp::OwnedIdentity::PKCS12 {
                        der: pfx_der,
                        password: "changeit".to_string(),
                    }),
                    cert_chain: Some(ca_pem),
                };

                Connection::connect_with_config(
                    &self.url,
                    make_props(),
                    config,
                    Runtime::tokio_current(),
                )
                .await
                .context("Failed to connect to RabbitMQ (mTLS)")
            }
            .await;

            match amqps_result {
                Ok(conn) => conn,
                Err(e) => {
                    let env =
                        std::env::var("ENVIRONMENT").unwrap_or_else(|_| "development".to_string());

                    if env == "development" {
                        let fallback_url = self
                            .url
                            .replacen("amqps://", "amqp://", 1)
                            .replace(":5671/", ":5672/");
                        warn!(
                            "[queue] AMQPS connection failed: {}. Falling back to AMQP for development.",
                            e
                        );
                        Connection::connect(&fallback_url, make_props())
                            .await
                            .context("Failed to connect to RabbitMQ fallback (AMQP)")?
                    } else {
                        return Err(e);
                    }
                },
            }
        } else {
            Connection::connect(&self.url, make_props())
                .await
                .context("Failed to connect to RabbitMQ")?
        };

        let channel = conn
            .create_channel()
            .await
            .context("Failed to create channel")?;

        // Declare exchange
        channel
            .exchange_declare(
                EXCHANGE_NAME.into(),
                lapin::ExchangeKind::Direct,
                ExchangeDeclareOptions {
                    durable: true,
                    ..Default::default()
                },
                FieldTable::default(),
            )
            .await
            .context("Failed to declare exchange")?;

        *self.connection.write().await = Some(conn);
        *self.channel.write().await = Some(channel);

        info!("[queue] Connected to RabbitMQ");
        Ok(())
    }

    /// Helper to create rustls client configuration for mTLS
    async fn create_rustls_config(&self) -> anyhow::Result<rustls::ClientConfig> {
        let cert_path = "/app/certs/rabbitmq/client.crt";
        let key_path = "/app/certs/rabbitmq/client.key";
        let ca_path = "/app/certs/rabbitmq/ca.crt";

        // 1. Load CA certificates
        let mut root_store = rustls::RootCertStore::empty();
        let ca_certs = tls::load_certs(ca_path)?;
        for cert in ca_certs {
            root_store
                .add(cert)
                .context("Failed to add CA certificate to root store")?;
        }

        // 2. Load client certificate and private key
        let client_certs = tls::load_certs(cert_path)?;
        let private_key = tls::load_private_key(key_path)?;

        // 3. Build config
        let config = rustls::ClientConfig::builder()
            .with_root_certificates(root_store)
            .with_client_auth_cert(client_certs, private_key)
            .context("Failed to configure client authentication")?;
        Ok(config)
    }
    /// Publish a message to a queue
    pub async fn publish<T: Serialize>(
        &self,
        queue: &str,
        message_type: &str,
        payload: &T,
    ) -> anyhow::Result<()> {
        let channel_guard = self.channel.read().await;
        let channel = channel_guard.as_ref().context("Channel not initialized")?;

        // Create envelope
        let envelope = MessageEnvelope {
            message_id: uuid::Uuid::new_v4().to_string(),
            source: "rust_engine".to_string(),
            destination: "fastapi".to_string(),
            message_type: message_type.to_string(),
            timestamp: chrono::Utc::now().to_rfc3339(),
            payload,
            correlation_id: None,
        };

        // Serialize to JSON
        let body = serde_json::to_vec(&envelope).context("Failed to serialize message")?;

        // Publish
        channel
            .basic_publish(
                EXCHANGE_NAME.into(),
                queue.into(),
                BasicPublishOptions::default(),
                &body,
                lapin::BasicProperties::default()
                    .with_delivery_mode(2) // Persistent
                    .with_content_type("application/json".into()),
            )
            .await
            .context("Failed to publish message")?
            .await
            .context("Failed to confirm publish")?;

        info!("[queue] Published message to {}", queue);
        Ok(())
    }

    /// Start consuming from a queue
    pub async fn consume<F>(&self, queue: &str, mut handler: F) -> anyhow::Result<()>
    where
        F: FnMut(Vec<u8>) -> anyhow::Result<()> + Send + 'static,
    {
        let channel_guard = self.channel.read().await;
        let channel = channel_guard.as_ref().context("Channel not initialized")?;

        // Declare queue
        channel
            .queue_declare(
                queue.into(),
                QueueDeclareOptions {
                    durable: true,
                    ..Default::default()
                },
                FieldTable::default(),
            )
            .await
            .context("Failed to declare queue")?;

        // Set QoS
        channel
            .basic_qos(10, BasicQosOptions::default())
            .await
            .context("Failed to set QoS")?;

        // Start consuming
        let mut consumer: lapin::Consumer = channel
            .basic_consume(
                queue.into(),
                "".into(),
                BasicConsumeOptions::default(),
                FieldTable::default(),
            )
            .await
            .context("Failed to start consumer")?;

        info!("[queue] Started consuming from {}", queue);

        // Process messages
        tokio::spawn(async move {
            while let Some(delivery) = consumer.next().await {
                match delivery {
                    Ok(delivery) => {
                        // Call handler
                        match handler(delivery.data.clone()) {
                            Ok(_) => {
                                // Acknowledge
                                if let Err(e) = delivery.ack(BasicAckOptions::default()).await {
                                    error!("[queue] Failed to ack message: {}", e);
                                }
                            },
                            Err(e) => {
                                error!("[queue] Handler error: {}", e);
                                // Nack with requeue
                                if let Err(e) = delivery
                                    .nack(BasicNackOptions {
                                        requeue: true,
                                        ..Default::default()
                                    })
                                    .await
                                {
                                    error!("[queue] Failed to nack message: {}", e);
                                }
                            },
                        }
                    },
                    Err(e) => {
                        error!("[queue] Consumer error: {}", e);
                    },
                }
            }
        });

        Ok(())
    }

    /// Close the connection
    pub async fn close(&self) -> anyhow::Result<()> {
        if let Some(conn) = self.connection.write().await.take() {
            conn.close(200, "Normal shutdown".into())
                .await
                .context("Failed to close connection")?;
        }
        info!("[queue] Connection closed");
        Ok(())
    }
}
