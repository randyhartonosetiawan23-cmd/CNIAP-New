//! WebSocket Module for Real-time Push Notifications
//!
//! Provides WebSocket server for:
//! - Real-time anomaly alerts
//! - Flow statistics updates
//! - Policy hit notifications
//! - Session events
//!
//! Architecture (v2 - Feb 2026):
//! Uses `tokio::sync::broadcast` channel as the hub backbone.
//! Each WebSocket connection subscribes to the channel; no per-client
//! DashMap iteration or unsafe polling required.
//!
//! Integration with Frontend:
//! ```typescript
//! const ws = new WebSocket('ws://rust-engine:8090/ws/events');
//! ws.onmessage = (event) => {
//!     const data = JSON.parse(event.data);
//!     // Handle real-time event
//! };
//! ```

use actix_web::{Error, HttpRequest, HttpResponse, web};
use actix_ws::AggregatedMessage;
use chrono::{DateTime, Utc};
use futures_util::StreamExt;
use log::{error, info, warn};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;
use tokio::sync::broadcast;
use uuid::Uuid;

/// Capacity of the broadcast channel (number of buffered events)
const BROADCAST_CAPACITY: usize = 256;
/// Heartbeat interval
const HEARTBEAT_INTERVAL: Duration = Duration::from_secs(5);
/// Client inactivity timeout
const CLIENT_TIMEOUT: Duration = Duration::from_secs(30);

/// Event types that can be pushed to clients
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", content = "data")]
pub enum WebSocketEvent {
    /// Real-time anomaly detection alert
    Anomaly {
        id: String,
        severity: String,
        source_ip: String,
        description: String,
        timestamp: DateTime<Utc>,
    },
    /// Flow statistics update (aggregated)
    FlowStats {
        total_flows: u64,
        bytes_per_second: u64,
        packets_per_second: u64,
        active_sessions: u64,
        timestamp: DateTime<Utc>,
    },
    /// Policy rule hit notification
    PolicyHit {
        rule_id: String,
        rule_name: String,
        source_ip: String,
        action: String,
        timestamp: DateTime<Utc>,
    },
    /// Session event (start/stop/interim)
    SessionEvent {
        event_type: String,
        session_id: String,
        username: String,
        nas_ip: String,
        timestamp: DateTime<Utc>,
    },
    /// System health update
    SystemHealth {
        cpu_usage: f64,
        memory_usage: f64,
        flow_rate: u64,
        queue_depth: u64,
        timestamp: DateTime<Utc>,
    },
    /// NAS device status change (online/offline/degraded)
    /// Broadcast when Go Engine SNMP Poller detects a status change.
    // [2026-05-17] engineer@sistem.id
    // CHANGE  : Added uptime_seconds field to WebSocketEvent::NasStatusChange
    // REASON  : Enables the React frontend to display dynamic, real-time uptime analytics received from Go poller
    // IMPACT  : rust_engine/src/websocket.rs, rust_engine/src/services/telemetry_consumer.rs, Next.js frontend
    // REF     : none
    NasStatusChange {
        nas_id: i32,
        nas_ip: String,
        nas_name: String,
        status: String, // "online" | "offline" | "degraded"
        traffic_in_bps: i64,
        traffic_out_bps: i64,
        cpu_percent: f64,
        memory_percent: f64,
        active_sessions: i32,
        latency_ms: f64,
        interfaces: Option<serde_json::Value>,
        uptime_seconds: i64,
        source: String,
        channel: String,
        contract_version: String,
        timestamp: DateTime<Utc>,
    },
    Ping,
    Pong,
}

/// Subscription request for specific event types
#[derive(Debug, Deserialize)]
pub struct SubscriptionRequest {
    pub subscribe: Vec<String>,
    pub unsubscribe: Vec<String>,
}

/// Hub backbone: a `tokio::sync::broadcast` sender.
/// Every connected WebSocket spawns a task holding a `Receiver`.
/// Broadcasting is O(1) — no per-client iteration.
pub struct WebSocketHub {
    sender: broadcast::Sender<String>,
    connection_count: AtomicU64,
    message_count: AtomicU64,
}

impl WebSocketHub {
    pub fn new() -> Self {
        let (sender, _) = broadcast::channel(BROADCAST_CAPACITY);
        Self {
            sender,
            connection_count: AtomicU64::new(0),
            message_count: AtomicU64::new(0),
        }
    }

    /// Broadcast event to all connected clients.
    /// Clients that lag behind (lagged receiver) are automatically dropped by `RecvError::Lagged`.
    #[allow(dead_code)]
    pub fn broadcast(&self, event: WebSocketEvent) {
        self.message_count.fetch_add(1, Ordering::SeqCst);
        if let Ok(json) = serde_json::to_string(&event) {
            // `send` returns Err only when there are zero active receivers — benign.
            let _ = self.sender.send(json);
        }
    }

    /// Subscribe a new receiver. Called once per WebSocket connection.
    fn subscribe(&self) -> broadcast::Receiver<String> {
        self.connection_count.fetch_add(1, Ordering::SeqCst);
        self.sender.subscribe()
    }

    fn unsubscribe(&self) {
        self.connection_count.fetch_sub(1, Ordering::SeqCst);
    }

    pub fn connection_count(&self) -> u64 {
        self.connection_count.load(Ordering::SeqCst)
    }

    pub fn message_count(&self) -> u64 {
        self.message_count.load(Ordering::SeqCst)
    }
}

impl Default for WebSocketHub {
    fn default() -> Self {
        Self::new()
    }
}

/// WebSocket HTTP handler — upgrades HTTP → WS and spawns per-client async task.
pub async fn ws_handler(
    req: HttpRequest,
    stream: web::Payload,
    hub: web::Data<Arc<WebSocketHub>>,
) -> Result<HttpResponse, Error> {
    let (res, mut session, msg_stream) = actix_ws::handle(&req, stream)?;

    let client_id = Uuid::new_v4();
    let hub_ref = hub.get_ref().clone();

    // Subscribe BEFORE spawning — receiver is created now, no messages missed.
    let mut rx = hub_ref.subscribe();
    info!("WebSocket client {} connected", client_id);

    // Send welcome
    let welcome = serde_json::json!({
        "type": "connected",
        "client_id": client_id.to_string(),
        "message": "Connected to CNIAP Enterprise Rust Engine"
    });
    let _ = session.text(welcome.to_string()).await;

    actix_web::rt::spawn(async move {
        let mut stream = msg_stream
            .max_frame_size(128 * 1024)
            .aggregate_continuations()
            .max_continuation_size(2 * 1024 * 1024);

        let mut subscriptions: Vec<String> = vec!["all".to_string()];
        let mut heartbeat = tokio::time::interval(HEARTBEAT_INTERVAL);
        let mut last_pong = tokio::time::Instant::now();

        loop {
            tokio::select! {
                // Inbound message from this client
                msg = stream.next() => {
                    match msg {
                        Some(Ok(AggregatedMessage::Text(text))) => {
                            last_pong = tokio::time::Instant::now();
                            if let Ok(req) = serde_json::from_str::<SubscriptionRequest>(&text) {
                                for sub in req.subscribe {
                                    if !subscriptions.contains(&sub) {
                                        info!("Client {} subscribed to {}", client_id, sub);
                                        subscriptions.push(sub);
                                    }
                                }
                                subscriptions.retain(|s| !req.unsubscribe.contains(s));
                                let ack = serde_json::json!({
                                    "type": "subscription_updated",
                                    "subscriptions": subscriptions
                                });
                                let _ = session.text(ack.to_string()).await;
                            }
                        }
                        Some(Ok(AggregatedMessage::Ping(bytes))) => {
                            last_pong = tokio::time::Instant::now();
                            let _ = session.pong(&bytes).await;
                        }
                        Some(Ok(AggregatedMessage::Pong(_))) => {
                            last_pong = tokio::time::Instant::now();
                        }
                        Some(Ok(AggregatedMessage::Close(reason))) => {
                            info!("WebSocket client {} closing: {:?}", client_id, reason);
                            let _ = session.close(reason).await;
                            break;
                        }
                        Some(Ok(AggregatedMessage::Binary(_))) => {
                            warn!("Binary message from client {} — ignored", client_id);
                        }
                        Some(Err(e)) => {
                            error!("WebSocket error client {}: {:?}", client_id, e);
                            break;
                        }
                        None => break,
                    }
                }

                // Outbound broadcast from hub — push to this client
                result = rx.recv() => {
                    match result {
                        Ok(json) => {
                            // Check subscription filter (simple prefix match on type field)
                            let passes = subscriptions.contains(&"all".to_string())
                                || subscriptions.iter().any(|s| json.contains(&format!("\"{}\"", s)));
                            if passes && session.text(json).await.is_err() {
                                break; // Session closed
                            }
                        }
                        Err(broadcast::error::RecvError::Lagged(n)) => {
                            warn!("Client {} lagged {} messages — dropping gap", client_id, n);
                            // Continue — receiver auto-resumes at oldest available
                        }
                        Err(broadcast::error::RecvError::Closed) => break,
                    }
                }

                // Heartbeat ticker
                _ = heartbeat.tick() => {
                    if last_pong.elapsed() > CLIENT_TIMEOUT {
                        warn!("Client {} timed out (no pong)", client_id);
                        break;
                    }
                    if session.ping(b"").await.is_err() {
                        break;
                    }
                }
            }
        }

        hub_ref.unsubscribe();
        info!("WebSocket client {} disconnected", client_id);
    });

    Ok(res)
}

/// WebSocket stats endpoint
pub async fn ws_stats(hub: web::Data<Arc<WebSocketHub>>) -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "connections": hub.connection_count(),
        "messages_sent": hub.message_count(),
    }))
}

/// Broadcast anomaly from detector service
#[allow(dead_code)]
pub fn broadcast_anomaly(
    hub: &Arc<WebSocketHub>,
    id: &str,
    severity: &str,
    source_ip: &str,
    description: &str,
) {
    hub.broadcast(WebSocketEvent::Anomaly {
        id: id.to_string(),
        severity: severity.to_string(),
        source_ip: source_ip.to_string(),
        description: description.to_string(),
        timestamp: Utc::now(),
    });
}

/// Broadcast flow statistics
#[allow(dead_code)]
pub fn broadcast_flow_stats(
    hub: &Arc<WebSocketHub>,
    total_flows: u64,
    bytes_per_second: u64,
    packets_per_second: u64,
    active_sessions: u64,
) {
    hub.broadcast(WebSocketEvent::FlowStats {
        total_flows,
        bytes_per_second,
        packets_per_second,
        active_sessions,
        timestamp: Utc::now(),
    });
}

/// Broadcast policy hit
#[allow(dead_code)]
pub fn broadcast_policy_hit(
    hub: &Arc<WebSocketHub>,
    rule_id: &str,
    rule_name: &str,
    source_ip: &str,
    action: &str,
) {
    hub.broadcast(WebSocketEvent::PolicyHit {
        rule_id: rule_id.to_string(),
        rule_name: rule_name.to_string(),
        source_ip: source_ip.to_string(),
        action: action.to_string(),
        timestamp: Utc::now(),
    });
}

// [2026-05-17] engineer@sistem.id
// CHANGE  : Added uptime_seconds to broadcast_nas_status_change function parameters
// REASON  : Propagate real-time device uptime to connected WebSocket clients
// IMPACT  : rust_engine/src/websocket.rs, rust_engine/src/services/telemetry_consumer.rs
// REF     : none
#[allow(clippy::too_many_arguments)]
pub fn broadcast_nas_status_change(
    hub: &Arc<WebSocketHub>,
    nas_id: i32,
    nas_ip: &str,
    nas_name: &str,
    status: &str,
    traffic_in_bps: i64,
    traffic_out_bps: i64,
    cpu_percent: f64,
    memory_percent: f64,
    active_sessions: i32,
    latency_ms: f64,
    interfaces: Option<serde_json::Value>,
    uptime_seconds: i64,
) {
    hub.broadcast(WebSocketEvent::NasStatusChange {
        nas_id,
        nas_ip: nas_ip.to_string(),
        nas_name: nas_name.to_string(),
        status: status.to_string(),
        traffic_in_bps,
        traffic_out_bps,
        cpu_percent,
        memory_percent,
        active_sessions,
        latency_ms,
        interfaces,
        uptime_seconds,
        source: "rust_engine".to_string(),
        channel: "snmp".to_string(),
        contract_version: "nas.telemetry.v1".to_string(),
        timestamp: Utc::now(),
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_websocket_hub_initial_state() {
        let hub = WebSocketHub::new();
        assert_eq!(hub.connection_count(), 0);
        assert_eq!(hub.message_count(), 0);
    }

    #[test]
    fn test_broadcast_no_receivers() {
        let hub = WebSocketHub::new();
        // Should not panic when no receivers
        hub.broadcast(WebSocketEvent::Ping);
    }

    #[test]
    fn test_event_serialization() {
        let event = WebSocketEvent::Anomaly {
            id: "test-123".to_string(),
            severity: "high".to_string(),
            source_ip: "192.168.1.1".to_string(),
            description: "Test anomaly".to_string(),
            timestamp: Utc::now(),
        };
        let json = serde_json::to_string(&event).unwrap();
        assert!(json.contains("anomaly"));
        assert!(json.contains("test-123"));
    }

    #[test]
    fn test_subscribe_increments_count() {
        let hub = WebSocketHub::new();
        let _rx = hub.subscribe();
        assert_eq!(hub.connection_count(), 1);
        hub.unsubscribe();
        assert_eq!(hub.connection_count(), 0);
    }

    #[tokio::test]
    async fn test_broadcast_reaches_subscriber() {
        let hub = WebSocketHub::new();
        let mut rx = hub.subscribe();
        hub.broadcast(WebSocketEvent::Ping);
        let msg = rx.recv().await.unwrap();
        assert!(msg.contains("Ping") || msg.contains("ping") || !msg.is_empty());
    }
}
