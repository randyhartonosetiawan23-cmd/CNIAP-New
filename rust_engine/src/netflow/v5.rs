use bytes::{Buf, Bytes};
use serde::Serialize;
use std::net::Ipv4Addr;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum NetFlowError {
    #[error("Packet too short")]
    TooShort,
    #[error("Invalid version: {0}")]
    InvalidVersion(u16),
}

/// NetFlow v5 Header (24 bytes)
#[derive(Debug, Clone, Serialize)]
pub struct NetFlowV5Header {
    pub version: u16,
    pub count: u16,
    pub sys_uptime: u32,
    pub unix_secs: u32,
    pub unix_nsecs: u32,
    pub flow_sequence: u32,
    pub engine_type: u8,
    pub engine_id: u8,
    pub sampling_interval: u16,
}

impl NetFlowV5Header {
    pub const SIZE: usize = 24;

    pub fn parse(buf: &mut impl Buf) -> Result<Self, NetFlowError> {
        if buf.remaining() < Self::SIZE {
            return Err(NetFlowError::TooShort);
        }

        let version = buf.get_u16();
        if version != 5 {
            return Err(NetFlowError::InvalidVersion(version));
        }

        Ok(Self {
            version,
            count: buf.get_u16(),
            sys_uptime: buf.get_u32(),
            unix_secs: buf.get_u32(),
            unix_nsecs: buf.get_u32(),
            flow_sequence: buf.get_u32(),
            engine_type: buf.get_u8(),
            engine_id: buf.get_u8(),
            sampling_interval: buf.get_u16(),
        })
    }
}

/// NetFlow v5 Record (48 bytes)
#[derive(Debug, Clone, Serialize)]
pub struct NetFlowV5Record {
    pub src_addr: Ipv4Addr,
    pub dst_addr: Ipv4Addr,
    pub next_hop: Ipv4Addr,
    pub input: u16,
    pub output: u16,
    pub d_pkts: u32,
    pub d_octets: u32,
    pub first: u32,
    pub last: u32,
    pub src_port: u16,
    pub dst_port: u16,
    // pad1 (u8) skipped
    pub tcp_flags: u8,
    pub prot: u8,
    pub tos: u8,
    pub src_as: u16,
    pub dst_as: u16,
    pub src_mask: u8,
    pub dst_mask: u8,
    // pad2 (u16) skipped
}

impl NetFlowV5Record {
    pub const SIZE: usize = 48;

    pub fn parse(buf: &mut impl Buf) -> Result<Self, NetFlowError> {
        if buf.remaining() < Self::SIZE {
            return Err(NetFlowError::TooShort);
        }

        let src_addr = Ipv4Addr::from(buf.get_u32());
        let dst_addr = Ipv4Addr::from(buf.get_u32());
        let next_hop = Ipv4Addr::from(buf.get_u32());
        let input = buf.get_u16();
        let output = buf.get_u16();
        let d_pkts = buf.get_u32();
        let d_octets = buf.get_u32();
        let first = buf.get_u32();
        let last = buf.get_u32();
        let src_port = buf.get_u16();
        let dst_port = buf.get_u16();

        buf.advance(1); // pad1

        let tcp_flags = buf.get_u8();
        let prot = buf.get_u8();
        let tos = buf.get_u8();
        let src_as = buf.get_u16();
        let dst_as = buf.get_u16();
        let src_mask = buf.get_u8();
        let dst_mask = buf.get_u8();

        buf.advance(2); // pad2

        Ok(Self {
            src_addr,
            dst_addr,
            next_hop,
            input,
            output,
            d_pkts,
            d_octets,
            first,
            last,
            src_port,
            dst_port,
            tcp_flags,
            prot,
            tos,
            src_as,
            dst_as,
            src_mask,
            dst_mask,
        })
    }
}

#[derive(Debug, Serialize)]
pub struct NetFlowV5Packet {
    pub header: NetFlowV5Header,
    pub records: Vec<NetFlowV5Record>,
}

impl NetFlowV5Packet {
    pub fn parse(mut buf: Bytes) -> Result<Self, NetFlowError> {
        let header = NetFlowV5Header::parse(&mut buf)?;

        let mut records = Vec::with_capacity(header.count as usize);
        for _ in 0..header.count {
            if buf.remaining() < NetFlowV5Record::SIZE {
                break; // Or error? Cisco says ignore partials.
            }
            records.push(NetFlowV5Record::parse(&mut buf)?);
        }

        Ok(Self { header, records })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Helper to create a valid NetFlow v5 header (24 bytes)
    fn make_v5_header(count: u16) -> Vec<u8> {
        let mut buf = Vec::with_capacity(24);
        // Version (2 bytes)
        buf.extend_from_slice(&5u16.to_be_bytes());
        // Count (2 bytes)
        buf.extend_from_slice(&count.to_be_bytes());
        // sys_uptime (4 bytes)
        buf.extend_from_slice(&1000000u32.to_be_bytes());
        // unix_secs (4 bytes)
        buf.extend_from_slice(&1703161234u32.to_be_bytes());
        // unix_nsecs (4 bytes)
        buf.extend_from_slice(&123456789u32.to_be_bytes());
        // flow_sequence (4 bytes)
        buf.extend_from_slice(&42u32.to_be_bytes());
        // engine_type (1 byte)
        buf.push(1);
        // engine_id (1 byte)
        buf.push(0);
        // sampling_interval (2 bytes)
        buf.extend_from_slice(&0u16.to_be_bytes());
        buf
    }

    /// Helper to create a valid NetFlow v5 record (48 bytes)
    fn make_v5_record() -> Vec<u8> {
        let mut buf = Vec::with_capacity(48);
        // src_addr (4 bytes) - 192.168.1.100
        buf.extend_from_slice(&[192, 168, 1, 100]);
        // dst_addr (4 bytes) - 10.0.0.1
        buf.extend_from_slice(&[10, 0, 0, 1]);
        // next_hop (4 bytes) - 192.168.1.1
        buf.extend_from_slice(&[192, 168, 1, 1]);
        // input (2 bytes)
        buf.extend_from_slice(&1u16.to_be_bytes());
        // output (2 bytes)
        buf.extend_from_slice(&2u16.to_be_bytes());
        // d_pkts (4 bytes)
        buf.extend_from_slice(&1000u32.to_be_bytes());
        // d_octets (4 bytes)
        buf.extend_from_slice(&1500000u32.to_be_bytes());
        // first (4 bytes)
        buf.extend_from_slice(&900000u32.to_be_bytes());
        // last (4 bytes)
        buf.extend_from_slice(&999000u32.to_be_bytes());
        // src_port (2 bytes)
        buf.extend_from_slice(&443u16.to_be_bytes());
        // dst_port (2 bytes)
        buf.extend_from_slice(&80u16.to_be_bytes());
        // pad1 (1 byte)
        buf.push(0);
        // tcp_flags (1 byte)
        buf.push(0x18); // PSH + ACK
        // prot (1 byte) - TCP
        buf.push(6);
        // tos (1 byte)
        buf.push(0);
        // src_as (2 bytes)
        buf.extend_from_slice(&65001u16.to_be_bytes());
        // dst_as (2 bytes)
        buf.extend_from_slice(&65002u16.to_be_bytes());
        // src_mask (1 byte)
        buf.push(24);
        // dst_mask (1 byte)
        buf.push(8);
        // pad2 (2 bytes)
        buf.extend_from_slice(&[0, 0]);
        buf
    }

    // =========================================================================
    // Header Parsing Tests
    // =========================================================================

    #[test]
    fn test_header_parse_valid() {
        let data = make_v5_header(5);
        let mut buf = Bytes::from(data);

        let header = NetFlowV5Header::parse(&mut buf).expect("Should parse valid header");

        assert_eq!(header.version, 5);
        assert_eq!(header.count, 5);
        assert_eq!(header.sys_uptime, 1000000);
        assert_eq!(header.flow_sequence, 42);
        assert_eq!(header.engine_type, 1);
        assert_eq!(header.engine_id, 0);
    }

    #[test]
    fn test_header_parse_too_short() {
        let data = vec![0u8; 10]; // Only 10 bytes, need 24
        let mut buf = Bytes::from(data);

        let result = NetFlowV5Header::parse(&mut buf);

        assert!(matches!(result, Err(NetFlowError::TooShort)));
    }

    #[test]
    fn test_header_parse_invalid_version() {
        let mut data = make_v5_header(1);
        // Change version to 9 (invalid for v5 parser)
        data[0] = 0;
        data[1] = 9;
        let mut buf = Bytes::from(data);

        let result = NetFlowV5Header::parse(&mut buf);

        assert!(matches!(result, Err(NetFlowError::InvalidVersion(9))));
    }

    // =========================================================================
    // Record Parsing Tests
    // =========================================================================

    #[test]
    fn test_record_parse_valid() {
        let data = make_v5_record();
        let mut buf = Bytes::from(data);

        let record = NetFlowV5Record::parse(&mut buf).expect("Should parse valid record");

        assert_eq!(record.src_addr, Ipv4Addr::new(192, 168, 1, 100));
        assert_eq!(record.dst_addr, Ipv4Addr::new(10, 0, 0, 1));
        assert_eq!(record.next_hop, Ipv4Addr::new(192, 168, 1, 1));
        assert_eq!(record.src_port, 443);
        assert_eq!(record.dst_port, 80);
        assert_eq!(record.d_pkts, 1000);
        assert_eq!(record.d_octets, 1500000);
        assert_eq!(record.prot, 6); // TCP
        assert_eq!(record.tcp_flags, 0x18); // PSH + ACK
        assert_eq!(record.src_as, 65001);
        assert_eq!(record.dst_as, 65002);
    }

    #[test]
    fn test_record_parse_too_short() {
        let data = vec![0u8; 20]; // Only 20 bytes, need 48
        let mut buf = Bytes::from(data);

        let result = NetFlowV5Record::parse(&mut buf);

        assert!(matches!(result, Err(NetFlowError::TooShort)));
    }

    // =========================================================================
    // Full Packet Parsing Tests
    // =========================================================================

    #[test]
    fn test_packet_parse_single_record() {
        let mut data = make_v5_header(1);
        data.extend(make_v5_record());
        let buf = Bytes::from(data);

        let packet = NetFlowV5Packet::parse(buf).expect("Should parse packet");

        assert_eq!(packet.header.version, 5);
        assert_eq!(packet.header.count, 1);
        assert_eq!(packet.records.len(), 1);
        assert_eq!(packet.records[0].src_addr, Ipv4Addr::new(192, 168, 1, 100));
    }

    #[test]
    fn test_packet_parse_multiple_records() {
        let mut data = make_v5_header(3);
        data.extend(make_v5_record());
        data.extend(make_v5_record());
        data.extend(make_v5_record());
        let buf = Bytes::from(data);

        let packet = NetFlowV5Packet::parse(buf).expect("Should parse packet");

        assert_eq!(packet.header.count, 3);
        assert_eq!(packet.records.len(), 3);
    }

    #[test]
    fn test_packet_parse_empty_records() {
        let data = make_v5_header(0);
        let buf = Bytes::from(data);

        let packet = NetFlowV5Packet::parse(buf).expect("Should parse packet with 0 records");

        assert_eq!(packet.header.count, 0);
        assert_eq!(packet.records.len(), 0);
    }

    #[test]
    fn test_packet_parse_partial_records() {
        // Header claims 3 records but only provide 2
        let mut data = make_v5_header(3);
        data.extend(make_v5_record());
        data.extend(make_v5_record());
        // Missing 3rd record - should parse what's available
        let buf = Bytes::from(data);

        let packet = NetFlowV5Packet::parse(buf).expect("Should parse partial packet");

        assert_eq!(packet.header.count, 3);
        assert_eq!(packet.records.len(), 2); // Only 2 were parseable
    }

    // =========================================================================
    // Serialization Tests
    // =========================================================================

    #[test]
    fn test_header_serialize() {
        let data = make_v5_header(1);
        let mut buf = Bytes::from(data);
        let header = NetFlowV5Header::parse(&mut buf).expect("Should parse");

        let json = serde_json::to_string(&header).expect("Should serialize");

        assert!(json.contains("\"version\":5"));
        assert!(json.contains("\"count\":1"));
    }

    #[test]
    fn test_record_serialize() {
        let data = make_v5_record();
        let mut buf = Bytes::from(data);
        let record = NetFlowV5Record::parse(&mut buf).expect("Should parse");

        let json = serde_json::to_string(&record).expect("Should serialize");

        assert!(json.contains("\"src_port\":443"));
        assert!(json.contains("\"dst_port\":80"));
        assert!(json.contains("\"prot\":6"));
    }
}
