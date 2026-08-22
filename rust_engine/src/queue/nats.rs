use std::time::Duration;

use async_nats::jetstream::stream::{RetentionPolicy, StorageType};
use async_nats::jetstream::{self, Context, stream};
use serde::Serialize;
// [2026-05-16] engineer@sistem.id
// CHANGE  : Removed unused `error` import from `tracing`.
// REASON  : Resolve clippy/compiler warning for unused import.
// IMPACT  : NATS client module
// REF     : none
use tracing::info;

// [2026-05-16] CNIAP Enterprise - NATS Jetstream Client
// Purpose: High-performance telemetry messaging for NetFlow and SNMP.
// This replaces RabbitMQ for high-throughput data paths.

#[derive(Clone)]
pub struct NatsClient {
    url: String,
    token: Option<String>,
    context: Option<Context>,
}

impl NatsClient {
    pub fn new(url: String, token: Option<String>) -> Self {
        Self {
            url,
            token,
            context: None,
        }
    }

    /// Connect to NATS and initialize Jetstream context
    pub async fn connect(&mut self) -> anyhow::Result<()> {
        info!("[nats] Connecting to NATS at {}...", self.url);

        let mut options = async_nats::ConnectOptions::new();
        if let Some(token) = &self.token {
            options = options.token(token.clone());
        }

        let client = options.connect(&self.url).await?;
        let js = jetstream::new(client);
        // ============================================================
        // CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
        // ============================================================
        // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
        // CHANGE      : Explicit TELEMETRY stream configuration instead of
        //               library defaults, matching the audited runtime
        //               (limits retention, file storage, 512 MiB / 24 h).
        // REASON      : With JetStream now persisted under /data (compose
        //               Fase 6), an implicit-default recreation after a wipe
        //               would silently change retention semantics.
        // RISK        : Low - get_or_create_stream on an existing stream with
        //               identical settings is a no-op; subjects mirror the
        //               live stream including nas.status_changed.v1.
        // MITIGATION  : Revert this hunk; stream settings remain broker-side.
        // TESTING     : cargo fmt/clippy/test gates; jsz inspection after the
        //               NATS maintenance-window restart.
        // APPROVAL    : Randy Hartono Setiawan
        // REF         : docs/adr/0004-radius-session-identity-accounting-v2.md
        // ============================================================
        js.get_or_create_stream(stream::Config {
            name: "TELEMETRY".to_string(),
            subjects: vec![
                "telemetry.>".to_string(),
                "nas.status_changed.v1".to_string(),
            ],
            retention: RetentionPolicy::Limits,
            storage: StorageType::File,
            discard: stream::DiscardPolicy::Old,
            max_bytes: 536_870_912,
            max_age: Duration::from_secs(24 * 60 * 60),
            num_replicas: 1,
            ..Default::default()
        })
        .await?;

        self.context = Some(js);
        info!("[nats] Connected to NATS Jetstream");
        Ok(())
    }

    /// Publish a message to a NATS subject (Jetstream enabled)
    pub async fn publish<T: Serialize>(&self, subject: &str, payload: &T) -> anyhow::Result<()> {
        let js = self
            .context
            .as_ref()
            .ok_or_else(|| anyhow::anyhow!("NATS context not initialized"))?;

        let body = serde_json::to_vec(payload)?;

        js.publish(subject.to_string(), body.into()).await?;

        Ok(())
    }
}
