use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::net::IpAddr;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetFlowLog {
    pub timestamp: DateTime<Utc>,
    pub src_ip: IpAddr,
    pub dst_ip: IpAddr,
    pub src_port: i32,
    pub dst_port: i32,
    pub protocol: i32,
    pub tcp_flags: i32,
    pub packet_count: i64,
    pub byte_count: i64,
    pub flow_version: i32,
}
