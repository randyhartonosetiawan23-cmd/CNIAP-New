//! VPN Telemetry Webhook — Direct ingestion from Vector log agents
//!
//! Receives structured VPN events (connect/disconnect/key-rotation) and
//! publishes them to RabbitMQ `vpn.audit.events` for downstream consumers.

use actix_web::{post, web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::sync::Arc;
use tracing::{error, info};

use crate::queue::QueueClient;

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct VpnLogPayload {
    pub timestamp: String,
    pub event_type: String,
    pub node_name: String,
    pub node_id: i64,
    pub original_message: String,
    pub source: String,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct VpnLogRequest {
    pub payload: VpnLogPayload,
}

/// Webhook for Direct VPN Telemetry Ingestion from Vector
///
/// Injected `queue_data` is registered via `app_data(web::Data::new(Arc<QueueClient>))`
/// in main.rs — same pattern as WebSocket hub.
#[post("/api/v1/ingest/vpn-logs")]
pub async fn ingest_vpn_logs(
    req_body: web::Json<VpnLogRequest>,
    queue_data: Option<web::Data<Arc<QueueClient>>>,
) -> impl Responder {
    let payload = &req_body.payload;

    info!(
        "[VPN INGEST] Node '{}' (ID: {}) event='{}' at {}. Source: {}",
        payload.node_name, payload.node_id, payload.event_type, payload.timestamp, payload.source
    );

    // Publish to RabbitMQ `vpn.audit.events` — non-fatal if unavailable
    if let Some(queue) = queue_data {
        match queue
            .publish("vpn.audit.events", "VpnAuditEvent", &payload)
            .await
        {
            Ok(_) => {
                info!(
                    "[VPN INGEST] Published node '{}' event to vpn.audit.events",
                    payload.node_name
                );
            },
            Err(e) => {
                // Non-fatal: HTTP still succeeds, event is logged locally
                error!(
                    "[VPN INGEST] Failed to publish to RabbitMQ: {}. Event logged locally.",
                    e
                );
            },
        }
    } else {
        info!("[VPN INGEST] RabbitMQ not configured — event logged locally only");
    }

    HttpResponse::Ok().json(json!({
        "status": "success",
        "message": "VPN log ingested successfully",
        "node_id": payload.node_id,
        "event_type": payload.event_type
    }))
}
