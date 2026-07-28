//! IPFIX Collector Module
//!
//! Receives IPFIX (NetFlow v10) on UDP (default port 4739)
//! Based on RFC 7011

// [2026-06-06] Codex
// CHANGE  : Drop the now-unused `use bytes::Bytes;` import.
// REASON  : The IPFIX hot path switched from Bytes::copy_from_slice to
//           a plain &[u8] slice; the import is no longer referenced.
// IMPACT  : Removes a cargo warning; no behavioural change.
// REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
use crate::models::ParsedFlow;
use parking_lot::RwLock; // [PERF] parking_lot::RwLock doesn't poison and is faster
use std::collections::HashMap;
use std::net::Ipv4Addr;
use std::sync::OnceLock;
use tokio::net::UdpSocket;
use tokio::sync::mpsc;
use tracing::{debug, info, warn};

/// Global IPFIX template cache (lazy initialized)
static IPFIX_TEMPLATE_CACHE: OnceLock<IpfixTemplateCache> = OnceLock::new();

fn get_ipfix_cache() -> &'static IpfixTemplateCache {
    IPFIX_TEMPLATE_CACHE.get_or_init(IpfixTemplateCache::new)
}

/// IPFIX Field Information Element
#[derive(Debug, Clone)]
pub struct IpfixField {
    pub element_id: u16,
    pub length: u16,
    pub enterprise_id: Option<u32>,
}

/// IPFIX Template Record
#[derive(Debug, Clone)]
pub struct IpfixTemplate {
    pub template_id: u16,
    pub fields: Vec<IpfixField>,
}

/// IPFIX Template Cache
pub struct IpfixTemplateCache {
    cache: RwLock<HashMap<(Ipv4Addr, u32, u16), IpfixTemplate>>, // (exporter, domain, template_id)
}

impl IpfixTemplateCache {
    pub fn new() -> Self {
        Self {
            cache: RwLock::new(HashMap::new()),
        }
    }

    pub fn store(&self, exporter: Ipv4Addr, domain_id: u32, template: IpfixTemplate) {
        let mut cache = self.cache.write(); // parking_lot doesn't need unwrap()
        let key = (exporter, domain_id, template.template_id);
        info!(
            target: "ipfix",
            "Caching IPFIX template {} from {} domain {} with {} fields",
            template.template_id, exporter, domain_id, template.fields.len()
        );
        cache.insert(key, template);
    }

    pub fn get(
        &self,
        exporter: Ipv4Addr,
        domain_id: u32,
        template_id: u16,
    ) -> Option<IpfixTemplate> {
        let cache = self.cache.read(); // parking_lot doesn't need unwrap()
        cache.get(&(exporter, domain_id, template_id)).cloned()
    }
}

impl Default for IpfixTemplateCache {
    fn default() -> Self {
        Self::new()
    }
}

pub struct IpfixCollector {
    port: u16,
    #[allow(dead_code)]
    flow_tx: mpsc::Sender<Vec<ParsedFlow>>,
}

impl IpfixCollector {
    pub fn new(port: u16, flow_tx: mpsc::Sender<Vec<ParsedFlow>>) -> Self {
        Self { port, flow_tx }
    }

    /// Parse a variable-length integer from IPFIX field data
    fn parse_variable_int(data: &[u8]) -> u64 {
        match data.len() {
            1 => data[0] as u64,
            2 => u16::from_be_bytes([data[0], data[1]]) as u64,
            4 => u32::from_be_bytes([data[0], data[1], data[2], data[3]]) as u64,
            8 => u64::from_be_bytes([
                data[0], data[1], data[2], data[3], data[4], data[5], data[6], data[7],
            ]),
            _ => 0,
        }
    }

    /// Start the IPFIX collector loop
    pub async fn start(&self) -> std::io::Result<()> {
        let addr = format!("0.0.0.0:{}", self.port);
        let socket = UdpSocket::bind(&addr).await?;

        info!("IPFIX Collector listening on {}", addr);

        let mut buf = vec![0u8; 65535];

        loop {
            match socket.recv_from(&mut buf).await {
                Ok((size, peer)) => {
                    // [2026-06-06] Codex
                    // CHANGE  : Parse the IPFIX datagram directly from
                    //           the read-only buffer slice instead of
                    //           copying into a Bytes value.
                    // REASON  : Every UDP read allocated a 65kB Bytes
                    //           buffer that was discarded after parsing.
                    //           The parser only does [i] indexing and
                    //           one &[..] sub-slice, both supported on
                    //           a plain slice.
                    // IMPACT  : One allocation removed per IPFIX packet;
                    //           buffer is reused on the next iteration.
                    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
                    let data: &[u8] = &buf[..size];

                    // Parse IPFIX header (16 bytes minimum)
                    if size < 16 {
                        crate::metrics::inc_ipfix_invalid_packets();
                        warn!("IPFIX packet too small from {}: {} bytes", peer, size);
                        continue;
                    }

                    let exporter_ip = match peer.ip() {
                        std::net::IpAddr::V4(ip) => ip,
                        std::net::IpAddr::V6(_) => Ipv4Addr::new(0, 0, 0, 0),
                    };

                    // IPFIX version is always 10 (0x000a)
                    let version = u16::from_be_bytes([data[0], data[1]]);

                    if version != 10 {
                        crate::metrics::inc_ipfix_invalid_packets();
                        warn!("Unsupported IPFIX version {} from {}", version, peer);
                        continue;
                    }

                    let length = u16::from_be_bytes([data[2], data[3]]) as usize;
                    let export_time = u32::from_be_bytes([data[4], data[5], data[6], data[7]]);
                    let sequence = u32::from_be_bytes([data[8], data[9], data[10], data[11]]);
                    let domain_id = u32::from_be_bytes([data[12], data[13], data[14], data[15]]);

                    debug!(
                        target: "ipfix",
                        "IPFIX packet from {}: len={}, seq={}, domain={}, time={}",
                        peer, length, sequence, domain_id, export_time
                    );

                    // Parse IPFIX sets
                    let mut offset = 16usize;
                    let mut templates_parsed = 0;
                    let mut data_records = 0;

                    while offset + 4 <= size && offset < length {
                        let set_id = u16::from_be_bytes([data[offset], data[offset + 1]]);
                        let set_length =
                            u16::from_be_bytes([data[offset + 2], data[offset + 3]]) as usize;

                        if set_length < 4 {
                            break; // Invalid set
                        }

                        let set_end = offset + set_length;
                        let mut set_offset = offset + 4;

                        match set_id {
                            2 => {
                                // Template Set
                                while set_offset + 4 <= set_end {
                                    let template_id = u16::from_be_bytes([
                                        data[set_offset],
                                        data[set_offset + 1],
                                    ]);
                                    let field_count = u16::from_be_bytes([
                                        data[set_offset + 2],
                                        data[set_offset + 3],
                                    ]);
                                    set_offset += 4;

                                    let mut fields = Vec::with_capacity(field_count as usize);
                                    for _ in 0..field_count {
                                        if set_offset + 4 > set_end {
                                            break;
                                        }
                                        let element_id = u16::from_be_bytes([
                                            data[set_offset],
                                            data[set_offset + 1],
                                        ]);
                                        let field_length = u16::from_be_bytes([
                                            data[set_offset + 2],
                                            data[set_offset + 3],
                                        ]);
                                        set_offset += 4;

                                        // Check enterprise bit
                                        let enterprise_id = if element_id & 0x8000 != 0 {
                                            if set_offset + 4 > set_end {
                                                None
                                            } else {
                                                let eid = u32::from_be_bytes([
                                                    data[set_offset],
                                                    data[set_offset + 1],
                                                    data[set_offset + 2],
                                                    data[set_offset + 3],
                                                ]);
                                                set_offset += 4;
                                                Some(eid)
                                            }
                                        } else {
                                            None
                                        };

                                        fields.push(IpfixField {
                                            element_id: element_id & 0x7FFF,
                                            length: field_length,
                                            enterprise_id,
                                        });
                                    }

                                    let template = IpfixTemplate {
                                        template_id,
                                        fields,
                                    };
                                    get_ipfix_cache().store(exporter_ip, domain_id, template);
                                    templates_parsed += 1;
                                }
                            },
                            3 => {
                                // Options Template Set - skip for now
                                debug!(target: "ipfix", "Skipping Options Template Set");
                            },
                            id if id >= 256 => {
                                // Data Set - parse using cached template
                                if let Some(template) =
                                    get_ipfix_cache().get(exporter_ip, domain_id, id)
                                {
                                    let record_size: usize = template
                                        .fields
                                        .iter()
                                        .map(|f| {
                                            if f.length == 0xFFFF {
                                                0
                                            } else {
                                                f.length as usize
                                            }
                                        })
                                        .sum();

                                    if let Some(num_records) =
                                        (set_length - 4).checked_div(record_size)
                                    {
                                        let mut record_offset = set_offset;

                                        for _record_idx in 0..num_records {
                                            // Extract flow metrics using template fields
                                            let mut src_ip: Option<u32> = None;
                                            let mut dst_ip: Option<u32> = None;
                                            let mut bytes: u64 = 0;
                                            let mut packets: u64 = 0;

                                            for field in &template.fields {
                                                if record_offset + field.length as usize > size {
                                                    break;
                                                }

                                                let field_data = &data[record_offset
                                                    ..record_offset + field.length as usize];

                                                // Parse based on IANA element IDs
                                                // https://www.iana.org/assignments/ipfix/ipfix.xhtml
                                                match (field.element_id, field.enterprise_id) {
                                                    // Standard IPFIX elements (no enterprise)
                                                    (8, None) if field.length == 4 => {
                                                        // sourceIPv4Address
                                                        src_ip = Some(u32::from_be_bytes([
                                                            field_data[0],
                                                            field_data[1],
                                                            field_data[2],
                                                            field_data[3],
                                                        ]));
                                                    },
                                                    (12, None) if field.length == 4 => {
                                                        // destinationIPv4Address
                                                        dst_ip = Some(u32::from_be_bytes([
                                                            field_data[0],
                                                            field_data[1],
                                                            field_data[2],
                                                            field_data[3],
                                                        ]));
                                                    },
                                                    (1, None) => {
                                                        // octetDeltaCount
                                                        bytes =
                                                            Self::parse_variable_int(field_data);
                                                    },
                                                    (2, None) => {
                                                        // packetDeltaCount
                                                        packets =
                                                            Self::parse_variable_int(field_data);
                                                    },
                                                    (eid, Some(enterprise)) => {
                                                        // Enterprise-specific field
                                                        debug!(
                                                            target: "ipfix",
                                                            "Enterprise field: {} (vendor {}), len={}",
                                                            eid, enterprise, field.length
                                                        );
                                                    },
                                                    _ => {
                                                        // Other standard fields - ignore for now
                                                    },
                                                }

                                                record_offset += field.length as usize;
                                            }

                                            // Update metrics with extracted flow data
                                            if bytes > 0 {
                                                crate::metrics::inc_bytes(bytes as u32);
                                            }

                                            if src_ip.is_some() || dst_ip.is_some() {
                                                crate::metrics::inc_flows(1);
                                            }

                                            // Log packet count if available
                                            if packets > 0 {
                                                debug!(
                                                    target: "ipfix",
                                                    "Flow: {} bytes, {} packets",
                                                    bytes, packets
                                                );
                                            }

                                            data_records += 1;
                                        }

                                        debug!(
                                            target: "ipfix",
                                            "Parsed {} data records using template {}",
                                            num_records, id
                                        );
                                    }
                                } else {
                                    crate::metrics::inc_ipfix_template_misses();
                                    debug!(
                                        target: "ipfix",
                                        "No template {} cached for data set",
                                        id
                                    );
                                }
                            },
                            _ => {
                                // Reserved set IDs
                            },
                        }

                        offset = set_end;
                    }

                    if templates_parsed > 0 || data_records > 0 {
                        debug!(
                            target: "ipfix",
                            "Processed: {} templates, {} data records",
                            templates_parsed, data_records
                        );
                    }

                    crate::metrics::inc_packets();
                    crate::metrics::inc_ipfix_packets();
                    crate::metrics::inc_bytes(size as u32);
                },
                Err(e) => {
                    warn!("Failed to receive IPFIX packet: {}", e);
                },
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_ipfix_field_struct() {
        let field = IpfixField {
            element_id: 8, // sourceIPv4Address
            length: 4,
            enterprise_id: None,
        };

        assert_eq!(field.element_id, 8);
        assert_eq!(field.length, 4);
        assert!(field.enterprise_id.is_none());
    }

    #[test]
    fn test_ipfix_field_with_enterprise() {
        let field = IpfixField {
            element_id: 1,
            length: 8,
            enterprise_id: Some(9), // Cisco
        };

        assert_eq!(field.element_id, 1);
        assert_eq!(field.enterprise_id, Some(9));
    }

    #[test]
    fn test_ipfix_template_struct() {
        let template = IpfixTemplate {
            template_id: 256,
            fields: vec![
                IpfixField {
                    element_id: 8,
                    length: 4,
                    enterprise_id: None,
                },
                IpfixField {
                    element_id: 12,
                    length: 4,
                    enterprise_id: None,
                },
                IpfixField {
                    element_id: 1,
                    length: 8,
                    enterprise_id: None,
                },
            ],
        };

        assert_eq!(template.template_id, 256);
        assert_eq!(template.fields.len(), 3);
    }

    #[test]
    fn test_ipfix_template_cache_new() {
        let cache = IpfixTemplateCache::new();
        let result = cache.get(Ipv4Addr::new(192, 168, 1, 1), 0, 256);
        assert!(result.is_none());
    }

    #[test]
    fn test_ipfix_template_cache_store_and_get() {
        let cache = IpfixTemplateCache::new();
        let exporter = Ipv4Addr::new(10, 0, 0, 1);
        let domain_id = 100;

        let template = IpfixTemplate {
            template_id: 300,
            fields: vec![IpfixField {
                element_id: 8,
                length: 4,
                enterprise_id: None,
            }],
        };

        cache.store(exporter, domain_id, template.clone());

        let result = cache.get(exporter, domain_id, 300);
        assert!(result.is_some());

        let retrieved = result.unwrap();
        assert_eq!(retrieved.template_id, 300);
        assert_eq!(retrieved.fields.len(), 1);
    }

    #[test]
    fn test_ipfix_template_cache_different_domain() {
        let cache = IpfixTemplateCache::new();
        let exporter = Ipv4Addr::new(10, 0, 0, 1);

        let template = IpfixTemplate {
            template_id: 256,
            fields: vec![],
        };

        cache.store(exporter, 1, template);

        // Different domain ID should return None
        let result = cache.get(exporter, 2, 256);
        assert!(result.is_none());
    }

    #[test]
    fn test_ipfix_template_cache_default() {
        let cache: IpfixTemplateCache = Default::default();
        let result = cache.get(Ipv4Addr::new(0, 0, 0, 0), 0, 0);
        assert!(result.is_none());
    }

    // [DATE: 2026-07-20] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Supply the current flow sender dependency in collector constructor tests.
    // REASON  : Stale tests still called the pre-channel constructor and blocked Rust suite compilation.
    // IMPACT  : IPFIX constructor test compatibility only; runtime behavior is unchanged.
    // REF     : NAS-RUST-TEST-CONSTRUCTOR-CONTRACT-2026-07-20
    #[test]
    fn test_ipfix_collector_new() {
        let collector = IpfixCollector::new(4739, mpsc::channel(1).0);
        assert_eq!(collector.port, 4739);
    }

    #[test]
    fn test_ipfix_collector_custom_port() {
        let collector = IpfixCollector::new(9999, mpsc::channel(1).0);
        assert_eq!(collector.port, 9999);
    }

    #[test]
    fn test_parse_variable_int_1byte() {
        let data = [0xFF];
        let result = IpfixCollector::parse_variable_int(&data);
        assert_eq!(result, 255);
    }

    #[test]
    fn test_parse_variable_int_2bytes() {
        let data = [0x01, 0x00];
        let result = IpfixCollector::parse_variable_int(&data);
        assert_eq!(result, 256);
    }

    #[test]
    fn test_parse_variable_int_4bytes() {
        let data = [0x00, 0x01, 0x00, 0x00];
        let result = IpfixCollector::parse_variable_int(&data);
        assert_eq!(result, 65536);
    }

    #[test]
    fn test_parse_variable_int_8bytes() {
        let data = [0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00];
        let result = IpfixCollector::parse_variable_int(&data);
        assert_eq!(result, 0x0000000100000000);
    }

    #[test]
    fn test_parse_variable_int_empty() {
        let data: [u8; 0] = [];
        let result = IpfixCollector::parse_variable_int(&data);
        assert_eq!(result, 0);
    }

    #[test]
    fn test_ipfix_header_simulation() {
        // IPFIX header: version (2) + length (2) + export_time (4) + sequence (4) + domain_id (4)
        let header: [u8; 16] = [
            0x00, 0x0A, // version = 10 (IPFIX)
            0x00, 0x50, // length = 80
            0x5F, 0x5E, 0x10, 0x00, // export time
            0x00, 0x00, 0x00, 0x64, // sequence = 100
            0x00, 0x00, 0x00, 0x01, // domain_id = 1
        ];

        let version = u16::from_be_bytes([header[0], header[1]]);
        assert_eq!(version, 10);

        let length = u16::from_be_bytes([header[2], header[3]]) as usize;
        assert_eq!(length, 80);

        let sequence = u32::from_be_bytes([header[8], header[9], header[10], header[11]]);
        assert_eq!(sequence, 100);

        let domain_id = u32::from_be_bytes([header[12], header[13], header[14], header[15]]);
        assert_eq!(domain_id, 1);
    }

    #[test]
    fn test_ipfix_set_id_classification() {
        // Set IDs:
        // 2 = Template Set
        // 3 = Options Template Set
        // >= 256 = Data Set

        let template_set_id: u16 = 2;
        let options_set_id: u16 = 3;
        let data_set_id: u16 = 256;

        assert!(template_set_id == 2);
        assert!(options_set_id == 3);
        assert!(data_set_id >= 256);
    }

    #[test]
    fn test_enterprise_bit_extraction() {
        // Enterprise bit is the MSB of element_id
        let element_id: u16 = 0x8001; // Enterprise bit set + ID 1
        let has_enterprise = (element_id & 0x8000) != 0;
        let actual_id = element_id & 0x7FFF;

        assert!(has_enterprise);
        assert_eq!(actual_id, 1);

        // Standard element without enterprise bit
        let standard_id: u16 = 0x0008; // sourceIPv4Address
        let has_enterprise_2 = (standard_id & 0x8000) != 0;
        assert!(!has_enterprise_2);
    }
}
