//! sFlow Collector Module
//!
//! Receives sFlow samples on UDP (default port 6343)
//! Based on sFlow v5 specification (RFC 3176)
//!
//! Parsed flow data is forwarded to a dedicated FlowAggregator instance,
//! mirroring the NetflowService architecture.

use crate::aggregator::{AggregationResult, FlowAggregator};
use crate::models::ParsedFlow;
use crate::nas_cache::NasIpCache;
// [2026-06-06] Codex
// CHANGE  : Drop the now-unused `use bytes::Bytes;` import.
// REASON  : The sFlow hot path switched from Bytes::copy_from_slice to
//           a plain &[u8] slice; the import is no longer referenced.
// IMPACT  : Removes a cargo warning; no behavioural change.
// REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
use std::net::{IpAddr, Ipv4Addr};
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};
use tokio::net::UdpSocket;
use tokio::sync::mpsc;
use tracing::{debug, info, warn};

/// sFlow sample types
#[derive(Debug, Clone, Copy)]
#[allow(dead_code)]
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

/// Internal buffer size for the sFlow → FlowAggregator channel.
const SFLOW_CHANNEL_BUFFER: usize = 1000;

/// Byte offset of the IPv4 protocol field inside an IPv4 header (no options).
const IP_PROTO_OFFSET: usize = 9;
/// Byte offset of src IP inside an IPv4 header.
const IP_SRC_OFFSET: usize = 12;
/// Byte offset of dst IP inside an IPv4 header.
const IP_DST_OFFSET: usize = 16;
/// Minimum IPv4 header length (no options).
const IP_HDR_LEN: usize = 20;
/// Ethernet frame header length (6+6+2).
const ETH_HDR_LEN: usize = 14;
/// Standard sFlow v5 flow-sample header length.
const STANDARD_FLOW_SAMPLE_HEADER_LEN: usize = 32;
/// Expanded sFlow v5 flow-sample header length.
const EXPANDED_FLOW_SAMPLE_HEADER_LEN: usize = 44;

pub struct SflowCollector {
    port: u16,
    /// Sends AggregationResult from the internal FlowAggregator to the global DB writer.
    agg_tx: mpsc::Sender<AggregationResult>,
    nas_cache: Option<Arc<NasIpCache>>,
    short_window_secs: u64,
    long_window_secs: u64,
}

// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Resolve sFlow NAS identity from the agent or packet peer IP.
// REASON      : sFlow records were persisted with nas_id=None even though the
//               runtime already supplied a local NAS IP cache to the collector.
// RISK        : Agent and peer addresses can differ; an incorrect fallback could
//               attribute telemetry to the wrong NAS.
// MITIGATION  : Prefer the RFC agent address, use the UDP peer only when the
//               agent is not mapped, and leave the flow unattributed otherwise.
// TESTING     : Agent-address and peer-address resolution regressions, cargo test,
//               cargo fmt, and clippy.
// APPROVAL    : Pending repository review.
// REF         : CNIAP-RUST-SFLOW-NAS-FIX-2026-07-07
// ============================================================
fn resolve_sflow_nas_id(
    agent_ip: Ipv4Addr,
    peer_ip: IpAddr,
    lookup: impl Fn(&IpAddr) -> Option<i32>,
) -> Option<i32> {
    let agent_addr = IpAddr::V4(agent_ip);
    lookup(&agent_addr).or_else(|| lookup(&peer_ip))
}

impl SflowCollector {
    // [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Retain the historical default constructor as a compatibility API.
    // REASON  : The runtime now uses `with_windows`, but external/test callers
    //           may still construct an sFlow collector with legacy defaults.
    // IMPACT  : Public constructor compatibility; no runtime path change.
    // REF     : CNIAP-FLOW-TOPTALKER-INTEGRATION-2026-08-29
    #[allow(dead_code)]
    pub fn new(
        port: u16,
        agg_tx: mpsc::Sender<AggregationResult>,
        nas_cache: Option<Arc<NasIpCache>>,
    ) -> Self {
        Self::with_windows(port, agg_tx, nas_cache, 60, 300)
    }

    // [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Add configured aggregation windows to the sFlow collector.
    // REASON  : The runtime previously hard-coded 60s/300s while NetFlow and
    //           IPFIX used AGGREGATION_WINDOW_SECS, producing inconsistent
    //           telemetry and top-talker snapshots.
    // IMPACT  : sFlow aggregation cadence and emitted flow metadata.
    // REF     : CNIAP-FLOW-TOPTALKER-INTEGRATION-2026-08-29
    pub fn with_windows(
        port: u16,
        agg_tx: mpsc::Sender<AggregationResult>,
        nas_cache: Option<Arc<NasIpCache>>,
        short_window_secs: u64,
        long_window_secs: u64,
    ) -> Self {
        Self {
            port,
            agg_tx,
            nas_cache,
            short_window_secs,
            long_window_secs,
        }
    }

    /// Start the sFlow collector loop.
    ///
    /// Creates an internal (flow_tx → flow_rx) channel, spawns a dedicated
    /// FlowAggregator, and processes incoming sFlow v5 UDP datagrams.
    pub async fn start(&self) -> std::io::Result<()> {
        let addr = format!("0.0.0.0:{}", self.port);
        let socket = UdpSocket::bind(&addr).await?;
        info!("sFlow Collector listening on {}", addr);

        // Wire up internal aggregator (mirrors NetflowService pattern).
        let (flow_tx, flow_rx) = mpsc::channel::<Vec<ParsedFlow>>(SFLOW_CHANNEL_BUFFER);
        let aggregator_tx = self.agg_tx.clone();
        let short_window_secs = self.short_window_secs;
        let long_window_secs = self.long_window_secs;
        tokio::spawn(async move {
            // [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
            // CHANGE  : Tag sFlow top-talker snapshots with their collector.
            // REASON  : FastAPI merges collector snapshots into one read model;
            //           an untagged report would reintroduce last-writer-wins.
            // IMPACT  : sFlow aggregation metadata and FastAPI cache merging.
            // REF     : CNIAP-FLOW-TOPTALKER-INTEGRATION-2026-08-29
            let mut aggregator = FlowAggregator::with_source_windows(
                aggregator_tx,
                short_window_secs,
                long_window_secs,
                None,
                "sflow",
            );
            aggregator.run(flow_rx).await;
        });

        let mut buf = vec![0u8; 65535];

        loop {
            match socket.recv_from(&mut buf).await {
                Ok((size, peer)) => {
                    // [2026-06-06] Codex
                    // CHANGE  : Parse the sFlow datagram directly from the
                    //           read-only buffer slice instead of copying
                    //           into a Bytes value.
                    // REASON  : Every UDP read allocated a 65kB Bytes
                    //           buffer that was discarded after parsing.
                    //           The parser only does [i] indexing, so a
                    //           &buf[..size] slice is sufficient.
                    // IMPACT  : One allocation removed per sFlow packet;
                    //           buffer is reused on the next iteration.
                    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
                    let data: &[u8] = &buf[..size];

                    // ── sFlow v5 header ─────────────────────────────────
                    if size < 28 {
                        warn!("sFlow packet too small from {}: {} bytes", peer, size);
                        continue;
                    }

                    let version = u32::from_be_bytes([data[0], data[1], data[2], data[3]]);
                    if version != 5 {
                        warn!("Unsupported sFlow version {} from {}", version, peer);
                        continue;
                    }

                    let agent_address_type =
                        u32::from_be_bytes([data[4], data[5], data[6], data[7]]);

                    // Agent IP + header cursor
                    let (agent_ip, header_end) = match agent_address_type {
                        1 => {
                            let ip = Ipv4Addr::new(data[8], data[9], data[10], data[11]);
                            (ip, 12)
                        },
                        2 => (Ipv4Addr::new(0, 0, 0, 0), 24), // IPv6 agent — skip
                        _ => {
                            warn!("Unknown agent address type: {}", agent_address_type);
                            continue;
                        },
                    };

                    if size < header_end + 16 {
                        warn!("sFlow header incomplete from {}", peer);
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

                    let now_ts = SystemTime::now()
                        .duration_since(UNIX_EPOCH)
                        .map(|d| d.as_secs() as u32)
                        .unwrap_or(0);
                    let nas_id = self.nas_cache.as_ref().and_then(|cache| {
                        resolve_sflow_nas_id(agent_ip, peer.ip(), |address| {
                            cache.lookup_addr(address)
                        })
                    });

                    // ── Sample loop ──────────────────────────────────────
                    let mut offset = header_end + 16;
                    let mut parsed_flows: Vec<ParsedFlow> = Vec::new();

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

                        let sample_data_start = offset + 8;
                        let sample_data_end = sample_data_start + sample_length;

                        // Guard against corrupt/truncated packets.
                        if sample_data_end > size {
                            break;
                        }

                        let enterprise = (sample_type >> 12) & 0x000F_FFFF;
                        let format = sample_type & 0xFFF;

                        if enterprise == 0 {
                            match format {
                                1 | 3 => {
                                    // Flow sample (1) or Expanded Flow sample (3).
                                    // A standard flow sample has eight u32 fields (32 bytes);
                                    // an expanded flow sample has eleven u32 fields (44 bytes).
                                    // ============================================================
                                    // CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
                                    // ============================================================
                                    // [DATE: 2026-08-30] [randyhartonosetiawan23@mhs.politala.ac.id]
                                    // CHANGE      : Use the RFC 3176 standard flow-sample header
                                    //               length so num_flow_records is read correctly.
                                    // REASON      : The previous 28-byte offset treated the
                                    //               record-count field as the first record type,
                                    //               causing valid standard sFlow records to be
                                    //               silently ignored by the live collector.
                                    // RISK        : Changing the cursor affects standard sFlow
                                    //               decoding; expanded samples retain their layout.
                                    // MITIGATION  : Keep the expanded 44-byte path unchanged and
                                    //               add a byte-layout regression test plus DEV UDP
                                    //               smoke validation.
                                    // TESTING     : Standard header layout test, full cargo test,
                                    //               clippy, and live DEV sFlow ingestion.
                                    // APPROVAL    : Pending repository review.
                                    // REF         : CNIAP-SFLOW-STANDARD-HEADER-2026-08-30
                                    // ============================================================
                                    let flow_hdr_len: usize = if format == 1 {
                                        STANDARD_FLOW_SAMPLE_HEADER_LEN
                                    } else {
                                        EXPANDED_FLOW_SAMPLE_HEADER_LEN
                                    };

                                    if sample_data_start + flow_hdr_len + 4 > size {
                                        offset = sample_data_end;
                                        continue;
                                    }

                                    // num_elements is the last u32 of the flow-sample header.
                                    let num_elements = u32::from_be_bytes([
                                        data[sample_data_start + flow_hdr_len - 4],
                                        data[sample_data_start + flow_hdr_len - 3],
                                        data[sample_data_start + flow_hdr_len - 2],
                                        data[sample_data_start + flow_hdr_len - 1],
                                    ]);

                                    let mut rec_offset = sample_data_start + flow_hdr_len;

                                    for _ in 0..num_elements {
                                        if rec_offset + 8 > sample_data_end {
                                            break;
                                        }

                                        let rec_ent_fmt = u32::from_be_bytes([
                                            data[rec_offset],
                                            data[rec_offset + 1],
                                            data[rec_offset + 2],
                                            data[rec_offset + 3],
                                        ]);
                                        let rec_len = u32::from_be_bytes([
                                            data[rec_offset + 4],
                                            data[rec_offset + 5],
                                            data[rec_offset + 6],
                                            data[rec_offset + 7],
                                        ])
                                            as usize;

                                        let rec_data_start = rec_offset + 8;
                                        let rec_data_end = rec_data_start + rec_len;

                                        if rec_data_end > sample_data_end {
                                            break;
                                        }

                                        let rec_enterprise = (rec_ent_fmt >> 12) & 0x000F_FFFF;
                                        let rec_format = rec_ent_fmt & 0xFFF;

                                        // Handle Raw Packet Header (enterprise=0, format=1)
                                        if rec_enterprise == 0 && rec_format == 1 && rec_len >= 16 {
                                            // Raw Packet Header record layout:
                                            // header_protocol (4) | frame_length (4) |
                                            // stripped (4) | header_size (4) | header bytes
                                            let header_protocol = u32::from_be_bytes([
                                                data[rec_data_start],
                                                data[rec_data_start + 1],
                                                data[rec_data_start + 2],
                                                data[rec_data_start + 3],
                                            ]);
                                            let frame_length = u32::from_be_bytes([
                                                data[rec_data_start + 4],
                                                data[rec_data_start + 5],
                                                data[rec_data_start + 6],
                                                data[rec_data_start + 7],
                                            ]);
                                            let header_size = u32::from_be_bytes([
                                                data[rec_data_start + 12],
                                                data[rec_data_start + 13],
                                                data[rec_data_start + 14],
                                                data[rec_data_start + 15],
                                            ])
                                                as usize;

                                            let raw_hdr_start = rec_data_start + 16;
                                            let raw_hdr_end = raw_hdr_start + header_size;

                                            if raw_hdr_end > rec_data_end {
                                                rec_offset = rec_data_end;
                                                continue;
                                            }

                                            // Determine where IPv4 header starts:
                                            // protocol=1  → Ethernet (skip ETH_HDR_LEN bytes)
                                            // protocol=11 → raw IPv4
                                            let ip_base = match header_protocol {
                                                1 => raw_hdr_start + ETH_HDR_LEN,
                                                11 => raw_hdr_start,
                                                _ => {
                                                    rec_offset = rec_data_end;
                                                    continue;
                                                },
                                            };

                                            // Need at least IP_HDR_LEN bytes.
                                            if ip_base + IP_HDR_LEN > raw_hdr_end {
                                                rec_offset = rec_data_end;
                                                continue;
                                            }

                                            // Sanity-check: high nibble must be 4 (IPv4).
                                            if (data[ip_base] >> 4) != 4 {
                                                rec_offset = rec_data_end;
                                                continue;
                                            }

                                            let ip_proto = data[ip_base + IP_PROTO_OFFSET];
                                            let src_ip = Ipv4Addr::new(
                                                data[ip_base + IP_SRC_OFFSET],
                                                data[ip_base + IP_SRC_OFFSET + 1],
                                                data[ip_base + IP_SRC_OFFSET + 2],
                                                data[ip_base + IP_SRC_OFFSET + 3],
                                            );
                                            let dst_ip = Ipv4Addr::new(
                                                data[ip_base + IP_DST_OFFSET],
                                                data[ip_base + IP_DST_OFFSET + 1],
                                                data[ip_base + IP_DST_OFFSET + 2],
                                                data[ip_base + IP_DST_OFFSET + 3],
                                            );

                                            // Port extraction for TCP(6)/UDP(17).
                                            let (src_port, dst_port) = if (ip_proto == 6
                                                || ip_proto == 17)
                                                && ip_base + IP_HDR_LEN + 4 <= raw_hdr_end
                                            {
                                                let tp = ip_base + IP_HDR_LEN;
                                                let sp =
                                                    u16::from_be_bytes([data[tp], data[tp + 1]]);
                                                let dp = u16::from_be_bytes([
                                                    data[tp + 2],
                                                    data[tp + 3],
                                                ]);
                                                (sp, dp)
                                            } else {
                                                (0u16, 0u16)
                                            };

                                            parsed_flows.push(ParsedFlow {
                                                src_ip,
                                                dst_ip,
                                                src_port,
                                                dst_port,
                                                protocol: ip_proto,
                                                packets: 1,
                                                bytes: frame_length as u64,
                                                tcp_flags: 0,
                                                timestamp: now_ts,
                                                exporter: agent_ip,
                                                nas_id,
                                            });

                                            debug!(
                                                target: "sflow",
                                                "sFlow parsed: {}:{} → {}:{} proto={} bytes={}",
                                                src_ip, src_port, dst_ip, dst_port,
                                                ip_proto, frame_length
                                            );
                                        }

                                        rec_offset = rec_data_end;
                                        // Align to 4-byte boundary.
                                        rec_offset = (rec_offset + 3) & !3;
                                    }
                                },
                                2 | 4 => {
                                    // Counter samples — no flow data to extract.
                                    debug!(target: "sflow", "Counter sample (format={})", format);
                                },
                                _ => {
                                    debug!(target: "sflow", "Unknown sFlow sample format: {}", format);
                                },
                            }
                        }

                        offset = sample_data_end;
                        // Align to 4-byte boundary.
                        offset = (offset + 3) & !3;
                    }

                    // Update global metrics.
                    crate::metrics::inc_packets();
                    crate::metrics::inc_sflow_packets();
                    crate::metrics::inc_bytes(size as u32);

                    // Forward extracted flows to the aggregator.
                    if !parsed_flows.is_empty() {
                        let _ = flow_tx.try_send(parsed_flows);
                    }
                },
                Err(e) => {
                    warn!("sFlow UDP recv error: {}", e);
                },
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::aggregator::AggregationResult;

    // Helper: create a dummy agg_tx for tests that don't need real output.
    fn dummy_agg_tx() -> mpsc::Sender<AggregationResult> {
        let (tx, _rx) = mpsc::channel::<AggregationResult>(8);
        tx
    }

    // ── SampleFormat TryFrom ────────────────────────────────────────────────

    #[test]
    fn test_sample_format_flow() {
        assert!(matches!(
            SampleFormat::try_from(1).unwrap(),
            SampleFormat::Flow
        ));
    }

    #[test]
    fn test_sample_format_counter() {
        assert!(matches!(
            SampleFormat::try_from(2).unwrap(),
            SampleFormat::Counter
        ));
    }

    #[test]
    fn test_sample_format_expanded_flow() {
        assert!(matches!(
            SampleFormat::try_from(3).unwrap(),
            SampleFormat::ExpandedFlow
        ));
    }

    #[test]
    fn test_sample_format_expanded_counter() {
        assert!(matches!(
            SampleFormat::try_from(4).unwrap(),
            SampleFormat::ExpandedCounter
        ));
    }

    #[test]
    fn test_sample_format_invalid() {
        assert!(SampleFormat::try_from(0).is_err());
        assert!(SampleFormat::try_from(5).is_err());
        assert!(SampleFormat::try_from(999).is_err());
    }

    // ── SflowCollector construction ─────────────────────────────────────────

    // [DATE: 2026-07-20] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Supply the current optional NATS dependency in collector constructor tests.
    // REASON  : Stale tests still called the pre-NATS constructor and blocked Rust suite compilation.
    // IMPACT  : sFlow constructor test compatibility only; runtime behavior is unchanged.
    // REF     : NAS-RUST-TEST-CONSTRUCTOR-CONTRACT-2026-07-20
    #[test]
    fn test_sflow_collector_new_default_port() {
        let collector = SflowCollector::new(6343, dummy_agg_tx(), None);
        assert_eq!(collector.port, 6343);
    }

    #[test]
    fn test_sflow_collector_new_custom_port() {
        let collector = SflowCollector::new(9999, dummy_agg_tx(), None);
        assert_eq!(collector.port, 9999);
    }

    // ============================================================
    // CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    // ============================================================
    // [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE      : Verify sFlow accepts the same configured aggregation
    //               windows as the other flow collectors.
    // REASON      : Fixed sFlow windows made its top-talker snapshots use a
    //               different cadence from NetFlow and IPFIX.
    // RISK        : Constructor compatibility must remain intact for existing
    //               tests and callers using `new`.
    // MITIGATION  : Retain `new` with the historical defaults and expose an
    //               additive configured constructor for the runtime path.
    // TESTING     : This regression test must fail before the constructor exists;
    //               cargo test, fmt, and clippy remain required.
    // APPROVAL    : Pending repository review.
    // REF         : CNIAP-FLOW-TOPTALKER-INTEGRATION-2026-08-29
    // ============================================================
    #[test]
    fn test_collector_accepts_configured_aggregation_windows() {
        let collector = SflowCollector::with_windows(6343, dummy_agg_tx(), None, 15, 900);
        assert_eq!(collector.short_window_secs, 15);
        assert_eq!(collector.long_window_secs, 900);
    }

    #[test]
    fn test_sflow_nas_id_resolution_prefers_agent_ip() {
        let agent_ip = Ipv4Addr::new(20, 10, 10, 14);
        let peer_ip = IpAddr::V4(Ipv4Addr::new(192, 0, 2, 10));

        let nas_id = resolve_sflow_nas_id(agent_ip, peer_ip, |address| {
            (address == &IpAddr::V4(agent_ip)).then_some(157)
        });

        assert_eq!(nas_id, Some(157));
    }

    #[test]
    fn test_sflow_nas_id_resolution_falls_back_to_peer_ip() {
        let agent_ip = Ipv4Addr::new(0, 0, 0, 0);
        let peer_ip = IpAddr::V4(Ipv4Addr::new(20, 10, 10, 14));

        let nas_id = resolve_sflow_nas_id(agent_ip, peer_ip, |address| {
            (address == &peer_ip).then_some(157)
        });

        assert_eq!(nas_id, Some(157));
    }

    // ── Byte-level parsing helpers (pure unit tests, no network I/O) ────────

    #[test]
    fn test_sflow_v5_header_parsing() {
        let header: [u8; 28] = [
            0, 0, 0, 5, // version = 5
            0, 0, 0, 1, // agent address type = IPv4
            192, 168, 1, 1, // agent IP = 192.168.1.1
            0, 0, 0, 0, // sub-agent ID
            0, 0, 0, 100, // sequence = 100
            0, 0, 3, 232, // uptime = 1000
            0, 0, 0, 2, // num_samples = 2
        ];

        let version = u32::from_be_bytes([header[0], header[1], header[2], header[3]]);
        assert_eq!(version, 5);

        let agent_type = u32::from_be_bytes([header[4], header[5], header[6], header[7]]);
        assert_eq!(agent_type, 1);

        let agent_ip = Ipv4Addr::new(header[8], header[9], header[10], header[11]);
        assert_eq!(agent_ip, Ipv4Addr::new(192, 168, 1, 1));

        let num_samples = u32::from_be_bytes([header[24], header[25], header[26], header[27]]);
        assert_eq!(num_samples, 2);
    }

    #[test]
    fn test_enterprise_format_extraction() {
        // Flow sample: enterprise=0, format=1
        let sample_type: u32 = 0x0000_0001;
        let enterprise = (sample_type >> 12) & 0x000F_FFFF;
        let format = sample_type & 0xFFF;
        assert_eq!(enterprise, 0);
        assert_eq!(format, 1);

        // Counter sample: format=2
        let sample_type2: u32 = 0x0000_0002;
        assert_eq!(sample_type2 & 0xFFF, 2);
    }

    #[test]
    fn test_ipv4_field_extraction() {
        // Synthetic 20-byte IPv4 header: version=4, proto=17 (UDP),
        // src=10.0.0.1, dst=10.0.0.2
        let mut ip_hdr = [0u8; 20];
        ip_hdr[0] = 0x45; // version=4, IHL=5
        ip_hdr[IP_PROTO_OFFSET] = 17; // UDP
        ip_hdr[IP_SRC_OFFSET..IP_SRC_OFFSET + 4].copy_from_slice(&[10, 0, 0, 1]);
        ip_hdr[IP_DST_OFFSET..IP_DST_OFFSET + 4].copy_from_slice(&[10, 0, 0, 2]);

        assert_eq!(ip_hdr[0] >> 4, 4);
        assert_eq!(ip_hdr[IP_PROTO_OFFSET], 17);

        let src = Ipv4Addr::new(
            ip_hdr[IP_SRC_OFFSET],
            ip_hdr[IP_SRC_OFFSET + 1],
            ip_hdr[IP_SRC_OFFSET + 2],
            ip_hdr[IP_SRC_OFFSET + 3],
        );
        assert_eq!(src, Ipv4Addr::new(10, 0, 0, 1));
    }

    #[test]
    fn test_standard_flow_sample_header_layout() {
        let mut header = [0u8; STANDARD_FLOW_SAMPLE_HEADER_LEN];
        header[STANDARD_FLOW_SAMPLE_HEADER_LEN - 4..].copy_from_slice(&1u32.to_be_bytes());

        let num_flow_records = u32::from_be_bytes([
            header[28],
            header[29],
            header[30],
            header[31],
        ]);

        assert_eq!(STANDARD_FLOW_SAMPLE_HEADER_LEN, 32);
        assert_eq!(num_flow_records, 1);
    }

    #[test]
    fn test_port_extraction_udp() {
        // src_port=12345, dst_port=53
        let transport: [u8; 4] = [(12345u16 >> 8) as u8, (12345u16 & 0xFF) as u8, 0, 53];
        let src_port = u16::from_be_bytes([transport[0], transport[1]]);
        let dst_port = u16::from_be_bytes([transport[2], transport[3]]);
        assert_eq!(src_port, 12345);
        assert_eq!(dst_port, 53);
    }
}
