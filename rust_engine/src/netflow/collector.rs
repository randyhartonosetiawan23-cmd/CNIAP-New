use bytes::Bytes;
use std::net::{Ipv4Addr, SocketAddr};
use tokio::net::UdpSocket;
use tokio::sync::mpsc;
use tracing::{debug, error, info, warn};

use crate::anomaly::FlowAnomalyDetector;
use crate::netflow::v5::NetFlowV5Packet;
use std::sync::Arc;

/// Standardized Flow Struct for Aggregation
#[derive(Debug, Clone)]
pub struct ParsedFlow {
    pub src_ip: Ipv4Addr,
    pub dst_ip: Ipv4Addr,
    pub src_port: u16,
    pub dst_port: u16,
    pub protocol: u8,
    pub packets: u32,
    pub bytes: u32,
    #[allow(dead_code)] // Used for TCP analysis and security detection
    pub tcp_flags: u8,
    pub timestamp: u32,
    #[allow(dead_code)] // Used for exporter-based routing and filtering
    pub exporter: Ipv4Addr,
}

/// NetFlow Collector Service
pub struct NetFlowCollector {
    port: u16,
    sender: Option<mpsc::Sender<Vec<ParsedFlow>>>,
    detector: Option<Arc<FlowAnomalyDetector>>,
}

impl NetFlowCollector {
    /// Create new collector.
    /// sender is Optional to allow running without aggregation if needed.
    /// Create new collector.
    /// sender is Optional to allow running without aggregation if needed.
    pub fn new(
        port: u16,
        sender: mpsc::Sender<Vec<ParsedFlow>>,
        detector: Arc<FlowAnomalyDetector>,
    ) -> Self {
        Self {
            port,
            sender: Some(sender),
            detector: Some(detector),
        }
    }

    /// Start the collector loop
    pub async fn start(self) -> std::io::Result<()> {
        let addr = format!("0.0.0.0:{}", self.port);
        let socket = UdpSocket::bind(&addr).await?;

        info!("NetFlow Collector listening on {}", addr);

        // Buffer size: 65535 (Max UDP)
        let mut buf = vec![0u8; 65535];
        let sender = self.sender.clone(); // Clone for the loop if needed, though we spawn tasks
        let detector = self.detector.clone();

        // We wrap sender in Arc to share across spawned tasks if we clone it per packet
        // Actually, mpsc::Sender is cloneable and cheap.

        loop {
            match socket.recv_from(&mut buf).await {
                Ok((size, peer)) => {
                    // Increment global packet counter
                    crate::metrics::inc_packets();
                    crate::metrics::inc_bytes(size as u32);

                    // Clone data for the spawned task
                    let data = Bytes::copy_from_slice(&buf[..size]);
                    let sender_clone = sender.clone();
                    let detector_clone = detector.clone();

                    tokio::spawn(async move {
                        process_packet(data, peer, sender_clone, detector_clone).await;
                    });
                },
                Err(e) => {
                    error!("Failed to receive UDP packet: {}", e);
                },
            }
        }
    }
}

async fn process_packet(
    data: Bytes,
    peer: SocketAddr,
    sender: Option<mpsc::Sender<Vec<ParsedFlow>>>,
    detector: Option<Arc<FlowAnomalyDetector>>,
) {
    // [ZERO TRUST] Check if exporter is allowed
    let config = crate::config::Config::from_env();
    let peer_ip = peer.ip().to_string();
    if !config.is_exporter_allowed(&peer_ip) {
        warn!(
            target: "netflow",
            "[SECURITY] Rejected packet from unauthorized exporter: {}",
            peer_ip
        );
        return;
    }

    // Check version
    if data.len() < 2 {
        return;
    }
    let version = u16::from_be_bytes([data[0], data[1]]);

    match version {
        5 => match NetFlowV5Packet::parse(data) {
            Ok(packet) => {
                let exporter_ip = match peer.ip() {
                    std::net::IpAddr::V4(ip) => ip,
                    std::net::IpAddr::V6(_) => Ipv4Addr::new(0, 0, 0, 0), // Map v6 for now
                };

                let mut flows = Vec::with_capacity(packet.records.len());

                for record in &packet.records {
                    let flow = ParsedFlow {
                        src_ip: record.src_addr,
                        dst_ip: record.dst_addr,
                        src_port: record.src_port,
                        dst_port: record.dst_port,
                        protocol: record.prot,
                        packets: record.d_pkts,
                        bytes: record.d_octets,
                        tcp_flags: record.tcp_flags,
                        timestamp: packet.header.unix_secs,
                        exporter: exporter_ip,
                    };

                    // [ARCHITECTURAL_NOTE] Inline Anomaly Detection
                    // We detect anomalies *before* aggregation to ensure zero-latency security alerts.
                    // This allows detecting single-packet attacks (like Ping of Death) immediately.
                    // Use SHARED detector for centralized visibility
                    if let Some(d) = &detector {
                        let _ = d.check_flow(&flow);
                    }

                    flows.push(flow);
                }

                debug!(
                    target: "netflow",
                    "Parsed {} flows from {} (v5)",
                    flows.len(), peer
                );

                if let Some(tx) = sender {
                    if let Err(e) = tx.send(flows).await {
                        warn!("Failed to send flows to aggregator: {}", e);
                    }
                }
            },
            Err(e) => {
                warn!(
                    target: "netflow",
                    source_ip = %peer.ip(),
                    error = %e,
                    "Failed to parse NetFlow v5 packet"
                );
            },
        },
        9 => {
            // NetFlow v9 with template caching
            use crate::netflow::template_cache::get_cache;
            use crate::netflow::v9::{FlowSet, NetFlowV9Packet};

            match NetFlowV9Packet::parse(data) {
                Ok(packet) => {
                    let exporter_ip = match peer.ip() {
                        std::net::IpAddr::V4(ip) => ip,
                        std::net::IpAddr::V6(_) => Ipv4Addr::new(0, 0, 0, 0),
                    };

                    debug!(
                        target: "netflow",
                        "Parsed v9 packet: seq={} count={} flowsets={} source={}",
                        packet.header.sequence,
                        packet.header.count,
                        packet.flow_sets.len(),
                        packet.header.source_id
                    );

                    let mut all_flows = Vec::new();

                    // Process each flowset
                    for flow_set in &packet.flow_sets {
                        match flow_set {
                            FlowSet::Template(templates) => {
                                // Cache templates for future data records
                                get_cache().store_templates(exporter_ip, templates);
                            },
                            FlowSet::Data { template_id, data } => {
                                // Parse data records using cached template
                                let flows = get_cache().parse_data_records(
                                    exporter_ip,
                                    *template_id,
                                    data,
                                    packet.header.unix_secs,
                                );
                                all_flows.extend(flows);
                            },
                            FlowSet::OptionsTemplate => {
                                // Options templates not yet supported
                            },
                        }
                    }

                    // Send parsed flows to aggregator
                    if !all_flows.is_empty() {
                        if let Some(tx) = sender {
                            if let Err(e) = tx.send(all_flows).await {
                                warn!("Failed to send v9 flows to aggregator: {}", e);
                            }
                        }
                    }
                },
                Err(e) => {
                    warn!(
                        target: "netflow",
                        source_ip = %peer.ip(),
                        error = %e,
                        "Failed to parse NetFlow v9 packet"
                    );
                },
            }
        },
        v => {
            warn!("Unknown NetFlow version: {}", v);
        },
    }
}
