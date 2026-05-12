//! DNS Log models for Syslog ingestion

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// DNS Query Log entry parsed from MikroTik syslog
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DNSLog {
    pub timestamp: DateTime<Utc>,
    pub nas_ip: String,
    pub client_ip: String,
    pub domain: String,
    pub query_type: String,
    pub syslog_facility: Option<i32>,
    pub syslog_severity: Option<i32>,
}

/// DHCP Assignment Log entry parsed from MikroTik syslog
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DHCPLog {
    pub timestamp: DateTime<Utc>,
    pub mac: String,
    pub hostname: String,
    pub client_ip: String,
}
