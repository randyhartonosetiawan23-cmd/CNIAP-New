/// Production NetFlow Service using netflow_parser v0.7.3
///
/// Features:
/// - Multi-version support (v5, v7, v9, IPFIX)
/// - LRU template cache (2000 entries, 2h TTL)  
/// - Batch database writes (1000 records)
/// - Full field extraction for V9 and IPFIX
/// - [NEW] Real-time anomaly detection with EWMA and Holt-Winters
use crate::aggregator::{AggregationResult, FlowAggregator};
use crate::anomaly::{DetectedAnomaly, FlowAnomalyDetector};
use crate::models::ParsedFlow;
use crate::queue::QueueClient;
use crate::services::netflow::models::NetFlowLog;
use chrono::Utc;
use netflow_parser::variable_versions::data_number::{DataNumber, FieldValue};
use netflow_parser::variable_versions::ipfix_lookup::{IANAIPFixField, IPFixField};
use netflow_parser::variable_versions::ttl::TtlConfig;
use netflow_parser::variable_versions::v9_lookup::V9Field;
use netflow_parser::{NetflowPacket, NetflowParser};
use sqlx::{PgPool, QueryBuilder, query_builder::Separated};
use std::net::{Ipv4Addr, SocketAddr};
use std::sync::Arc;
use std::time::Duration;
use tokio::net::UdpSocket;
use tokio::sync::mpsc;
use tokio::time;

const BATCH_SIZE: usize = 1000;
const FLUSH_INTERVAL_SECS: u64 = 1;
const CHANNEL_BUFFER: usize = 10000;
const TEMPLATE_CACHE_SIZE: usize = 2000;
const TEMPLATE_TTL_SECS: u64 = 7200;

pub struct NetflowService {
    pool: PgPool,
    port: u16,
    anomaly_detector: Arc<FlowAnomalyDetector>,
    queue_client: Option<Arc<QueueClient>>,
    aggregator_tx: mpsc::Sender<AggregationResult>,
}

impl NetflowService {
    #[allow(dead_code)] // Used in tests/simple deployments
    pub fn new(pool: PgPool, port: u16) -> Self {
        let (tx, _) = mpsc::channel(1);
        Self {
            pool,
            port,
            anomaly_detector: Arc::new(FlowAnomalyDetector::new()),
            queue_client: None,
            aggregator_tx: tx,
        }
    }

    /// Create with queue client and aggregator channel
    pub fn with_queue(
        pool: PgPool,
        port: u16,
        queue_client: Arc<QueueClient>,
        aggregator_tx: mpsc::Sender<AggregationResult>,
    ) -> Self {
        Self {
            pool,
            port,
            anomaly_detector: Arc::new(FlowAnomalyDetector::new()),
            queue_client: Some(queue_client),
            aggregator_tx,
        }
    }

    /// Get reference to anomaly detector (for API access)
    pub fn get_anomaly_detector(&self) -> Arc<FlowAnomalyDetector> {
        self.anomaly_detector.clone()
    }

    pub async fn run(self: Arc<Self>) {
        let addr = format!("0.0.0.0:{}", self.port);
        let socket = match UdpSocket::bind(&addr).await {
            Ok(s) => s,
            Err(e) => {
                eprintln!("❌ Failed to bind NetFlow UDP socket on {}: {}", addr, e);
                return;
            },
        };

        println!(
            "✅ NetFlow Service (v5/v7/v9/IPFIX) listening on UDP {}",
            addr
        );

        let parser = match NetflowParser::builder()
            .with_cache_size(TEMPLATE_CACHE_SIZE)
            .with_ttl(TtlConfig::new(Duration::from_secs(TEMPLATE_TTL_SECS)))
            .build()
        {
            Ok(p) => Arc::new(parking_lot::Mutex::new(p)),
            Err(e) => {
                eprintln!("❌ Failed to build NetFlow parser: {}", e);
                return;
            },
        };

        let (tx, mut rx) = mpsc::channel::<NetFlowLog>(CHANNEL_BUFFER);
        let pool = self.pool.clone();

        let (flow_tx, flow_rx) = mpsc::channel::<Vec<ParsedFlow>>(CHANNEL_BUFFER);
        let aggregator_tx = self.aggregator_tx.clone();

        // Spawn aggregator
        tokio::spawn(async move {
            let mut aggregator = FlowAggregator::new(aggregator_tx);
            aggregator.run(flow_rx).await;
        });

        tokio::spawn(async move {
            let mut batch = Vec::with_capacity(BATCH_SIZE);
            let mut interval = time::interval(Duration::from_secs(FLUSH_INTERVAL_SECS));

            loop {
                tokio::select! {
                    Some(log) = rx.recv() => {
                        batch.push(log);
                        if batch.len() >= BATCH_SIZE {
                            if let Err(e) = Self::flush_batch(&pool, &batch).await {
                                eprintln!("❌ NetFlow batch flush error: {}", e);
                            }
                            batch.clear();
                        }
                    }
                    _ = interval.tick() => {
                        if !batch.is_empty() {
                            if let Err(e) = Self::flush_batch(&pool, &batch).await {
                                eprintln!("❌ NetFlow batch flush error (timeout): {}", e);
                            }
                            batch.clear();
                        }
                    }
                }
            }
        });

        let anomaly_detector = self.anomaly_detector.clone();
        let queue_client = self.queue_client.clone();

        let mut buf = [0u8; 4096];
        loop {
            match socket.recv_from(&mut buf).await {
                Ok((size, source)) => {
                    let data = &buf[..size];

                    // Update global metrics
                    crate::metrics::inc_packets();
                    crate::metrics::inc_bytes(size as u32);

                    let logs = Self::parse_netflow_with_parser(&parser, data, source);
                    let mut parsed_flows = Vec::with_capacity(logs.len());

                    for log in logs {
                        // [NEW] Run anomaly detection on each flow
                        let parsed = Self::netflow_log_to_parsed_flow(&log, source);
                        let anomalies = anomaly_detector.check_flow(&parsed);

                        // Publish anomalies to RabbitMQ if detected
                        if !anomalies.is_empty() {
                            if let Some(ref qc) = queue_client {
                                Self::publish_anomalies(qc.clone(), &anomalies).await;
                            }
                        }

                        parsed_flows.push(parsed);
                        let _ = tx.try_send(log);
                    }

                    // Send to aggregator
                    if !parsed_flows.is_empty() {
                        let _ = flow_tx.try_send(parsed_flows);
                    }
                },
                Err(e) => {
                    eprintln!("NetFlow UDP recv error: {}", e);
                },
            }
        }
    }

    /// Convert NetFlowLog to ParsedFlow for anomaly detection
    fn netflow_log_to_parsed_flow(log: &NetFlowLog, source: SocketAddr) -> ParsedFlow {
        ParsedFlow {
            src_ip: log.src_ip.parse().unwrap_or(Ipv4Addr::UNSPECIFIED),
            dst_ip: log.dst_ip.parse().unwrap_or(Ipv4Addr::UNSPECIFIED),
            src_port: log.src_port as u16,
            dst_port: log.dst_port as u16,
            protocol: log.protocol as u8,
            packets: log.packet_count as u32,
            bytes: log.byte_count as u32,
            tcp_flags: log.tcp_flags as u8,
            timestamp: log.timestamp.timestamp() as u32,
            exporter: match source.ip() {
                std::net::IpAddr::V4(ip) => ip,
                std::net::IpAddr::V6(_) => Ipv4Addr::UNSPECIFIED,
            },
        }
    }

    /// Publish detected anomalies to RabbitMQ
    async fn publish_anomalies(queue_client: Arc<QueueClient>, anomalies: &[DetectedAnomaly]) {
        for anomaly in anomalies {
            let payload = serde_json::json!({
                "anomaly_type": format!("{:?}", anomaly.anomaly_type),
                "src_ip": anomaly.src_ip,
                "dst_ip": anomaly.dst_ip,
                "dst_port": anomaly.dst_port,
                "protocol": anomaly.protocol,
                "bytes": anomaly.bytes,
                "packets": anomaly.packets,
                "severity": anomaly.severity,
                "description": anomaly.description,
            });
            if let Err(e) = queue_client
                .publish("rust.anomaly.detected", "AnomalyDetected", &payload)
                .await
            {
                eprintln!("Failed to publish anomaly: {}", e);
            }
        }
    }

    fn parse_netflow_with_parser(
        parser: &Arc<parking_lot::Mutex<NetflowParser>>,
        data: &[u8],
        _source: SocketAddr,
    ) -> Vec<NetFlowLog> {
        let mut parser_guard = parser.lock();
        let packets = parser_guard.parse_bytes(data);
        drop(parser_guard);

        let mut logs = Vec::new();
        let timestamp = Utc::now();

        for packet in packets {
            match packet {
                NetflowPacket::V5(v5) => {
                    for flow in &v5.flowsets {
                        logs.push(NetFlowLog {
                            timestamp,
                            src_ip: flow.src_addr.to_string(),
                            dst_ip: flow.dst_addr.to_string(),
                            src_port: flow.src_port as i32,
                            dst_port: flow.dst_port as i32,
                            protocol: flow.protocol_number as i32,
                            tcp_flags: flow.tcp_flags as i32,
                            packet_count: flow.d_pkts as i64,
                            byte_count: flow.d_octets as i64,
                            flow_version: 5,
                        });
                    }
                },
                NetflowPacket::V7(v7) => {
                    for flow in &v7.flowsets {
                        logs.push(NetFlowLog {
                            timestamp,
                            src_ip: flow.src_addr.to_string(),
                            dst_ip: flow.dst_addr.to_string(),
                            src_port: flow.src_port as i32,
                            dst_port: flow.dst_port as i32,
                            protocol: flow.protocol_number as i32,
                            tcp_flags: flow.tcp_flags as i32,
                            packet_count: flow.d_pkts as i64,
                            byte_count: flow.d_octets as i64,
                            flow_version: 7,
                        });
                    }
                },
                NetflowPacket::V9(v9) => {
                    for flowset in &v9.flowsets {
                        if let netflow_parser::variable_versions::v9::FlowSetBody::Data(
                            data_flowset,
                        ) = &flowset.body
                        {
                            for record in &data_flowset.fields {
                                if let Some(log) = Self::extract_v9_flow(record, timestamp) {
                                    logs.push(log);
                                }
                            }
                        }
                    }
                },
                NetflowPacket::IPFix(ipfix) => {
                    for flowset in &ipfix.flowsets {
                        if let netflow_parser::variable_versions::ipfix::FlowSetBody::Data(
                            data_flowset,
                        ) = &flowset.body
                        {
                            for record in &data_flowset.fields {
                                if let Some(log) = Self::extract_ipfix_flow(record, timestamp) {
                                    logs.push(log);
                                }
                            }
                        }
                    }
                },
                NetflowPacket::Error(e) => {
                    eprintln!("NetFlow parse error: {:?}", e);
                },
            }
        }

        logs
    }

    fn extract_v9_flow(
        record: &netflow_parser::variable_versions::v9::V9FlowRecord,
        timestamp: chrono::DateTime<Utc>,
    ) -> Option<NetFlowLog> {
        let mut log = NetFlowLog {
            timestamp,
            src_ip: "0.0.0.0".to_string(),
            dst_ip: "0.0.0.0".to_string(),
            src_port: 0,
            dst_port: 0,
            protocol: 0,
            tcp_flags: 0,
            packet_count: 0,
            byte_count: 0,
            flow_version: 9,
        };

        for (field, value) in record {
            match field {
                V9Field::Ipv4SrcAddr => log.src_ip = Self::val_to_ip(value),
                V9Field::Ipv4DstAddr => log.dst_ip = Self::val_to_ip(value),
                V9Field::L4SrcPort => log.src_port = Self::val_to_u64(value) as i32,
                V9Field::L4DstPort => log.dst_port = Self::val_to_u64(value) as i32,
                V9Field::Protocol => log.protocol = Self::val_to_u64(value) as i32,
                V9Field::TcpFlags => log.tcp_flags = Self::val_to_u64(value) as i32,
                V9Field::InPkts => log.packet_count = Self::val_to_u64(value) as i64,
                V9Field::InBytes => log.byte_count = Self::val_to_u64(value) as i64,
                _ => {},
            }
        }

        if log.src_ip == "0.0.0.0" && log.dst_ip == "0.0.0.0" {
            return None; // Skip invalid/empty flows
        }
        Some(log)
    }

    fn extract_ipfix_flow(
        record: &netflow_parser::variable_versions::ipfix::IpFixFlowRecord,
        timestamp: chrono::DateTime<Utc>,
    ) -> Option<NetFlowLog> {
        let mut log = NetFlowLog {
            timestamp,
            src_ip: "0.0.0.0".to_string(),
            dst_ip: "0.0.0.0".to_string(),
            src_port: 0,
            dst_port: 0,
            protocol: 0,
            tcp_flags: 0,
            packet_count: 0,
            byte_count: 0,
            flow_version: 10,
        };

        for (field, value) in record {
            if let IPFixField::IANA(iana) = field {
                match iana {
                    IANAIPFixField::SourceIpv4address => log.src_ip = Self::val_to_ip(value),
                    IANAIPFixField::DestinationIpv4address => log.dst_ip = Self::val_to_ip(value),
                    IANAIPFixField::SourceTransportPort => {
                        log.src_port = Self::val_to_u64(value) as i32
                    },
                    IANAIPFixField::DestinationTransportPort => {
                        log.dst_port = Self::val_to_u64(value) as i32
                    },
                    IANAIPFixField::ProtocolIdentifier => {
                        log.protocol = Self::val_to_u64(value) as i32
                    },
                    IANAIPFixField::TcpControlBits => {
                        log.tcp_flags = Self::val_to_u64(value) as i32
                    },
                    IANAIPFixField::PacketDeltaCount => {
                        log.packet_count = Self::val_to_u64(value) as i64
                    },
                    IANAIPFixField::OctetDeltaCount => {
                        log.byte_count = Self::val_to_u64(value) as i64
                    },
                    _ => {},
                }
            }
        }

        if log.src_ip == "0.0.0.0" && log.dst_ip == "0.0.0.0" {
            return None;
        }
        Some(log)
    }

    fn val_to_ip(val: &FieldValue) -> String {
        match val {
            FieldValue::Ip4Addr(ip) => ip.to_string(),
            FieldValue::Ip6Addr(ip) => ip.to_string(),
            _ => "0.0.0.0".to_string(),
        }
    }

    fn val_to_u64(val: &FieldValue) -> u64 {
        match val {
            FieldValue::DataNumber(n) => match n {
                DataNumber::U8(v) => *v as u64,
                DataNumber::U16(v) => *v as u64,
                DataNumber::U32(v) => *v as u64,
                DataNumber::U64(v) => *v,
                DataNumber::I32(v) => *v as u64,
                _ => 0,
            },
            FieldValue::ProtocolType(p) => u8::from(*p) as u64,
            _ => 0,
        }
    }

    async fn flush_batch(pool: &PgPool, batch: &[NetFlowLog]) -> Result<(), sqlx::Error> {
        if batch.is_empty() {
            return Ok(());
        }

        let mut query_builder = QueryBuilder::new(
            "INSERT INTO traffic_netflow_logs (
                timestamp, src_ip, dst_ip, src_port, dst_port,
                protocol, tcp_flags, packet_count, byte_count, flow_version
            ) ",
        );

        query_builder.push_values(
            batch,
            |mut b: Separated<'_, '_, sqlx::Postgres, &str>, log| {
                b.push_bind(log.timestamp)
                    .push_bind(
                        log.src_ip
                            .parse::<std::net::IpAddr>()
                            .unwrap_or(std::net::IpAddr::V4(std::net::Ipv4Addr::UNSPECIFIED)),
                    )
                    .push_bind(
                        log.dst_ip
                            .parse::<std::net::IpAddr>()
                            .unwrap_or(std::net::IpAddr::V4(std::net::Ipv4Addr::UNSPECIFIED)),
                    )
                    .push_bind(log.src_port)
                    .push_bind(log.dst_port)
                    .push_bind(log.protocol)
                    .push_bind(log.tcp_flags)
                    .push_bind(log.packet_count)
                    .push_bind(log.byte_count)
                    .push_bind(log.flow_version);
            },
        );

        let query = query_builder.build();
        query.execute(pool).await?;

        println!("✅ Flushed {} NetFlow records to database", batch.len());
        Ok(())
    }
}
