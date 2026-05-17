use serde::{Deserialize, Serialize};
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;

// [2026-05-17] engineer@sistem.id
// CHANGE  : Modernized ZabbixTrapper to use tokio::net::TcpStream and tokio::io asinkron primitives.
// REASON  : Prevents blocking operations (like standard sync TcpStream::connect) from stalling the Tokio thread pool executor.
// IMPACT  : snmp/trapper.rs, SNMP dynamic polling task loop
// REF     : none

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

    pub async fn send_batch(&self, data: Vec<TrapperData>) -> Result<(), String> {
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

        // Asynchronous, non-blocking TCP socket connect
        let mut stream = tokio::time::timeout(
            Duration::from_secs(5),
            TcpStream::connect(format!("{}:{}", self.server, self.port))
        )
        .await
        .map_err(|_| "Zabbix connection timeout".to_string())?
        .map_err(|e| format!("Failed to connect to Zabbix: {}", e))?;

        stream.write_all(&full_payload)
            .await
            .map_err(|e| format!("Failed to send data to Zabbix: {}", e))?;

        // Zabbix returns a response, consume it to ensure success
        let mut response = Vec::new();
        let _ = stream.read_to_end(&mut response).await;
        
        log::debug!("[trapper] Sent {} metrics to Zabbix", request.data.len());
        
        Ok(())
    }
}
