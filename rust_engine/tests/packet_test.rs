use bytes::Bytes;
use cniap_engine::netflow::v5::NetFlowV5Packet;
use std::net::Ipv4Addr;

/// Helper to create a valid NetFlow v5 header (24 bytes)
fn make_v5_header(count: u16) -> Vec<u8> {
    let mut buf = Vec::with_capacity(24);
    buf.extend_from_slice(&5u16.to_be_bytes()); // Version
    buf.extend_from_slice(&count.to_be_bytes()); // Count
    buf.extend_from_slice(&1000000u32.to_be_bytes()); // SysUptime
    buf.extend_from_slice(&1703161234u32.to_be_bytes()); // UnixSecs
    buf.extend_from_slice(&123456789u32.to_be_bytes()); // UnixNSecs
    buf.extend_from_slice(&42u32.to_be_bytes()); // FlowSequence
    buf.push(1); // EngineType
    buf.push(0); // EngineID
    buf.extend_from_slice(&0u16.to_be_bytes()); // SamplingInterval
    buf
}

/// Helper to create a valid NetFlow v5 record (48 bytes)
fn make_v5_record() -> Vec<u8> {
    let mut buf = Vec::with_capacity(48);
    buf.extend_from_slice(&[192, 168, 1, 100]); // src
    buf.extend_from_slice(&[10, 0, 0, 1]); // dst
    buf.extend_from_slice(&[192, 168, 1, 1]); // next_hop
    buf.extend_from_slice(&1u16.to_be_bytes()); // input
    buf.extend_from_slice(&2u16.to_be_bytes()); // output
    buf.extend_from_slice(&1000u32.to_be_bytes()); // pkts
    buf.extend_from_slice(&1500000u32.to_be_bytes()); // octets
    buf.extend_from_slice(&900000u32.to_be_bytes()); // first
    buf.extend_from_slice(&999000u32.to_be_bytes()); // last
    buf.extend_from_slice(&443u16.to_be_bytes()); // src_port
    buf.extend_from_slice(&80u16.to_be_bytes()); // dst_port
    buf.push(0); // pad1
    buf.push(0x18); // tcp_flags
    buf.push(6); // prot
    buf.push(0); // tos
    buf.extend_from_slice(&65001u16.to_be_bytes()); // src_as
    buf.extend_from_slice(&65002u16.to_be_bytes()); // dst_as
    buf.push(24); // src_mask
    buf.push(8); // dst_mask
    buf.extend_from_slice(&[0, 0]); // pad2
    buf
}

#[test]
fn test_integration_v5_packet_parsing() {
    // integration test: verifying the public API works as expected
    let mut data = make_v5_header(1);
    data.extend(make_v5_record());
    let buf = Bytes::from(data);

    let packet = NetFlowV5Packet::parse(buf).expect("Should parse V5 packet via public API");

    assert_eq!(packet.header.version, 5);
    assert_eq!(packet.header.count, 1);
    assert_eq!(packet.records.len(), 1);

    let record = &packet.records[0];
    assert_eq!(record.src_addr, Ipv4Addr::new(192, 168, 1, 100));
    assert_eq!(record.dst_port, 80);
    assert_eq!(record.prot, 6);
}
