//! WebSocket Module for Real-time Push Notifications
//!
//! Provides WebSocket server for:
//! - Real-time anomaly alerts
//! - Flow statistics updates
//! - Policy hit notifications
//! - Session events
//!
//! Integration with Frontend:
//! ```typescript
//! const ws = new WebSocket('ws://rust-engine:8090/ws/events');
//! ws.onmessage = (event) => {
//!     const data = JSON.parse(event.data);
//!     // Handle real-time event
//! };
//! ```

use actix::{Actor, ActorContext, Addr, AsyncContext, Handler, Message, StreamHandler};
use actix_web::{Error, HttpRequest, HttpResponse, web};
use actix_web_actors::ws;
use chrono::{DateTime, Utc};
use dashmap::DashMap;
use log::{error, info, warn};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};
use uuid::Uuid;

/// Heartbeat interval for WebSocket connections
const HEARTBEAT_INTERVAL: Duration = Duration::from_secs(5);
/// Client must send ping within this time or connection is dropped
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
        event_type: String, // start, stop, interim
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

    /// Ping/Pong for keepalive
    Ping,
    Pong,
}

/// Message wrapper for broadcasting to clients
#[derive(Message, Clone)]
#[rtype(result = "()")]
pub struct BroadcastMessage(pub WebSocketEvent);

/// Subscription request for specific event types
#[derive(Debug, Deserialize)]
pub struct SubscriptionRequest {
    pub subscribe: Vec<String>,
    pub unsubscribe: Vec<String>,
}

/// Client connection state
pub struct WebSocketClient {
    id: Uuid,
    hb: Instant,
    subscriptions: Vec<String>,
    hub: Arc<WebSocketHub>,
}

impl WebSocketClient {
    pub fn new(hub: Arc<WebSocketHub>) -> Self {
        let id = Uuid::new_v4();
        Self {
            id,
            hb: Instant::now(),
            subscriptions: vec!["all".to_string()], // Subscribe to all by default
            hub,
        }
    }

    /// Heartbeat to keep connection alive
    fn heartbeat(&self, ctx: &mut ws::WebsocketContext<Self>) {
        ctx.run_interval(HEARTBEAT_INTERVAL, |act, ctx| {
            if Instant::now().duration_since(act.hb) > CLIENT_TIMEOUT {
                warn!("WebSocket heartbeat timeout for client {}", act.id);
                ctx.stop();
                return;
            }
            ctx.ping(b"");
        });
    }

    /// Check if client is subscribed to event type
    fn is_subscribed(&self, event_type: &str) -> bool {
        self.subscriptions.contains(&"all".to_string())
            || self.subscriptions.iter().any(|s| s == event_type)
    }
}

impl Actor for WebSocketClient {
    type Context = ws::WebsocketContext<Self>;

    fn started(&mut self, ctx: &mut Self::Context) {
        self.heartbeat(ctx);

        // Register with hub
        let addr = ctx.address();
        self.hub.register(self.id, addr);

        info!("WebSocket client {} connected", self.id);

        // Send welcome message
        let welcome = serde_json::json!({
            "type": "connected",
            "client_id": self.id.to_string(),
            "message": "Connected to Campus NMS Rust Engine"
        });
        ctx.text(welcome.to_string());
    }

    fn stopped(&mut self, _ctx: &mut Self::Context) {
        self.hub.unregister(self.id);
        info!("WebSocket client {} disconnected", self.id);
    }
}

/// Handle incoming WebSocket messages
impl StreamHandler<Result<ws::Message, ws::ProtocolError>> for WebSocketClient {
    fn handle(&mut self, msg: Result<ws::Message, ws::ProtocolError>, ctx: &mut Self::Context) {
        match msg {
            Ok(ws::Message::Ping(msg)) => {
                self.hb = Instant::now();
                ctx.pong(&msg);
            },
            Ok(ws::Message::Pong(_)) => {
                self.hb = Instant::now();
            },
            Ok(ws::Message::Text(text)) => {
                self.hb = Instant::now();

                // Try to parse as subscription request
                if let Ok(req) = serde_json::from_str::<SubscriptionRequest>(&text) {
                    // Add subscriptions
                    for sub in req.subscribe {
                        if !self.subscriptions.contains(&sub) {
                            self.subscriptions.push(sub.clone());
                            info!("Client {} subscribed to {}", self.id, sub);
                        }
                    }
                    // Remove subscriptions
                    self.subscriptions.retain(|s| !req.unsubscribe.contains(s));

                    // Send confirmation
                    let response = serde_json::json!({
                        "type": "subscription_updated",
                        "subscriptions": self.subscriptions
                    });
                    ctx.text(response.to_string());
                }
            },
            Ok(ws::Message::Binary(_)) => {
                // Binary messages not supported
                warn!("Binary message received from client {}", self.id);
            },
            Ok(ws::Message::Close(reason)) => {
                info!("WebSocket client {} closing: {:?}", self.id, reason);
                ctx.close(reason);
                ctx.stop();
            },
            Err(e) => {
                error!("WebSocket error for client {}: {:?}", self.id, e);
                ctx.stop();
            },
            _ => {},
        }
    }
}

/// Handle broadcast messages from hub
impl Handler<BroadcastMessage> for WebSocketClient {
    type Result = ();

    fn handle(&mut self, msg: BroadcastMessage, ctx: &mut Self::Context) {
        let event_type = match &msg.0 {
            WebSocketEvent::Anomaly { .. } => "anomaly",
            WebSocketEvent::FlowStats { .. } => "flow_stats",
            WebSocketEvent::PolicyHit { .. } => "policy_hit",
            WebSocketEvent::SessionEvent { .. } => "session_event",
            WebSocketEvent::SystemHealth { .. } => "system_health",
            WebSocketEvent::Ping | WebSocketEvent::Pong => return,
        };

        if self.is_subscribed(event_type) {
            if let Ok(json) = serde_json::to_string(&msg.0) {
                ctx.text(json);
            }
        }
    }
}

/// Hub for managing WebSocket connections and broadcasting
pub struct WebSocketHub {
    clients: DashMap<Uuid, Addr<WebSocketClient>>,
    connection_count: AtomicU64,
    message_count: AtomicU64,
}

impl WebSocketHub {
    pub fn new() -> Self {
        Self {
            clients: DashMap::new(),
            connection_count: AtomicU64::new(0),
            message_count: AtomicU64::new(0),
        }
    }

    fn register(&self, id: Uuid, addr: Addr<WebSocketClient>) {
        self.clients.insert(id, addr);
        self.connection_count.fetch_add(1, Ordering::SeqCst);
    }

    fn unregister(&self, id: Uuid) {
        self.clients.remove(&id);
        self.connection_count.fetch_sub(1, Ordering::SeqCst);
    }

    /// Broadcast event to all connected clients
    #[allow(dead_code)] // Public API for future detector integrations
    pub fn broadcast(&self, event: WebSocketEvent) {
        self.message_count.fetch_add(1, Ordering::SeqCst);
        let msg = BroadcastMessage(event);

        for entry in self.clients.iter() {
            entry.value().do_send(msg.clone());
        }
    }

    /// Get current connection count
    pub fn connection_count(&self) -> u64 {
        self.connection_count.load(Ordering::SeqCst)
    }

    /// Get total message count
    pub fn message_count(&self) -> u64 {
        self.message_count.load(Ordering::SeqCst)
    }
}

impl Default for WebSocketHub {
    fn default() -> Self {
        Self::new()
    }
}

/// WebSocket HTTP handler for upgrades
pub async fn ws_handler(
    req: HttpRequest,
    stream: web::Payload,
    hub: web::Data<Arc<WebSocketHub>>,
) -> Result<HttpResponse, Error> {
    let client = WebSocketClient::new(hub.get_ref().clone());
    ws::start(client, &req, stream)
}

/// Get WebSocket stats endpoint
pub async fn ws_stats(hub: web::Data<Arc<WebSocketHub>>) -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "connections": hub.connection_count(),
        "messages_sent": hub.message_count(),
    }))
}

/// Helper function to broadcast anomaly from detector
#[allow(dead_code)] // Public API for anomaly detector integration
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

/// Helper function to broadcast flow stats
#[allow(dead_code)] // Public API for flow reader integration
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

/// Helper function to broadcast policy hit
#[allow(dead_code)] // Public API for policy engine integration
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_websocket_hub() {
        let hub = WebSocketHub::new();
        assert_eq!(hub.connection_count(), 0);
        assert_eq!(hub.message_count(), 0);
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
}
