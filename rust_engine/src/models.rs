use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use uuid::Uuid;

// ==============================================================================
// SHARED TYPES
// ==============================================================================

#[derive(Debug, Serialize, Deserialize, Clone, Copy)]
#[serde(rename_all = "snake_case")]
pub enum SnmpVersion {
    V1,
    V2c,
    V3,
}

#[derive(Debug, Serialize, Deserialize, Clone, Copy)]
#[serde(rename_all = "snake_case")]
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
pub enum RustTask {
    SnmpPoll(SnmpPollTask),
    ConfigPush(ConfigPushTask),
}

#[derive(Debug, Serialize, Deserialize)]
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
pub struct RadiusLogRecord {
    pub session_id: String,
    pub username: String,
    pub nas_ip: String,
    pub timestamp: i64,
    pub event_type: String, // "start", "stop", "interim"
    pub input_octets: u64,
    pub output_octets: u64,
}
