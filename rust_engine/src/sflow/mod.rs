//! sFlow Collector Module
//!
//! Receives sFlow samples on UDP (default port 6343)
//! Based on sFlow v5 specification (RFC 3176)

use bytes::Bytes;
use std::net::Ipv4Addr;
use tokio::net::UdpSocket;
use tracing::{debug, info, warn};

/// sFlow sample types
#[derive(Debug, Clone, Copy)]
#[allow(dead_code)] // Will be used when sFlow parsing is fully integrated
pub enum SampleFormat {
    Flow = 1,
    Counter = 2,
    ExpandedFlow = 3,
    ExpandedCounter = 4,
}

impl TryFrom<u32> for SampleFormat {
    type Error = ();

    fn try_from(value: u32) -> Result<Self, Self::Error> {
        match value {
            1 => Ok(SampleFormat::Flow),
            2 => Ok(SampleFormat::Counter),
            3 => Ok(SampleFormat::ExpandedFlow),
            4 => Ok(SampleFormat::ExpandedCounter),
            _ => Err(()),
        }
    }
}

/// Parsed sFlow sample summary
#[derive(Debug)]
#[allow(dead_code)] // Will be used for sFlow statistics reporting
pub struct SflowSampleSummary {
    pub sample_type: u32,
    pub sample_count: u32,
    pub flow_samples: u32,
    pub counter_samples: u32,
}

pub struct SflowCollector {
    port: u16,
}

impl SflowCollector {
    pub fn new(port: u16) -> Self {
        Self { port }
    }

    /// Start the sFlow collector loop
    pub async fn start(&self) -> std::io::Result<()> {
        let addr = format!("0.0.0.0:{}", self.port);
        let socket = UdpSocket::bind(&addr).await?;

        info!("sFlow Collector listening on {}", addr);

        let mut buf = vec![0u8; 65535];

        loop {
            match socket.recv_from(&mut buf).await {
                Ok((size, peer)) => {
                    let data = Bytes::copy_from_slice(&buf[..size]);

                    // Parse sFlow header (minimum 28 bytes)
                    if size < 28 {
                        warn!("sFlow packet too small from {}: {} bytes", peer, size);
                        continue;
                    }

                    let version = u32::from_be_bytes([data[0], data[1], data[2], data[3]]);

                    if version != 5 {
                        warn!("Unsupported sFlow version {} from {}", version, peer);
                        continue;
                    }

                    // Parse sFlow v5 datagram header
                    let agent_address_type =
                        u32::from_be_bytes([data[4], data[5], data[6], data[7]]);

                    // Agent address starts at offset 8
                    let (agent_ip, header_end) = match agent_address_type {
                        1 => {
                            // IPv4
                            let ip = Ipv4Addr::new(data[8], data[9], data[10], data[11]);
                            (ip, 12)
                        },
                        2 => {
                            // IPv6 - skip 16 bytes
                            (Ipv4Addr::new(0, 0, 0, 0), 24)
                        },
                        _ => {
                            warn!("Unknown agent address type: {}", agent_address_type);
                            continue;
                        },
                    };

                    if size < header_end + 12 {
                        warn!("sFlow header incomplete");
                        continue;
                    }

                    let sub_agent_id = u32::from_be_bytes([
                        data[header_end],
                        data[header_end + 1],
                        data[header_end + 2],
                        data[header_end + 3],
                    ]);
                    let sequence = u32::from_be_bytes([
                        data[header_end + 4],
                        data[header_end + 5],
                        data[header_end + 6],
                        data[header_end + 7],
                    ]);
                    let uptime = u32::from_be_bytes([
                        data[header_end + 8],
                        data[header_end + 9],
                        data[header_end + 10],
                        data[header_end + 11],
                    ]);
                    let num_samples = u32::from_be_bytes([
                        data[header_end + 12],
                        data[header_end + 13],
                        data[header_end + 14],
                        data[header_end + 15],
                    ]);

                    debug!(
                        target: "sflow",
                        "sFlow v5 from {} (agent={}, sub={}): seq={}, uptime={}, samples={}",
                        peer, agent_ip, sub_agent_id, sequence, uptime, num_samples
                    );

                    // Parse samples
                    let mut offset = header_end + 16;
                    let mut flow_samples = 0u32;
                    let mut counter_samples = 0u32;

                    for _ in 0..num_samples {
                        if offset + 8 > size {
                            break;
                        }

                        let sample_type = u32::from_be_bytes([
                            data[offset],
                            data[offset + 1],
                            data[offset + 2],
                            data[offset + 3],
                        ]);
                        let sample_length = u32::from_be_bytes([
                            data[offset + 4],
                            data[offset + 5],
                            data[offset + 6],
                            data[offset + 7],
                        ]) as usize;

                        // Extract enterprise and format from sample_type
                        let enterprise = (sample_type >> 12) & 0xFFFFF;
                        let format = sample_type & 0xFFF;

                        if enterprise == 0 {
                            match format {
                                1 | 3 => {
                                    // Flow sample or expanded flow sample
                                    flow_samples += 1;
                                    debug!(
                                        target: "sflow",
                                        "Flow sample (format={}, len={})",
                                        format, sample_length
                                    );
                                },
                                2 | 4 => {
                                    // Counter sample or expanded counter sample
                                    counter_samples += 1;
                                    debug!(
                                        target: "sflow",
                                        "Counter sample (format={}, len={})",
                                        format, sample_length
                                    );
                                },
                                _ => {
                                    debug!(
                                        target: "sflow",
                                        "Unknown sample format: {}",
                                        format
                                    );
                                },
                            }
                        }

                        offset += 8 + sample_length;
                        // Align to 4-byte boundary
                        offset = (offset + 3) & !3;
                    }

                    if flow_samples > 0 || counter_samples > 0 {
                        debug!(
                            target: "sflow",
                            "Processed: {} flow samples, {} counter samples",
                            flow_samples, counter_samples
                        );
                    }

                    crate::metrics::inc_packets();
                    crate::metrics::inc_sflow_packets();
                    crate::metrics::inc_bytes(size as u32);
                },
                Err(e) => {
                    warn!("Failed to receive sFlow packet: {}", e);
                },
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sample_format_try_from_flow() {
        let result = SampleFormat::try_from(1);
        assert!(result.is_ok());
        matches!(result.unwrap(), SampleFormat::Flow);
    }

    #[test]
    fn test_sample_format_try_from_counter() {
        let result = SampleFormat::try_from(2);
        assert!(result.is_ok());
        matches!(result.unwrap(), SampleFormat::Counter);
    }

    #[test]
    fn test_sample_format_try_from_expanded_flow() {
        let result = SampleFormat::try_from(3);
        assert!(result.is_ok());
        matches!(result.unwrap(), SampleFormat::ExpandedFlow);
    }

    #[test]
    fn test_sample_format_try_from_expanded_counter() {
        let result = SampleFormat::try_from(4);
        assert!(result.is_ok());
        matches!(result.unwrap(), SampleFormat::ExpandedCounter);
    }

    #[test]
    fn test_sample_format_try_from_invalid() {
        assert!(SampleFormat::try_from(0).is_err());
        assert!(SampleFormat::try_from(5).is_err());
        assert!(SampleFormat::try_from(999).is_err());
    }

    #[test]
    fn test_sflow_sample_summary_struct() {
        let summary = SflowSampleSummary {
            sample_type: 1,
            sample_count: 10,
            flow_samples: 5,
            counter_samples: 5,
        };

        assert_eq!(summary.sample_type, 1);
        assert_eq!(summary.sample_count, 10);
        assert_eq!(summary.flow_samples, 5);
        assert_eq!(summary.counter_samples, 5);
    }

    #[test]
    fn test_sflow_collector_new() {
        let collector = SflowCollector::new(6343);
        assert_eq!(collector.port, 6343);
    }

    #[test]
    fn test_sflow_collector_custom_port() {
        let collector = SflowCollector::new(9999);
        assert_eq!(collector.port, 9999);
    }

    #[test]
    fn test_sflow_v5_header_parsing_simulation() {
        let header: [u8; 28] = [
            0, 0, 0, 5, // version = 5
            0, 0, 0, 1, // agent address type = IPv4
            192, 168, 1, 1, // agent IP
            0, 0, 0, 0, // sub-agent ID
            0, 0, 0, 100, // sequence
            0, 0, 3, 232, // uptime = 1000
            0, 0, 0, 2, // num samples = 2
        ];

        let version = u32::from_be_bytes([header[0], header[1], header[2], header[3]]);
        assert_eq!(version, 5);

        let agent_type = u32::from_be_bytes([header[4], header[5], header[6], header[7]]);
        assert_eq!(agent_type, 1);

        let num_samples = u32::from_be_bytes([header[24], header[25], header[26], header[27]]);
        assert_eq!(num_samples, 2);
    }

    #[test]
    fn test_sflow_sample_type_parsing() {
        let sample_type: u32 = 0x00000001;
        let enterprise = (sample_type >> 12) & 0xFFFFF;
        let format = sample_type & 0xFFF;

        assert_eq!(enterprise, 0);
        assert_eq!(format, 1);
    }
}
