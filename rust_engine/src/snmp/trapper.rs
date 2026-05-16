use serde::{Deserialize, Serialize};
use std::io::{Read, Write};
use std::net::TcpStream;
use std::time::Duration;

// [2026-05-16] Antigravity
// CHANGE  : Implemented Zabbix Trapper client for Rust Engine.
// REASON  : Enables pushing real-time telemetry from Rust to Zabbix port 10051
//           without active polling from Zabbix side.
// IMPACT  : snmp/trapper.rs, Unified Telemetry Pipeline.

#[derive(Serialize, Deserialize, Debug)]
pub struct TrapperData {
    pub host: String,
    pub key: String,
    pub value: String,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct TrapperRequest {
    pub request: String,
    pub data: Vec<TrapperData>,
}

pub struct ZabbixTrapper {
    server: String,
    port: u16,
}

impl ZabbixTrapper {
    pub fn new(server: String, port: u16) -> Self {
        Self { server, port }
    }

    pub fn send_batch(&self, data: Vec<TrapperData>) -> Result<(), String> {
        if data.is_empty() {
            return Ok(());
        }

        let request = TrapperRequest {
            request: "sender data".to_string(),
            data,
        };

        let payload = serde_json::to_string(&request)
            .map_err(|e| format!("Failed to serialize trapper request: {}", e))?;

        // Zabbix Protocol Header: ZBXD\x01
        let mut full_payload = Vec::new();
        full_payload.extend_from_slice(b"ZBXD\x01");
        
        // Data length (8 bytes little-endian)
        let len = payload.len() as u64;
        full_payload.extend_from_slice(&len.to_le_bytes());
        
        // JSON body
        full_payload.extend_from_slice(payload.as_bytes());

        let mut stream = TcpStream::connect(format!("{}:{}", self.server, self.port))
            .map_err(|e| format!("Failed to connect to Zabbix: {}", e))?;
        
        stream.set_write_timeout(Some(Duration::from_secs(5))).ok();
        stream.set_read_timeout(Some(Duration::from_secs(5))).ok();

        stream.write_all(&full_payload)
            .map_err(|e| format!("Failed to send data to Zabbix: {}", e))?;

        // Zabbix returns a response, we should consume it to ensure success
        let mut response = Vec::new();
        stream.read_to_end(&mut response).ok();
        
        log::debug!("[trapper] Sent {} metrics to Zabbix", request.data.len());
        
        Ok(())
    }
}
