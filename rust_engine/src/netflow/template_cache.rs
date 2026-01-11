//! NetFlow v9 Template Cache
//!
//! Provides stateful template caching required for NetFlow v9/IPFIX data record parsing.
//! Templates are cached per source (exporter IP) and template ID.

use std::collections::HashMap;
use std::net::Ipv4Addr;
use std::sync::{OnceLock, RwLock};
use tracing::{debug, info};

use super::collector::ParsedFlow;
use super::v9::{FieldType, TemplateRecord};

/// Global template cache (lazy initialized)
static TEMPLATE_CACHE_INNER: OnceLock<TemplateCache> = OnceLock::new();

/// Get the global template cache
pub fn get_cache() -> &'static TemplateCache {
    TEMPLATE_CACHE_INNER.get_or_init(TemplateCache::new)
}

/// Thread-safe template cache for NetFlow v9
pub struct TemplateCache {
    /// Map: (exporter_ip, template_id) -> TemplateRecord
    cache: RwLock<HashMap<(Ipv4Addr, u16), TemplateRecord>>,
}

impl TemplateCache {
    pub fn new() -> Self {
        Self {
            cache: RwLock::new(HashMap::new()),
        }
    }

    /// Store templates from a FlowSet
    pub fn store_templates(&self, exporter: Ipv4Addr, templates: &[TemplateRecord]) {
        let mut cache = self.cache.write().unwrap();
        for template in templates {
            let key = (exporter, template.template_id);
            info!(
                target: "netflow",
                "Caching template {} from {} with {} fields",
                template.template_id, exporter, template.fields.len()
            );
            cache.insert(key, template.clone());
        }
    }

    /// Get a template by exporter and ID
    pub fn get_template(&self, exporter: Ipv4Addr, template_id: u16) -> Option<TemplateRecord> {
        let cache = self.cache.read().unwrap();
        cache.get(&(exporter, template_id)).cloned()
    }

    /// Parse data records using cached template
    pub fn parse_data_records(
        &self,
        exporter: Ipv4Addr,
        template_id: u16,
        data: &[u8],
        timestamp: u32,
    ) -> Vec<ParsedFlow> {
        let mut flows = Vec::new();

        let template = match self.get_template(exporter, template_id) {
            Some(t) => t,
            None => {
                debug!(
                    target: "netflow",
                    "No template {} cached for {}", template_id, exporter
                );
                return flows;
            },
        };

        // Calculate record size from template
        let record_size: usize = template.fields.iter().map(|f| f.length as usize).sum();
        if record_size == 0 {
            return flows;
        }

        let mut offset = 0;
        while offset + record_size <= data.len() {
            let mut src_ip = Ipv4Addr::new(0, 0, 0, 0);
            let mut dst_ip = Ipv4Addr::new(0, 0, 0, 0);
            let mut src_port = 0u16;
            let mut dst_port = 0u16;
            let mut protocol = 0u8;
            let mut packets = 0u32;
            let mut bytes = 0u32;
            let mut tcp_flags = 0u8;

            let mut field_offset = offset;
            for field in &template.fields {
                let field_data = &data[field_offset..field_offset + field.length as usize];

                match field.field_type {
                    FieldType::Ipv4SrcAddr if field.length == 4 => {
                        src_ip = Ipv4Addr::new(
                            field_data[0],
                            field_data[1],
                            field_data[2],
                            field_data[3],
                        );
                    },
                    FieldType::Ipv4DstAddr if field.length == 4 => {
                        dst_ip = Ipv4Addr::new(
                            field_data[0],
                            field_data[1],
                            field_data[2],
                            field_data[3],
                        );
                    },
                    FieldType::L4SrcPort if field.length == 2 => {
                        src_port = u16::from_be_bytes([field_data[0], field_data[1]]);
                    },
                    FieldType::L4DstPort if field.length == 2 => {
                        dst_port = u16::from_be_bytes([field_data[0], field_data[1]]);
                    },
                    FieldType::Protocol if field.length == 1 => {
                        protocol = field_data[0];
                    },
                    FieldType::InPkts => {
                        packets = parse_uint(field_data) as u32;
                    },
                    FieldType::InBytes => {
                        bytes = parse_uint(field_data) as u32;
                    },
                    FieldType::TcpFlags if field.length == 1 => {
                        tcp_flags = field_data[0];
                    },
                    _ => {}, // Skip other fields
                }

                field_offset += field.length as usize;
            }

            flows.push(ParsedFlow {
                src_ip,
                dst_ip,
                src_port,
                dst_port,
                protocol,
                packets,
                bytes,
                tcp_flags,
                timestamp,
                exporter,
            });

            offset += record_size;
        }

        debug!(
            target: "netflow",
            "Parsed {} v9 data records from {} using template {}",
            flows.len(), exporter, template_id
        );

        flows
    }
}

/// Parse variable-length unsigned integer (big-endian)
fn parse_uint(data: &[u8]) -> u64 {
    let mut result = 0u64;
    for byte in data {
        result = (result << 8) | (*byte as u64);
    }
    result
}

impl Default for TemplateCache {
    fn default() -> Self {
        Self::new()
    }
}
