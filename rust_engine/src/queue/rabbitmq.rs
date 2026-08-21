use crate::utils::tls;
use anyhow::Context as _;
use async_rs::Runtime;
use futures_util::stream::StreamExt;
use lapin::{Channel, Connection, options::*, types::FieldTable};
use log::{error, info, warn};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::RwLock;

const EXCHANGE_NAME: &str = "cniap.direct";
const RECONNECT_BASE_DELAY_SECS: u64 = 2;
const MAX_RECONNECT_ATTEMPTS: u32 = 10;
fn rabbitmq_pkcs12_password() -> String {
    if let Ok(path) = std::env::var("RABBITMQ_PKCS12_PASSWORD_FILE") {
        if let Ok(value) = std::fs::read_to_string(path) {
            return value.trim().to_string();
        }
    }

    std::env::var("RABBITMQ_PKCS12_PASSWORD").unwrap_or_else(|_| "changeit".to_string())
}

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

#[derive(Clone)]
pub struct QueueClient {
    url: String,
    connection: Arc<RwLock<Option<Connection>>>,
    channel: Arc<RwLock<Option<Channel>>>,
}

impl QueueClient {
    pub fn new(url: String) -> Self {
        Self {
            url,
            connection: Arc::new(RwLock::new(None)),
            channel: Arc::new(RwLock::new(None)),
        }
    }

    pub async fn connect(&self) -> anyhow::Result<()> {
        if self.channel.read().await.is_some() {
            return Ok(());
        }
        self.connect_with_retry(MAX_RECONNECT_ATTEMPTS).await
    }

    pub async fn ensure_connected(&self) -> anyhow::Result<()> {
        if self.channel.read().await.is_some() {
            return Ok(());
        }
        self.connect_with_retry(3).await
    }

    async fn connect_with_retry(&self, max_attempts: u32) -> anyhow::Result<()> {
        for attempt in 1..=max_attempts {
            if self.channel.read().await.is_some() {
                return Ok(());
            }
            match self.try_connect().await {
                Ok(_) => return Ok(()),
                Err(e) => {
                    if attempt == max_attempts {
                        error!("[queue] Failed to connect after {max_attempts} attempts: {e}");
                        return Err(e);
                    }
                    let delay = Duration::from_secs(RECONNECT_BASE_DELAY_SECS * attempt as u64);
                    warn!(
                        "[queue] Connection attempt {attempt}/{max_attempts} failed, retrying in {delay:?}: {e}"
                    );
                    tokio::time::sleep(delay).await;
                },
            }
        }
        unreachable!()
    }

    async fn try_connect(&self) -> anyhow::Result<()> {
        info!("[queue] Connecting to RabbitMQ...");

        let conn = if self.url.starts_with("amqps://") {
            info!("[queue] Using AMQPS mTLS connection");

            let amqps_result = async {
                let pfx_der = tokio::fs::read("/app/certs/rabbitmq/client.p12")
                    .await
                    .context("Failed to read RabbitMQ client PKCS12 certificate")?;
                let ca_pem = tokio::fs::read_to_string("/app/certs/rabbitmq/ca.crt")
                    .await
                    .context("Failed to read RabbitMQ CA certificate")?;

                let config = lapin::tcp::OwnedTLSConfig {
                    identity: Some(lapin::tcp::OwnedIdentity::PKCS12 {
                        der: pfx_der,
                        password: rabbitmq_pkcs12_password(),
                    }),
                    cert_chain: Some(ca_pem),
                };

                Connection::connect_with_config(
                    &self.url,
                    Default::default(),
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
                        Connection::connect(&fallback_url, Default::default())
                            .await
                            .context("Failed to connect to RabbitMQ fallback (AMQP)")?
                    } else {
                        return Err(e);
                    }
                },
            }
        } else {
            Connection::connect(&self.url, Default::default())
                .await
                .context("Failed to connect to RabbitMQ")?
        };

        let channel = conn
            .create_channel()
            .await
            .context("Failed to create channel")?;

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

    #[allow(dead_code)]
    async fn create_rustls_config(&self) -> anyhow::Result<rustls::ClientConfig> {
        let cert_path = "/app/certs/rabbitmq/client.crt";
        let key_path = "/app/certs/rabbitmq/client.key";
        let ca_path = "/app/certs/rabbitmq/ca.crt";

        let mut root_store = rustls::RootCertStore::empty();
        let ca_certs = tls::load_certs(ca_path)?;
        for cert in ca_certs {
            root_store
                .add(cert)
                .context("Failed to add CA certificate to root store")?;
        }

        let client_certs = tls::load_certs(cert_path)?;
        let private_key = tls::load_private_key(key_path)?;

        let config = rustls::ClientConfig::builder()
            .with_root_certificates(root_store)
            .with_client_auth_cert(client_certs, private_key)
            .context("Failed to configure client authentication")?;
        Ok(config)
    }

    pub async fn publish<T: Serialize>(
        &self,
        queue: &str,
        message_type: &str,
        payload: &T,
    ) -> anyhow::Result<()> {
        self.ensure_connected().await?;

        let channel_guard = self.channel.read().await;
        let channel = channel_guard.as_ref().context("Channel not initialized")?;

        let envelope = MessageEnvelope {
            message_id: uuid::Uuid::new_v4().to_string(),
            source: "rust_engine".to_string(),
            destination: "fastapi".to_string(),
            message_type: message_type.to_string(),
            timestamp: chrono::Utc::now().to_rfc3339(),
            payload,
            correlation_id: None,
        };

        let body = serde_json::to_vec(&envelope).context("Failed to serialize message")?;

        match channel
            .basic_publish(
                EXCHANGE_NAME.into(),
                queue.into(),
                BasicPublishOptions::default(),
                &body,
                lapin::BasicProperties::default()
                    .with_delivery_mode(2)
                    .with_content_type("application/json".into()),
            )
            .await
        {
            Ok(confirm) => {
                confirm.await.context("Failed to confirm publish")?;
            },
            Err(e) => {
                warn!("[queue] Publish failed, resetting channel: {e}");
                *self.channel.write().await = None;
                return Err(e.into());
            },
        }

        info!("[queue] Published message to {}", queue);
        Ok(())
    }

    /// Publish to an explicit exchange/routing-key pair (ADR-0004 lifecycle events).
    /// Mirrors `publish` semantics: persistent delivery, publisher confirms, and
    /// channel reset on failure so the next call reconnects transparently.
    pub async fn publish_to<T: Serialize>(
        &self,
        exchange: &str,
        routing_key: &str,
        message_type: &str,
        payload: &T,
    ) -> anyhow::Result<()> {
        self.ensure_connected().await?;

        let channel_guard = self.channel.read().await;
        let channel = channel_guard.as_ref().context("Channel not initialized")?;

        let envelope = MessageEnvelope {
            message_id: uuid::Uuid::new_v4().to_string(),
            source: "rust_engine".to_string(),
            destination: "fastapi".to_string(),
            message_type: message_type.to_string(),
            timestamp: chrono::Utc::now().to_rfc3339(),
            payload,
            correlation_id: None,
        };

        let body = serde_json::to_vec(&envelope).context("Failed to serialize message")?;

        match channel
            .basic_publish(
                exchange.into(),
                routing_key.into(),
                BasicPublishOptions::default(),
                &body,
                lapin::BasicProperties::default()
                    .with_delivery_mode(2)
                    .with_content_type("application/json".into()),
            )
            .await
        {
            Ok(confirm) => {
                confirm.await.context("Failed to confirm publish")?;
            },
            Err(e) => {
                warn!("[queue] Publish failed, resetting channel: {e}");
                *self.channel.write().await = None;
                return Err(e.into());
            },
        }

        info!(
            "[queue] Published {} to exchange={} routing_key={}",
            message_type, exchange, routing_key
        );
        Ok(())
    }

    pub async fn consume<F>(&self, queue: &str, mut handler: F) -> anyhow::Result<()>
    where
        F: FnMut(Vec<u8>) -> anyhow::Result<()> + Send + 'static,
    {
        self.ensure_connected().await?;

        let channel_guard = self.channel.read().await;
        let channel = channel_guard.as_ref().context("Channel not initialized")?;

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

        channel
            .basic_qos(10, BasicQosOptions::default())
            .await
            .context("Failed to set QoS")?;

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

        tokio::spawn(async move {
            while let Some(delivery) = consumer.next().await {
                match delivery {
                    Ok(delivery) => match handler(delivery.data.clone()) {
                        Ok(_) => {
                            if let Err(e) = delivery.ack(BasicAckOptions::default()).await {
                                error!("[queue] Failed to ack message: {}", e);
                            }
                        },
                        Err(e) => {
                            error!("[queue] Handler error: {}", e);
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
                    },
                    Err(e) => {
                        error!("[queue] Consumer error: {}", e);
                    },
                }
            }
        });

        Ok(())
    }

    #[allow(dead_code)]
    pub async fn close(&self) -> anyhow::Result<()> {
        if let Some(conn) = self.connection.write().await.take() {
            conn.close(200, "Normal shutdown".into())
                .await
                .context("Failed to close connection")?;
        }
        *self.channel.write().await = None;
        info!("[queue] Connection closed");
        Ok(())
    }
}
