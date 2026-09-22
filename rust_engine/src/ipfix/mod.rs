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
use crate::nas_cache::NasIpCache;
use parking_lot::RwLock; // [PERF] parking_lot::RwLock doesn't poison and is faster
use std::collections::HashMap;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::sync::{Arc, OnceLock};
use tokio::net::UdpSocket;
use tokio::sync::{mpsc, mpsc::error::TrySendError};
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

fn resolve_ipfix_nas_id(
    exporter_ip: Ipv4Addr,
    lookup: impl Fn(&IpAddr) -> Option<i32>,
) -> Option<i32> {
    lookup(&IpAddr::V4(exporter_ip))
}

fn ipfix_exporter_ipv4(peer: SocketAddr) -> Option<Ipv4Addr> {
    match peer {
        SocketAddr::V4(address) => Some(*address.ip()),
        SocketAddr::V6(_) => None,
    }
}

// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-08-30] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Forward decoded IPFIX records as ParsedFlow batches and resolve
//               exporter NAS identity through the local NAS IP cache.
// REASON      : The collector decoded records only for metrics and discarded
//               them, so UDP/4739 traffic never reached aggregation or storage.
// RISK        : Incorrect exporter identity could attribute flow telemetry to
//               the wrong NAS; a full queue could also lose a batch.
// MITIGATION  : Accept only IPv4 exporters supported by the ParsedFlow contract,
//               resolve the peer IP already used for template lookup, degrade to
//               nas_id=None when unmapped, and use the existing bounded try_send
//               path with an explicit drop metric.
// TESTING     : IPFIX record decoding, NAS resolution, bounded forwarding,
//               cargo test, cargo fmt, and clippy.
// APPROVAL    : Pending repository review.
// REF         : CNIAP-IPFIX-FLOW-FIX-2026-08-30
// ============================================================
pub struct IpfixCollector {
    port: u16,
    flow_tx: mpsc::Sender<Vec<ParsedFlow>>,
    nas_cache: Option<Arc<NasIpCache>>,
}

impl IpfixCollector {
    pub fn new(port: u16, flow_tx: mpsc::Sender<Vec<ParsedFlow>>) -> Self {
        Self {
            port,
            flow_tx,
            nas_cache: None,
        }
    }

    pub fn with_nas_cache(
        port: u16,
        flow_tx: mpsc::Sender<Vec<ParsedFlow>>,
        nas_cache: Option<Arc<NasIpCache>>,
    ) -> Self {
        let mut collector = Self::new(port, flow_tx);
        collector.nas_cache = nas_cache;
        collector
    }

    fn forward_flows(&self, parsed_flows: Vec<ParsedFlow>) -> usize {
        let flow_count = parsed_flows.len();
        if flow_count == 0 {
            return 0;
        }

        match self.flow_tx.try_send(parsed_flows) {
            Ok(()) => flow_count,
            Err(TrySendError::Full(_)) => {
                crate::metrics::inc_flow_channel_drops();
                warn!(
                    target: "ipfix",
                    "IPFIX flow channel full; dropped {} parsed flows",
                    flow_count
                );
                0
            },
            Err(TrySendError::Closed(_)) => {
                crate::metrics::inc_flow_channel_drops();
                warn!(
                    target: "ipfix",
                    "IPFIX flow channel closed; dropped {} parsed flows",
                    flow_count
                );
                0
            },
        }
    }

    fn parse_data_record(
        data: &[u8],
        record_offset: &mut usize,
        record_end: usize,
        template: &IpfixTemplate,
        exporter_ip: Ipv4Addr,
        timestamp: u32,
        nas_id: Option<i32>,
    ) -> Option<ParsedFlow> {
        let start_offset = *record_offset;
        let mut cursor = start_offset;
        let mut src_ip: Option<u32> = None;
        let mut dst_ip: Option<u32> = None;
        let mut src_port: u16 = 0;
        let mut dst_port: u16 = 0;
        let mut protocol: u8 = 0;
        let mut tcp_flags: u8 = 0;
        let mut bytes: u64 = 0;
        let mut packets: u64 = 0;

        for field in &template.fields {
            // Variable-length information elements require a length prefix in
            // the record and are not represented by the current fixed-width
            // template model. Do not advance into an untrusted record.
            if field.length == 0xFFFF {
                *record_offset = start_offset;
                return None;
            }

            let field_end = match cursor.checked_add(usize::from(field.length)) {
                Some(end) if end <= record_end && end <= data.len() => end,
                _ => {
                    *record_offset = start_offset;
                    return None;
                },
            };
            let field_data = &data[cursor..field_end];

            // Standard IPFIX information elements (RFC 7011 / IANA registry).
            match (field.element_id, field.enterprise_id) {
                (8, None) if field.length == 4 => {
                    src_ip = Some(u32::from_be_bytes([
                        field_data[0],
                        field_data[1],
                        field_data[2],
                        field_data[3],
                    ]));
                },
                (12, None) if field.length == 4 => {
                    dst_ip = Some(u32::from_be_bytes([
                        field_data[0],
                        field_data[1],
                        field_data[2],
                        field_data[3],
                    ]));
                },
                (7, None) if field.length == 2 => {
                    src_port = u16::from_be_bytes([field_data[0], field_data[1]]);
                },
                (11, None) if field.length == 2 => {
                    dst_port = u16::from_be_bytes([field_data[0], field_data[1]]);
                },
                (4, None) if field.length == 1 => {
                    protocol = field_data[0];
                },
                (6, None) if field.length == 1 || field.length == 2 => {
                    tcp_flags = Self::parse_variable_int(field_data).min(u8::MAX as u64) as u8;
                },
                (1, None) => {
                    bytes = Self::parse_variable_int(field_data);
                },
                (2, None) => {
                    packets = Self::parse_variable_int(field_data);
                },
                (eid, Some(enterprise)) => {
                    debug!(
                        target: "ipfix",
                        "Enterprise field: {} (vendor {}), len={}",
                        eid,
                        enterprise,
                        field.length
                    );
                },
                _ => {
                    // Other standard fields are intentionally ignored.
                },
            }

            cursor = field_end;
        }

        *record_offset = cursor;
        let (Some(src_ip), Some(dst_ip)) = (src_ip, dst_ip) else {
            return None;
        };

        Some(ParsedFlow {
            src_ip: Ipv4Addr::from(src_ip.to_be_bytes()),
            dst_ip: Ipv4Addr::from(dst_ip.to_be_bytes()),
            src_port,
            dst_port,
            protocol,
            packets: packets.min(u32::MAX as u64) as u32,
            bytes,
            tcp_flags,
            timestamp,
            exporter: exporter_ip,
            nas_id,
        })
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

                    let exporter_ip = match ipfix_exporter_ipv4(peer) {
                        Some(ip) => ip,
                        None => {
                            crate::metrics::inc_ipfix_invalid_packets();
                            warn!(
                                "Unsupported IPv6 IPFIX exporter {}; only IPv4 flow records are supported",
                                peer
                            );
                            continue;
                        },
                    };
                    let nas_id = self.nas_cache.as_ref().and_then(|cache| {
                        resolve_ipfix_nas_id(exporter_ip, |address| cache.lookup_addr(address))
                    });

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

                    if !(16..=size).contains(&length) {
                        crate::metrics::inc_ipfix_invalid_packets();
                        warn!(
                            "Invalid IPFIX message length from {}: {} bytes in {}-byte datagram",
                            peer, length, size
                        );
                        continue;
                    }

                    debug!(
                        target: "ipfix",
                        "IPFIX packet from {}: len={}, seq={}, domain={}, time={}",
                        peer, length, sequence, domain_id, export_time
                    );

                    // Parse IPFIX sets
                    let mut offset = 16usize;
                    let mut templates_parsed = 0;
                    let mut data_records = 0;
                    let mut parsed_flows = Vec::new();

                    while offset + 4 <= length {
                        let set_id = u16::from_be_bytes([data[offset], data[offset + 1]]);
                        let set_length =
                            u16::from_be_bytes([data[offset + 2], data[offset + 3]]) as usize;

                        if set_length < 4 {
                            break; // Invalid set
                        }

                        let set_end = match offset.checked_add(set_length) {
                            Some(end) if end <= length => end,
                            _ => {
                                crate::metrics::inc_ipfix_invalid_packets();
                                warn!(
                                    "Invalid IPFIX set length from {}: offset={}, length={}",
                                    peer, offset, set_length
                                );
                                break;
                            },
                        };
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

                                    if record_size == 0 {
                                        crate::metrics::inc_ipfix_invalid_packets();
                                        warn!(
                                            "IPFIX template {} has no fixed-width record size",
                                            id
                                        );
                                    } else if let Some(num_records) =
                                        (set_length - 4).checked_div(record_size)
                                    {
                                        let mut record_offset = set_offset;
                                        parsed_flows.reserve(num_records);

                                        for _record_idx in 0..num_records {
                                            let record_start = record_offset;
                                            let flow = Self::parse_data_record(
                                                data,
                                                &mut record_offset,
                                                set_end,
                                                &template,
                                                exporter_ip,
                                                export_time,
                                                nas_id,
                                            );

                                            if let Some(flow) = flow {
                                                if flow.bytes > 0 {
                                                    crate::metrics::inc_bytes(flow.bytes as u32);
                                                }
                                                crate::metrics::inc_flows(1);

                                                if flow.packets > 0 {
                                                    debug!(
                                                        target: "ipfix",
                                                        "Flow: {} bytes, {} packets",
                                                        flow.bytes,
                                                        flow.packets
                                                    );
                                                }

                                                parsed_flows.push(flow);
                                            }

                                            data_records += 1;
                                            if record_offset == record_start {
                                                break;
                                            }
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

                    if data_records > 0 && nas_id.is_none() {
                        crate::metrics::inc_unknown_flow_exporters();
                    }
                    let forwarded_flows = self.forward_flows(parsed_flows);

                    if templates_parsed > 0 || data_records > 0 {
                        debug!(
                            target: "ipfix",
                            "Processed: {} templates, {} data records, {} forwarded flows",
                            templates_parsed,
                            data_records,
                            forwarded_flows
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

    #[test]
    fn test_ipfix_data_record_preserves_flow_and_nas_identity() {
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
                    element_id: 7,
                    length: 2,
                    enterprise_id: None,
                },
                IpfixField {
                    element_id: 11,
                    length: 2,
                    enterprise_id: None,
                },
                IpfixField {
                    element_id: 4,
                    length: 1,
                    enterprise_id: None,
                },
                IpfixField {
                    element_id: 2,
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
        let record = [
            10, 0, 0, 1, // sourceIPv4Address
            8, 8, 8, 8, // destinationIPv4Address
            0x1F, 0x90, // sourceTransportPort: 8080
            0x00, 0x35, // destinationTransportPort: 53
            17,   // protocolIdentifier: UDP
            0x00, 0x00, 0x00, 0x07, // packetDeltaCount
            0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x2A, // octetDeltaCount
        ];

        let mut record_offset = 0;
        let flow = IpfixCollector::parse_data_record(
            &record,
            &mut record_offset,
            record.len(),
            &template,
            Ipv4Addr::new(20, 10, 10, 14),
            1_000_000,
            Some(157),
        )
        .expect("complete IPFIX record should produce a ParsedFlow");

        assert_eq!(record_offset, record.len());
        assert_eq!(flow.src_ip, Ipv4Addr::new(10, 0, 0, 1));
        assert_eq!(flow.dst_ip, Ipv4Addr::new(8, 8, 8, 8));
        assert_eq!(flow.src_port, 8080);
        assert_eq!(flow.dst_port, 53);
        assert_eq!(flow.protocol, 17);
        assert_eq!(flow.packets, 7);
        assert_eq!(flow.bytes, 42);
        assert_eq!(flow.exporter, Ipv4Addr::new(20, 10, 10, 14));
        assert_eq!(flow.nas_id, Some(157));
    }

    #[test]
    fn test_ipfix_nas_resolution_uses_exporter_ip() {
        let exporter_ip = Ipv4Addr::new(20, 10, 10, 14);
        let resolved = resolve_ipfix_nas_id(exporter_ip, |address| {
            (address == &std::net::IpAddr::V4(exporter_ip)).then_some(157)
        });

        assert_eq!(resolved, Some(157));
    }

    #[test]
    fn test_ipfix_rejects_ipv6_exporter_for_ipv4_flow_contract() {
        let peer = "[2001:db8::14]:4739"
            .parse::<std::net::SocketAddr>()
            .expect("test peer should be a valid socket address");

        assert_eq!(ipfix_exporter_ipv4(peer), None);
    }

    #[tokio::test]
    async fn test_ipfix_parsed_flow_batch_is_forwarded() {
        let (flow_tx, mut flow_rx) = mpsc::channel(1);
        let collector = IpfixCollector::new(4739, flow_tx);
        let flow = ParsedFlow {
            src_ip: Ipv4Addr::new(10, 0, 0, 1),
            dst_ip: Ipv4Addr::new(8, 8, 8, 8),
            src_port: 8080,
            dst_port: 53,
            protocol: 17,
            packets: 7,
            bytes: 42,
            tcp_flags: 0,
            timestamp: 1_000_000,
            exporter: Ipv4Addr::new(20, 10, 10, 14),
            nas_id: Some(157),
        };

        assert_eq!(collector.forward_flows(vec![flow.clone()]), 1);
        let received = flow_rx.recv().await.expect("flow batch should be queued");
        assert_eq!(received.len(), 1);
        assert_eq!(received[0].src_ip, flow.src_ip);
        assert_eq!(received[0].dst_ip, flow.dst_ip);
        assert_eq!(received[0].bytes, flow.bytes);
        assert_eq!(received[0].nas_id, flow.nas_id);
    }

    #[tokio::test]
    async fn test_ipfix_datagram_reaches_flow_channel() {
        let port_probe = UdpSocket::bind("127.0.0.1:0")
            .await
            .expect("test port should be available");
        let port = port_probe
            .local_addr()
            .expect("test socket should expose its address")
            .port();
        drop(port_probe);

        let exporter_ip = Ipv4Addr::LOCALHOST;
        let domain_id = u32::from(port);
        let template = IpfixTemplate {
            template_id: 512,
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
                IpfixField {
                    element_id: 2,
                    length: 4,
                    enterprise_id: None,
                },
            ],
        };
        get_ipfix_cache().store(exporter_ip, domain_id, template);

        let record = [
            10, 0, 0, 1, // sourceIPv4Address
            8, 8, 8, 8, // destinationIPv4Address
            0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x2A, // octetDeltaCount
            0x00, 0x00, 0x00, 0x07, // packetDeltaCount
        ];
        let set_length = 4 + record.len() as u16;
        let message_length = 16 + set_length;
        let mut packet = Vec::with_capacity(message_length as usize);
        packet.extend_from_slice(&10u16.to_be_bytes());
        packet.extend_from_slice(&message_length.to_be_bytes());
        packet.extend_from_slice(&1_000_000u32.to_be_bytes());
        packet.extend_from_slice(&1u32.to_be_bytes());
        packet.extend_from_slice(&domain_id.to_be_bytes());
        packet.extend_from_slice(&512u16.to_be_bytes());
        packet.extend_from_slice(&set_length.to_be_bytes());
        packet.extend_from_slice(&record);

        let (flow_tx, mut flow_rx) = mpsc::channel(1);
        let collector = IpfixCollector::new(port, flow_tx);
        let collector_task = tokio::spawn(async move { collector.start().await });
        let sender = UdpSocket::bind("127.0.0.1:0")
            .await
            .expect("test sender should bind");

        let batch = tokio::time::timeout(std::time::Duration::from_secs(2), async {
            loop {
                sender
                    .send_to(&packet, ("127.0.0.1", port))
                    .await
                    .expect("test datagram should be sent");

                match tokio::time::timeout(std::time::Duration::from_millis(50), flow_rx.recv())
                    .await
                {
                    Ok(Some(batch)) => break batch,
                    Ok(None) => panic!("IPFIX flow channel closed unexpectedly"),
                    Err(_) => continue,
                }
            }
        })
        .await
        .expect("IPFIX datagram should reach the flow channel");

        collector_task.abort();
        let _ = collector_task.await;

        assert_eq!(batch.len(), 1);
        assert_eq!(batch[0].src_ip, Ipv4Addr::new(10, 0, 0, 1));
        assert_eq!(batch[0].dst_ip, Ipv4Addr::new(8, 8, 8, 8));
        assert_eq!(batch[0].bytes, 42);
        assert_eq!(batch[0].packets, 7);
        assert_eq!(batch[0].exporter, exporter_ip);
        assert_eq!(batch[0].nas_id, None);
    }
}
