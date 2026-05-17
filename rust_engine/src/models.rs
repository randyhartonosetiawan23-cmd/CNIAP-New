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
    pub nas_id: Option<i32>,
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

/// [2026-05-09] Antigravity
/// Telemetry update from Go Engine Zabbix Poller
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct TelemetryUpdate {
    #[serde(default)]
    pub nas_id: Option<String>,
    #[serde(default)]
    pub nas_ip: Option<String>,
    pub zabbix_host_id: String,
    #[serde(alias = "timestamp")]
    pub last_seen: String,
    pub is_online: bool,
    #[serde(default)]
    pub cpu_percent: f64,
    #[serde(default)]
    pub memory_percent: f64,
    #[serde(default)]
    pub cpu_temperature: f64,
    #[serde(default)]
    pub traffic_in_bps: i64,
    #[serde(default)]
    pub traffic_out_bps: i64,
    #[serde(default)]
    pub latency_ms: f64,
    #[serde(default)]
    pub uptime_seconds: i64,
    #[serde(default)]
    pub mac_address: Option<String>,
    #[serde(default)]
    pub model: Option<String>,
    #[serde(default)]
    pub firmware_version: Option<String>,
    #[serde(default)]
    pub vendor: Option<String>,
    #[serde(default)]
    pub packets_in: i64,
    #[serde(default)]
    pub packets_out: i64,
    #[serde(default)]
    pub speed_in: i64,
    #[serde(default)]
    pub speed_out: i64,
    #[serde(default)]
    pub active_sessions: i64,
    #[serde(default)]
    pub interfaces: Option<Vec<InterfaceMetric>>,
}

// [2026-05-13] Antigravity
// CHANGE  : Added #[serde(default)] annotation to the `index` property within InterfaceMetric struct.
// REASON  : Go Engine telemetry payloads omit the `index` field for discovered network interfaces, causing strict deserialization failures that dropped entire host metric packets.
// IMPACT  : telemetry_consumer, models
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct InterfaceMetric {
    pub name: String,
    #[serde(default)]
    pub index: i32,
    pub status: String, // "up", "down", "testing", etc.
    pub speed_bps: i64,
    pub traffic_in_bps: i64,
    pub traffic_out_bps: i64,
    #[serde(default)]
    pub packets_in: i64,
    #[serde(default)]
    pub packets_out: i64,
}

/// [2026-05-17] engineer@sistem.id
/// CHANGE  : Added OidSchemaItem structure representing SNMP OID definitions cached in Redis.
/// REASON  : Enables high-performance, non-blocking dynamic telemetry polling from Redis RAM cache.
/// IMPACT  : models, snmp
/// REF     : none
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct OidSchemaItem {
    pub itemid: String,
    pub name: String,
    pub key: String,
    pub oid: String,
    pub units: String,
}
