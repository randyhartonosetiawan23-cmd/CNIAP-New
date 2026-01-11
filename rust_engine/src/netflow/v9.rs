use super::v5::NetFlowError;
use bytes::{Buf, Bytes};
use serde::Serialize;
use std::collections::HashMap;

/// NetFlow v9 Header (20 bytes)
#[derive(Debug, Clone, Serialize)]
pub struct NetFlowV9Header {
    pub version: u16,
    pub count: u16,
    pub sys_uptime: u32,
    pub unix_secs: u32,
    pub sequence: u32,
    pub source_id: u32,
}

impl NetFlowV9Header {
    pub const SIZE: usize = 20;

    pub fn parse(buf: &mut impl Buf) -> Result<Self, NetFlowError> {
        if buf.remaining() < Self::SIZE {
            return Err(NetFlowError::TooShort);
        }

        let version = buf.get_u16();
        if version != 9 {
            return Err(NetFlowError::InvalidVersion(version));
        }

        Ok(Self {
            version,
            count: buf.get_u16(),
            sys_uptime: buf.get_u32(),
            unix_secs: buf.get_u32(),
            sequence: buf.get_u32(),
            source_id: buf.get_u32(),
        })
    }
}

/// Field Type definitions (Standard NetFlow v9)
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize)]
pub enum FieldType {
    InBytes = 1,
    InPkts = 2,
    Flows = 3,
    Protocol = 4,
    SrcTos = 5,
    TcpFlags = 6,
    L4SrcPort = 7,
    Ipv4SrcAddr = 8,
    SrcMask = 9,
    InputSnmp = 10,
    L4DstPort = 11,
    Ipv4DstAddr = 12,
    DstMask = 13,
    OutputSnmp = 14,
    Ipv4NextHop = 15,
    SrcAs = 16,
    DstAs = 17,
    LastSwitched = 21,
    FirstSwitched = 22,
    Ipv6SrcAddr = 27,
    Ipv6DstAddr = 28,
    Ipv6NextHop = 62,
    Unknown,
}

impl From<u16> for FieldType {
    fn from(v: u16) -> Self {
        match v {
            1 => FieldType::InBytes,
            2 => FieldType::InPkts,
            3 => FieldType::Flows,
            4 => FieldType::Protocol,
            5 => FieldType::SrcTos,
            6 => FieldType::TcpFlags,
            7 => FieldType::L4SrcPort,
            8 => FieldType::Ipv4SrcAddr,
            9 => FieldType::SrcMask,
            10 => FieldType::InputSnmp,
            11 => FieldType::L4DstPort,
            12 => FieldType::Ipv4DstAddr,
            13 => FieldType::DstMask,
            14 => FieldType::OutputSnmp,
            15 => FieldType::Ipv4NextHop,
            16 => FieldType::SrcAs,
            17 => FieldType::DstAs,
            21 => FieldType::LastSwitched,
            22 => FieldType::FirstSwitched,
            27 => FieldType::Ipv6SrcAddr,
            28 => FieldType::Ipv6DstAddr,
            62 => FieldType::Ipv6NextHop,
            _ => FieldType::Unknown,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct TemplateField {
    pub field_type: FieldType,
    pub length: u16,
}

#[derive(Debug, Clone, Serialize)]
pub struct TemplateRecord {
    pub template_id: u16,
    pub field_count: u16,
    pub fields: Vec<TemplateField>,
}

#[allow(dead_code)] // Reserved for future detailed flow parsing
#[derive(Debug, Clone, Serialize)]
pub enum FlowValue {
    U8(u8),
    U16(u16),
    U32(u32),
    U64(u64),
    U128(u128),     // IPv6
    Bytes(Vec<u8>), // String or other blobs
    Ip4(std::net::Ipv4Addr),
    Ip6(std::net::Ipv6Addr),
    Mac(String), // Or [u8; 6]
}

#[allow(dead_code)] // Reserved for future detailed flow parsing
#[derive(Debug, Clone, Serialize)]
pub struct DataRecord {
    pub fields: HashMap<FieldType, FlowValue>,
}

#[allow(dead_code)] // Reserved for future detailed flow parsing
impl DataRecord {
    pub fn parse(buf: &mut impl Buf, template: &TemplateRecord) -> Result<Self, NetFlowError> {
        let mut fields = HashMap::new();

        for temp_field in &template.fields {
            if buf.remaining() < temp_field.length as usize {
                return Err(NetFlowError::TooShort);
            }

            let value = match temp_field.field_type {
                FieldType::Ipv4SrcAddr | FieldType::Ipv4DstAddr | FieldType::Ipv4NextHop => {
                    if temp_field.length == 4 {
                        FlowValue::Ip4(std::net::Ipv4Addr::from(buf.get_u32()))
                    } else {
                        // Unexpected length for IPv4, treat as bytes or u32?
                        // Fallback to reading raw
                        let len = temp_field.length as usize;
                        let mut data = vec![0u8; len];
                        buf.copy_to_slice(&mut data);
                        FlowValue::Bytes(data)
                    }
                },
                FieldType::Ipv6SrcAddr | FieldType::Ipv6DstAddr | FieldType::Ipv6NextHop => {
                    if temp_field.length == 16 {
                        FlowValue::Ip6(std::net::Ipv6Addr::from(buf.get_u128()))
                    } else {
                        let len = temp_field.length as usize;
                        let mut data = vec![0u8; len];
                        buf.copy_to_slice(&mut data);
                        FlowValue::Bytes(data)
                    }
                },
                FieldType::InBytes | FieldType::InPkts | FieldType::Flows => {
                    match temp_field.length {
                        1 => FlowValue::U8(buf.get_u8()),
                        2 => FlowValue::U16(buf.get_u16()),
                        4 => FlowValue::U32(buf.get_u32()),
                        8 => FlowValue::U64(buf.get_u64()),
                        _ => {
                            let len = temp_field.length as usize;
                            let mut data = vec![0u8; len];
                            buf.copy_to_slice(&mut data);
                            FlowValue::Bytes(data)
                        },
                    }
                },
                _ => {
                    // Generic handling based on length
                    match temp_field.length {
                        1 => FlowValue::U8(buf.get_u8()),
                        2 => FlowValue::U16(buf.get_u16()),
                        4 => FlowValue::U32(buf.get_u32()),
                        8 => FlowValue::U64(buf.get_u64()),
                        len => {
                            let mut data = vec![0u8; len as usize];
                            buf.copy_to_slice(&mut data);
                            FlowValue::Bytes(data)
                        },
                    }
                },
            };
            fields.insert(temp_field.field_type, value);
        }

        Ok(Self { fields })
    }
}

#[derive(Debug, Clone, Serialize)]
pub enum FlowSet {
    Template(Vec<TemplateRecord>),
    Data {
        template_id: u16,
        #[serde(skip)]
        data: Bytes, // Raw data, skipped in serialization
    },
    OptionsTemplate, // Skip for now
}

#[derive(Debug, Serialize)]
pub struct NetFlowV9Packet {
    pub header: NetFlowV9Header,
    pub flow_sets: Vec<FlowSet>,
}

impl NetFlowV9Packet {
    pub fn parse(mut buf: Bytes) -> Result<Self, NetFlowError> {
        let header = NetFlowV9Header::parse(&mut buf)?;
        let mut flow_sets = Vec::new();

        // While useful data remains
        while buf.remaining() >= 4 {
            let flow_set_id = buf.get_u16();
            let length = buf.get_u16(); // Length includes header

            if length < 4 {
                break; // Error or padding
            }

            let content_len = (length as usize) - 4;
            if buf.remaining() < content_len {
                break; // Partial packet
            }

            let mut content = buf.copy_to_bytes(content_len);

            if flow_set_id == 0 {
                // Template FlowSet
                let mut templates = Vec::new();
                while content.remaining() >= 4 {
                    let template_id = content.get_u16();
                    let field_count = content.get_u16();

                    let mut fields = Vec::with_capacity(field_count as usize);
                    for _ in 0..field_count {
                        if content.remaining() < 4 {
                            break;
                        }
                        let f_type = content.get_u16();
                        let f_len = content.get_u16();
                        fields.push(TemplateField {
                            field_type: FieldType::from(f_type),
                            length: f_len,
                        });
                    }

                    templates.push(TemplateRecord {
                        template_id,
                        field_count,
                        fields,
                    });
                }
                flow_sets.push(FlowSet::Template(templates));
            } else if flow_set_id == 1 {
                // Options Template - Skip
                flow_sets.push(FlowSet::OptionsTemplate);
            } else {
                // Data FlowSet
                flow_sets.push(FlowSet::Data {
                    template_id: flow_set_id,
                    data: content,
                });
            }
        }

        Ok(Self { header, flow_sets })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Helper to create a valid NetFlow v9 header (20 bytes)
    fn make_v9_header(count: u16) -> Vec<u8> {
        let mut buf = Vec::with_capacity(20);
        buf.extend_from_slice(&9u16.to_be_bytes()); // Version
        buf.extend_from_slice(&count.to_be_bytes()); // Count
        buf.extend_from_slice(&1000000u32.to_be_bytes()); // sys_uptime
        buf.extend_from_slice(&1703161234u32.to_be_bytes()); // unix_secs
        buf.extend_from_slice(&42u32.to_be_bytes()); // sequence
        buf.extend_from_slice(&100u32.to_be_bytes()); // source_id
        buf
    }

    // =========================================================================
    // Header Parsing Tests
    // =========================================================================

    #[test]
    fn test_v9_header_parse_valid() {
        let data = make_v9_header(5);
        let mut buf = Bytes::from(data);

        let header = NetFlowV9Header::parse(&mut buf).expect("Should parse valid header");

        assert_eq!(header.version, 9);
        assert_eq!(header.count, 5);
        assert_eq!(header.sequence, 42);
        assert_eq!(header.source_id, 100);
    }

    #[test]
    fn test_v9_header_parse_too_short() {
        let data = vec![0u8; 10]; // Only 10 bytes, need 20
        let mut buf = Bytes::from(data);

        let result = NetFlowV9Header::parse(&mut buf);

        assert!(matches!(result, Err(NetFlowError::TooShort)));
    }

    #[test]
    fn test_v9_header_parse_invalid_version() {
        let mut data = make_v9_header(1);
        // Change version to 5 (invalid for v9 parser)
        data[0] = 0;
        data[1] = 5;
        let mut buf = Bytes::from(data);

        let result = NetFlowV9Header::parse(&mut buf);

        assert!(matches!(result, Err(NetFlowError::InvalidVersion(5))));
    }

    // =========================================================================
    // FieldType Conversion Tests
    // =========================================================================

    #[test]
    fn test_field_type_from_known() {
        assert_eq!(FieldType::from(1u16), FieldType::InBytes);
        assert_eq!(FieldType::from(4u16), FieldType::Protocol);
        assert_eq!(FieldType::from(8u16), FieldType::Ipv4SrcAddr);
        assert_eq!(FieldType::from(12u16), FieldType::Ipv4DstAddr);
    }

    #[test]
    fn test_field_type_from_unknown() {
        assert_eq!(FieldType::from(999u16), FieldType::Unknown);
        assert_eq!(FieldType::from(0u16), FieldType::Unknown);
    }

    // =========================================================================
    // Full Packet Parsing Tests
    // =========================================================================

    #[test]
    fn test_v9_packet_parse_template() {
        let mut data = make_v9_header(1);

        // Template FlowSet (ID 0)
        data.extend_from_slice(&0u16.to_be_bytes()); // FlowSet ID 0 = Template
        data.extend_from_slice(&16u16.to_be_bytes()); // Length = 16 (4 header + 12 template)

        // Template Record
        data.extend_from_slice(&256u16.to_be_bytes()); // Template ID
        data.extend_from_slice(&2u16.to_be_bytes()); // Field Count
        data.extend_from_slice(&8u16.to_be_bytes()); // Field 1 Type (Ipv4SrcAddr)
        data.extend_from_slice(&4u16.to_be_bytes()); // Field 1 Len
        data.extend_from_slice(&12u16.to_be_bytes()); // Field 2 Type (Ipv4DstAddr)
        data.extend_from_slice(&4u16.to_be_bytes()); // Field 2 Len

        let packet = NetFlowV9Packet::parse(Bytes::from(data)).expect("Should parse");

        assert_eq!(packet.header.version, 9);
        assert_eq!(packet.flow_sets.len(), 1);

        match &packet.flow_sets[0] {
            FlowSet::Template(templates) => {
                assert_eq!(templates.len(), 1);
                assert_eq!(templates[0].template_id, 256);
                assert_eq!(templates[0].fields.len(), 2);
                assert_eq!(templates[0].fields[0].field_type, FieldType::Ipv4SrcAddr);
            },
            _ => panic!("Expected Template FlowSet"),
        }
    }

    #[test]
    fn test_v9_packet_parse_data() {
        let mut data = make_v9_header(1);

        // Data FlowSet (ID 256 = Template ID)
        data.extend_from_slice(&256u16.to_be_bytes()); // FlowSet ID = Template ID
        data.extend_from_slice(&12u16.to_be_bytes()); // Length = 12 (4 header + 8 data)
        data.extend_from_slice(&[192, 168, 1, 1]); // Src IP
        data.extend_from_slice(&[10, 0, 0, 1]); // Dst IP

        let packet = NetFlowV9Packet::parse(Bytes::from(data)).expect("Should parse");

        assert_eq!(packet.flow_sets.len(), 1);

        match &packet.flow_sets[0] {
            FlowSet::Data { template_id, data } => {
                assert_eq!(*template_id, 256);
                assert_eq!(data.len(), 8);
            },
            _ => panic!("Expected Data FlowSet"),
        }
    }

    #[test]
    fn test_v9_packet_parse_empty() {
        let data = make_v9_header(0);

        let packet = NetFlowV9Packet::parse(Bytes::from(data)).expect("Should parse empty packet");

        assert_eq!(packet.header.count, 0);
        assert_eq!(packet.flow_sets.len(), 0);
    }

    #[test]
    fn test_v9_data_parsing_ipv6() {
        // Create a template with IPv6 Src (27) and Dst (28)
        let template = TemplateRecord {
            template_id: 300,
            field_count: 2,
            fields: vec![
                TemplateField {
                    field_type: FieldType::Ipv6SrcAddr,
                    length: 16,
                },
                TemplateField {
                    field_type: FieldType::Ipv6DstAddr,
                    length: 16,
                },
            ],
        };

        // Create data: 2x 16 bytes for IPv6
        // src = ::1 (localhost), dst = 2001:db8::1
        let mut data = Vec::new();
        // ::1
        data.extend_from_slice(&[0; 15]);
        data.push(1);
        // 2001:db8::1
        data.extend_from_slice(&[0x20, 0x01, 0x0d, 0xb8]);
        data.extend_from_slice(&[0; 11]);
        data.push(1);

        let mut buf = Bytes::from(data);
        let record = DataRecord::parse(&mut buf, &template).expect("Should parse IPv6");

        match record.fields.get(&FieldType::Ipv6SrcAddr).unwrap() {
            FlowValue::Ip6(addr) => assert_eq!(*addr, "::1".parse::<std::net::Ipv6Addr>().unwrap()),
            _ => panic!("Expected IPv6"),
        }
    }
}
