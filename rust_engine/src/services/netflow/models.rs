use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetFlowLog {
    pub timestamp: DateTime<Utc>,
    pub src_ip: String,
    pub dst_ip: String,
    pub src_port: i32,
    pub dst_port: i32,
    pub protocol: i32,
    pub tcp_flags: i32,
    pub packet_count: i64,
    pub byte_count: i64,
    pub flow_version: i32,
}
