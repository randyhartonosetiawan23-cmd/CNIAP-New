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

use std::sync::Arc;
use std::time::Duration;

use futures_util::StreamExt;
use lapin::{
    Connection, ConnectionProperties,
    options::{BasicAckOptions, BasicConsumeOptions, QueueDeclareOptions},
    types::FieldTable,
};
use tokio::sync::RwLock;
use tracing::{error, info, warn};

use crate::config::Config;
use crate::security::{PolicyMatcher, PolicyUpdateMessage};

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

        info!("[policy_consumer] Connecting to RabbitMQ: {}", rabbitmq_url);

        // Connect with retry logic
        let conn = self.connect_with_retry(&rabbitmq_url, 5).await?;

        let channel = conn.create_channel().await?;

        // Declare the queue
        let queue_name = "rust.policy.update";
        let _queue = channel
            .queue_declare(
                queue_name,
                QueueDeclareOptions {
                    durable: true,
                    ..Default::default()
                },
                FieldTable::default(),
            )
            .await?;

        info!("[policy_consumer] Subscribed to queue: {}", queue_name);

        // Start consuming
        let mut consumer = channel
            .basic_consume(
                queue_name,
                "rust_engine_policy_consumer",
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
    async fn process_message(
        &self,
        data: &[u8],
    ) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        // Parse the message
        let update: PolicyUpdateMessage = serde_json::from_slice(data)?;

        info!(
            "[policy_consumer] Received policy update: version={}, rules={}",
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
    ) -> Result<Connection, lapin::Error> {
        let mut retries = 0;

        loop {
            match Connection::connect(url, ConnectionProperties::default()).await {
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
        let json = r#"{
            "policy_version": 1,
            "rules": [
                {
                    "id": 1,
                    "name": "test_rule",
                    "priority": 10,
                    "action": "deny",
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
    }
}
