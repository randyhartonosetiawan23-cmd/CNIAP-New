//! Shared models for Rust Engine
//!
//! These structs define API contracts for inter-service communication.
//! Shared models for Rust Engine
//!
//! These structs define API contracts for inter-service communication.
//! Some may not be actively used but are reserved for future integrations.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::net::Ipv4Addr;
use uuid::Uuid;

// ==============================================================================
// SHARED TYPES
// ==============================================================================

/// Parsed NetFlow/sFlow record for internal processing
/// Used by: aggregator, anomaly detector
#[derive(Debug, Clone)]
pub struct ParsedFlow {
    pub src_ip: Ipv4Addr,
    pub dst_ip: Ipv4Addr,
    pub src_port: u16,
    pub dst_port: u16,
    pub protocol: u8,
    pub packets: u32,
    pub bytes: u32,
    #[allow(dead_code)]
    pub tcp_flags: u8,
    pub timestamp: u32,
    #[allow(dead_code)]
    pub exporter: Ipv4Addr,
}

#[derive(Debug, Serialize, Deserialize, Clone, Copy)]
#[serde(rename_all = "snake_case")]
#[allow(dead_code)]
pub enum SnmpVersion {
    V1,
    V2c,
    V3,
}

#[derive(Debug, Serialize, Deserialize, Clone, Copy)]
#[serde(rename_all = "snake_case")]
#[allow(dead_code)]
pub enum TaskStatus {
    Success,
    Failed,
    Timeout,
}

// ==============================================================================
// TASK DEFINITIONS (Inbound from Python)
// ==============================================================================

#[derive(Debug, Serialize, Deserialize)]
#[serde(tag = "task_type", rename_all = "snake_case")]
#[allow(dead_code)]
pub enum RustTask {
    SnmpPoll(SnmpPollTask),
    ConfigPush(ConfigPushTask),
}

#[derive(Debug, Serialize, Deserialize)]
#[allow(dead_code)]
pub struct SnmpPollTask {
    pub task_id: Uuid,
    pub target_ip: String, // IPv4/IPv6 string
    pub version: SnmpVersion,
    pub community: String,
    pub port: u16,
    pub oids: Vec<String>,
    pub timeout_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
#[allow(dead_code)]
pub struct ConfigPushTask {
    pub task_id: Uuid,
    pub target_ip: String,
    pub driver: String, // "ios", "junos", etc.
    pub config_snippet: String,
}

// ==============================================================================
// RESULT DEFINITIONS (Outbound to Python/DB)
// ==============================================================================

#[derive(Debug, Serialize, Deserialize)]
#[allow(dead_code)]
pub struct TelemetryResult {
    pub task_id: Uuid,
    pub status: TaskStatus,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub data: Option<HashMap<String, String>>, // OID -> Value map
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    pub duration_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
#[allow(dead_code)]
pub struct RadiusLogRecord {
    pub session_id: String,
    pub username: String,
    pub nas_ip: String,
    pub timestamp: i64,
    pub event_type: String, // "start", "stop", "interim"
    pub input_octets: u64,
    pub output_octets: u64,
}
