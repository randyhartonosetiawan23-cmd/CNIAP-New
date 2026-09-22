//! # Policy Consumer Service
//!
//! RabbitMQ consumer for receiving policy updates from the Python backend.
//!
//! ## Flow
//! 1. Subscribe to `rust.policy.update` queue
//! 2. Deserialize `PolicyUpdateMessage`
//! 3. Update the global `PolicyMatcher` with new rules
//! 4. ACK the message
//!
//! ## Security
//! - Validates message source
//! - Rate-limits rule updates
//! - Logs all changes for audit

// ============================================================
// 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-11] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Prevent RabbitMQ credentials from entering policy-consumer logs.
// REASON      : The configured AMQP URI contains username/password userinfo.
// RISK        : Logging less connection detail can reduce troubleshooting context.
// MITIGATION  : Preserve scheme, host, port, and vhost while removing only userinfo.
// TESTING     : URL-redaction regression test, cargo test, fmt, and clippy.
// APPROVAL    : Pending repository review and rollout approval.
// REF         : SECURITY-RABBITMQ-LOG-REDACTION-2026-09-11
// ============================================================

use std::sync::Arc;
use std::time::Duration;

use async_rs::Runtime;
use futures_util::StreamExt;
use lapin::{
    Connection, ConnectionProperties,
    options::{BasicAckOptions, BasicConsumeOptions, QueueBindOptions, QueueDeclareOptions},
    types::FieldTable,
};
use tokio::sync::RwLock;
use tracing::{error, info, warn};

use crate::config::Config;
use crate::security::{PolicyMatcher, PolicyUpdateMessage};
fn rabbitmq_pkcs12_password() -> String {
    if let Ok(path) = std::env::var("RABBITMQ_PKCS12_PASSWORD_FILE") {
        if let Ok(value) = std::fs::read_to_string(path) {
            return value.trim().to_string();
        }
    }

    std::env::var("RABBITMQ_PKCS12_PASSWORD").unwrap_or_else(|_| "changeit".to_string())
}

fn redact_rabbitmq_url(url: &str) -> String {
    let Some(scheme_end) = url.find("://") else {
        return "<invalid RabbitMQ URL>".to_string();
    };

    let authority_start = scheme_end + 3;
    let authority_end = url[authority_start..]
        .find(['/', '?', '#'])
        .map_or(url.len(), |offset| authority_start + offset);

    let authority = &url[authority_start..authority_end];
    let host_port = authority
        .rsplit_once('@')
        .map_or(authority, |(_, host_port)| host_port);

    format!(
        "{}{}{}",
        &url[..authority_start],
        host_port,
        &url[authority_end..]
    )
}

/// Policy consumer state
pub struct PolicyConsumer {
    matcher: Arc<RwLock<PolicyMatcher>>,
    config: Arc<Config>,
}

impl PolicyConsumer {
    /// Create a new policy consumer
    pub fn new(matcher: Arc<RwLock<PolicyMatcher>>, config: Arc<Config>) -> Self {
        PolicyConsumer { matcher, config }
    }

    /// Start the consumer loop
    pub async fn start(&self) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        let rabbitmq_url = if self.config.rabbitmq_url.is_empty() {
            "amqp://guest:guest@localhost:5672".to_string()
        } else {
            self.config.rabbitmq_url.clone()
        };

        info!(
            "[policy_consumer] Connecting to RabbitMQ: {}",
            redact_rabbitmq_url(&rabbitmq_url)
        );

        // Connect with retry logic
        let conn = self.connect_with_retry(&rabbitmq_url, 5).await?;

        let channel = conn.create_channel().await?;

        // Declare the queue
        let queue_name = "rust.policy.update";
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

        // Bind the queue to the cniap.direct exchange
        channel
            .queue_bind(
                queue_name.into(),
                "cniap.direct".into(),
                queue_name.into(),
                QueueBindOptions::default(),
                FieldTable::default(),
            )
            .await?;

        info!("[policy_consumer] Subscribed to queue: {}", queue_name);

        // Start consuming
        let mut consumer = channel
            .basic_consume(
                queue_name.into(),
                "rust_engine_policy_consumer".into(),
                BasicConsumeOptions::default(),
                FieldTable::default(),
            )
            .await?;

        info!("[policy_consumer] Consumer started, waiting for messages...");

        // Process messages
        while let Some(delivery) = consumer.next().await {
            match delivery {
                Ok(delivery) => {
                    if let Err(e) = self.process_message(&delivery.data).await {
                        error!("[policy_consumer] Failed to process message: {}", e);
                    }

                    // Always ACK to prevent redelivery loops
                    if let Err(e) = delivery.ack(BasicAckOptions::default()).await {
                        error!("[policy_consumer] Failed to ACK message: {}", e);
                    }
                },
                Err(e) => {
                    error!("[policy_consumer] Consumer error: {}", e);
                },
            }
        }

        warn!("[policy_consumer] Consumer loop ended unexpectedly");
        Ok(())
    }

    /// Process a single policy update message
    async fn process_message(&self, data: &[u8]) -> Result<(), String> {
        // [2026-05-18] engineer@sistem.id
        // CHANGE  : Removed blocking println! + stdout flush from message handler
        // REASON  : Called on every policy update message — stdout syscall + flush is wasteful.
        // IMPACT  : Policy consumer message processing overhead eliminated.
        // REF     : none
        tracing::debug!("[policy_consumer] process_message: data_len={}", data.len());
        // [ZERO TRUST] Validate envelope and extract payload
        let (message_id, update) = crate::security::validate_envelope::<PolicyUpdateMessage>(data)
            .map_err(|e| format!("Envelope validation failed: {:?}", e))?;

        info!(
            "[policy_consumer] Received policy update {}: version={}, rules={}",
            message_id,
            update.policy_version,
            update.rules.len()
        );

        // Update the matcher
        let matcher = self.matcher.write().await;
        matcher.update_rules(update);

        info!(
            "[policy_consumer] Policy matcher updated: {} rules loaded",
            matcher.rule_count()
        );

        Ok(())
    }

    /// Connect to RabbitMQ with retry logic
    async fn connect_with_retry(
        &self,
        url: &str,
        max_retries: u32,
    ) -> Result<Connection, Box<dyn std::error::Error + Send + Sync>> {
        let mut retries = 0;

        loop {
            match self.connect_once(url).await {
                Ok(conn) => {
                    info!("[policy_consumer] Connected to RabbitMQ");
                    return Ok(conn);
                },
                Err(e) => {
                    retries += 1;
                    if retries >= max_retries {
                        error!(
                            "[policy_consumer] Failed to connect after {} retries: {}",
                            max_retries, e
                        );
                        return Err(e);
                    }
                    warn!(
                        "[policy_consumer] Connection failed (attempt {}/{}): {}. Retrying...",
                        retries, max_retries, e
                    );
                    tokio::time::sleep(Duration::from_secs(2u64.pow(retries))).await;
                },
            }
        }
    }

    async fn connect_once(
        &self,
        url: &str,
    ) -> Result<Connection, Box<dyn std::error::Error + Send + Sync>> {
        let make_props = || ConnectionProperties::default();

        if url.starts_with("amqps://") {
            info!("[policy_consumer] Using AMQPS mTLS connection");

            let pfx_der = tokio::fs::read("/app/certs/rabbitmq/client.p12").await?;
            let ca_pem = tokio::fs::read_to_string("/app/certs/rabbitmq/ca.crt").await?;

            let config = lapin::tcp::OwnedTLSConfig {
                identity: Some(lapin::tcp::OwnedIdentity::PKCS12 {
                    der: pfx_der,
                    password: rabbitmq_pkcs12_password(),
                }),
                cert_chain: Some(ca_pem),
            };

            match Connection::connect_with_config(
                url,
                make_props(),
                config,
                Runtime::tokio_current(),
            )
            .await
            {
                Ok(conn) => return Ok(conn),
                Err(e) => {
                    let env =
                        std::env::var("ENVIRONMENT").unwrap_or_else(|_| "development".to_string());

                    if env == "development" {
                        let fallback_url = url
                            .replacen("amqps://", "amqp://", 1)
                            .replace(":5671/", ":5672/");
                        warn!(
                            "[policy_consumer] AMQPS connection failed: {}. Falling back to AMQP for development.",
                            e
                        );
                        let conn = Connection::connect(&fallback_url, make_props()).await?;
                        return Ok(conn);
                    }

                    return Err(Box::new(e));
                },
            }
        }

        let conn = Connection::connect(url, make_props()).await?;
        Ok(conn)
    }
}

/// Start the policy consumer in a background task
pub fn spawn_policy_consumer(
    matcher: Arc<RwLock<PolicyMatcher>>,
    config: Arc<Config>,
) -> tokio::task::JoinHandle<()> {
    tokio::spawn(async move {
        let consumer = PolicyConsumer::new(matcher, config);

        loop {
            if let Err(e) = consumer.start().await {
                error!(
                    "[policy_consumer] Consumer crashed: {}. Restarting in 5s...",
                    e
                );
                tokio::time::sleep(Duration::from_secs(5)).await;
            }
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_policy_update_deserialization() {
        // [2026-05-17] engineer@sistem.id
        // CHANGE  : Added missing 'mode' field to the test JSON policy mock
        // REASON  : PolicyRule struct expects 'mode' key; missing key caused deserialization panic
        // IMPACT  : policy_consumer.rs unit tests
        // REF     : none
        let json = r#"{
            "policy_version": 1,
            "rules": [
                {
                    "id": 1,
                    "name": "test_rule",
                    "priority": 10,
                    "action": "deny",
                    "mode": "active",
                    "conditions": [
                        {"field": "dst_ip", "op": "ip_subnet", "value": "10.0.0.0/8"}
                    ]
                }
            ]
        }"#;

        let update: PolicyUpdateMessage = serde_json::from_str(json).unwrap();
        assert_eq!(update.policy_version, 1);
        assert_eq!(update.rules.len(), 1);
        assert_eq!(update.rules[0].name, "test_rule");
        assert_eq!(update.rules[0].mode, "active");
    }
    #[test]
    fn test_redact_rabbitmq_url_removes_credentials_preserves_endpoint() {
        let redacted =
            redact_rabbitmq_url("amqps://policy_user:test%40password@rabbitmq.example:5671/%2f");

        assert_eq!(redacted, "amqps://rabbitmq.example:5671/%2f");
        assert!(!redacted.contains("policy_user"));
        assert!(!redacted.contains("test%40password"));
    }
}
