// [2026-05-18] engineer@sistem.id
// CHANGE  : Replaced all blocking println! hot-path calls with tracing::debug!
// REASON  : println! is synchronous stdout write (mutex-locked syscall). At thousands
//           of NetFlow packets/sec this was consuming 57-70% CPU for pure I/O.
//           tracing::debug! is zero-cost when RUST_LOG=info (no allocation, no syscall).
// IMPACT  : Rust Engine CPU should drop from ~57% to <5% under normal NetFlow load.
// REF     : none

/// Production NetFlow Service using netflow_parser v0.7.3
///
/// Features:
/// - Multi-version support (v5, v7, v9, IPFIX)
/// - LRU template cache (2000 entries, 2h TTL)
/// - Batch database writes (1000 records)
/// - Full field extraction for V9 and IPFIX
use crate::aggregator::{AggregationResult, FlowAggregator};
use crate::anomaly::{AnomalyThresholds, DetectedAnomaly, FlowAnomalyDetector};
use crate::models::ParsedFlow;
use crate::nas_cache::NasIpCache;
use crate::queue::{NatsClient, QueueClient};
use crate::services::netflow::models::NetFlowLog;
use chrono::Utc;
use netflow_parser::variable_versions::field_value::{DataNumber, FieldValue};
use netflow_parser::variable_versions::ipfix::lookup::{IANAIPFixField, IPFixField};
use netflow_parser::variable_versions::ttl::TtlConfig;
use netflow_parser::{NetflowPacket, NetflowParser, V9Field};
use sqlx::{query_builder::Separated, PgPool, QueryBuilder};
use std::net::{Ipv4Addr, SocketAddr};
use std::sync::Arc;
use std::time::Duration;
use tokio::net::UdpSocket;
use tokio::sync::mpsc;
use tracing::debug;

const CHANNEL_BUFFER: usize = 10000;
const TEMPLATE_CACHE_SIZE: usize = 2000;
const TEMPLATE_TTL_SECS: u64 = 7200;
// [2026-06-06] Codex
// CHANGE  : Bound the anomaly publisher channel.
// REASON  : Replace per-anomaly tokio::spawn fan-out (unbounded) with a
//           single internal worker fed by a bounded mpsc channel.
// IMPACT  : Overflow is observable via cniap_anomaly_queue_drops_total
//           instead of being silently lost in the runtime. CPU and
//           task-spawn churn on anomaly bursts are bounded.
// REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
const ANOMALY_CHANNEL_BUFFER: usize = 1024;

pub struct NetflowService {
    #[allow(dead_code)] // Terdapat pada cadangan fungsi flush_batch
    pool: PgPool,
    port: u16,
    anomaly_detector: Arc<FlowAnomalyDetector>,
    queue_client: Option<Arc<QueueClient>>,
    nats_client: Option<NatsClient>,
    cache_client: Option<Arc<crate::cache::CacheClient>>,
    // [2026-05-18] engineer@sistem.id
    // CHANGE  : Added NasIpCache field to replace per-flow Redis lookup.
    // REASON  : Per-flow Redis GET does not scale. 10 NAS = 195.000 Redis GET/min.
    // IMPACT  : NAS ID resolution now costs 1 DashMap read (nanoseconds) per flow.
    // REF     : src/nas_cache.rs
    nas_ip_cache: Option<Arc<NasIpCache>>,
    aggregator_tx: mpsc::Sender<AggregationResult>,
    short_window_secs: u64,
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
            nats_client: None,
            cache_client: None,
            nas_ip_cache: None,
            aggregator_tx: tx,
            short_window_secs: 60,
        }
    }

    /// Create with queue client and aggregator channel
    pub fn with_queue(
        pool: PgPool,
        port: u16,
        queue_client: Arc<QueueClient>,
        nats_client: Option<NatsClient>,
        cache_client: Option<Arc<crate::cache::CacheClient>>,
        nas_ip_cache: Option<Arc<NasIpCache>>,
        aggregator_tx: mpsc::Sender<AggregationResult>,
        short_window_secs: u64,
    ) -> Self {
        Self {
            pool,
            port,
            // Task 8.1 (Req 8.5, 8.6): construct detector from env-resolved thresholds
            // in the production path; new() keeps AnomalyThresholds::default() for tests.
            anomaly_detector: Arc::new(FlowAnomalyDetector::with_thresholds(
                AnomalyThresholds::from_env(),
            )),
            queue_client: Some(queue_client),
            nats_client,
            cache_client,
            nas_ip_cache,
            aggregator_tx,
            short_window_secs,
        }
    }

    /// Get reference to anomaly detector (for API access)
    pub fn get_anomaly_detector(&self) -> Arc<FlowAnomalyDetector> {
        self.anomaly_detector.clone()
    }

    pub async fn run(self: Arc<Self>) {
        let addr = format!("0.0.0.0:{}", self.port);
        let addr_parsed: std::net::SocketAddr = match addr.parse() {
            Ok(a) => a,
            Err(e) => {
                eprintln!("❌ Failed to parse NetFlow bind address {}: {}", addr, e);
                return;
            },
        };

        // [2026-05-25] Antigravity
        // CHANGE  : Configured NetFlow UDP socket with a large receive buffer (16MB).
        // REASON  : Prevents kernel-level packet drops during high-volume NetFlow traffic bursts.
        // IMPACT  : Socket receive buffer size increased to 16MB.
        // REF     : none
        let std_socket = match std::net::UdpSocket::bind(addr_parsed) {
            Ok(s) => {
                #[cfg(unix)]
                {
                    use std::os::unix::io::AsRawFd;
                    let fd = s.as_raw_fd();
                    let size = 16 * 1024 * 1024 as std::os::raw::c_int;
                    unsafe extern "C" {
                        fn setsockopt(
                            sockfd: std::os::raw::c_int,
                            level: std::os::raw::c_int,
                            optname: std::os::raw::c_int,
                            optval: *const std::os::raw::c_void,
                            optlen: std::os::raw::c_uint,
                        ) -> std::os::raw::c_int;
                    }
                    unsafe {
                        let res = setsockopt(
                            fd,
                            1, // SOL_SOCKET
                            8, // SO_RCVBUF
                            &size as *const std::os::raw::c_int as *const std::os::raw::c_void,
                            std::mem::size_of::<std::os::raw::c_int>() as std::os::raw::c_uint,
                        );
                        if res < 0 {
                            tracing::warn!("Failed to set SO_RCVBUF socket option");
                        }
                    }
                }
                s
            },
            Err(e) => {
                eprintln!("❌ Failed to bind NetFlow UDP socket on {}: {}", addr, e);
                return;
            },
        };

        let socket = match UdpSocket::from_std(std_socket) {
            Ok(s) => s,
            Err(e) => {
                eprintln!("❌ Failed to convert standard UDP socket to Tokio: {}", e);
                return;
            },
        };

        tracing::info!(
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

        // let pool = self.pool.clone(); // Available if raw insertion is re-enabled

        let (flow_tx, flow_rx) = mpsc::channel::<Vec<ParsedFlow>>(CHANNEL_BUFFER);
        let aggregator_tx = self.aggregator_tx.clone();

        // Spawn aggregator
        let short_window_secs = self.short_window_secs;
        let long_window_secs = short_window_secs.saturating_mul(5).min(900);
        let cache_clone = self.cache_client.clone();
        tokio::spawn(async move {
            let mut aggregator = FlowAggregator::with_windows(
                aggregator_tx,
                short_window_secs,
                long_window_secs,
                cache_clone,
            );
            aggregator.run(flow_rx).await;
        });

        // Clone publisher references once so the worker task below can
        // move its own clone of each Option<...> into the spawned task.
        let queue_client = self.queue_client.clone();
        let nats_client = self.nats_client.clone();

        // [2026-06-06] Codex
        // CHANGE  : Spawn a single bounded anomaly publisher worker.
        // REASON  : The previous implementation spawned one tokio::task
        //           per detected anomaly, which is unbounded under
        //           anomaly bursts and bypasses the rest of the
        //           backpressure-aware channel plumbing.
        // IMPACT  : At most ANOMALY_CHANNEL_BUFFER batches can be queued;
        //           the rest are dropped and counted via the metrics
        //           counter (no silent loss, no per-anomaly task churn).
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
        let (anomaly_tx, anomaly_rx) =
            mpsc::channel::<Vec<DetectedAnomaly>>(ANOMALY_CHANNEL_BUFFER);
        {
            let qc = queue_client.clone();
            let nc = nats_client.clone();
            tokio::spawn(async move {
                Self::run_anomaly_publisher(anomaly_rx, qc, nc).await;
            });
        }

        // [OPTIMIZATION 2026]
        // Menonaktifkan raw NetFlow batch insert (high-cardinality) ke dalam `traffic_netflow_logs`.
        // Persistensi kini didelegasikan penuh ke `FlowAggregator` untuk menjaga kinerja CPU & storage TimescaleDB.

        let anomaly_detector = self.anomaly_detector.clone();

        let mut buf = [0u8; 4096];
        loop {
            match socket.recv_from(&mut buf).await {
                Ok((size, source)) => {
                    let data = &buf[..size];

                    // Update global metrics
                    crate::metrics::inc_packets();
                    crate::metrics::inc_bytes(size as u32);

                    debug!("[netflow] Received {} bytes from {}", size, source);
                    let logs = Self::parse_netflow_with_parser(&parser, data, source);
                    debug!("[netflow] Parsed {} flows from {}", logs.len(), source.ip());

                    // [2026-05-18] engineer@sistem.id
                    // CHANGE  : NAS ID resolution via local NasIpCache (DashMap), not Redis GET.
                    // REASON  : Per-flow Redis GET = O(flows). 10 NAS = 195.000 GET/min → saturation.
                    //           Local DashMap = O(1) nanoseconds per flow, refreshed every 60s.
                    // IMPACT  : NAS lookup CPU cost: ~microseconds → ~nanoseconds per flow.
                    // REF     : src/nas_cache.rs
                    let nas_id: Option<i32> = if let Some(ref nc) = self.nas_ip_cache {
                        // Primary path: local DashMap — zero network, zero allocation
                        nc.lookup_addr(&source.ip())
                    } else if let Some(ref redis) = self.cache_client {
                        // Degraded fallback (no local cache): Redis GET per-flow
                        let lookup_keys = [
                            format!("cniap:nas:lookup:ip:{}", source.ip()),
                            format!("nas:lookup:ip:{}", source.ip()),
                        ];
                        let mut resolved = None;
                        for key in lookup_keys {
                            match redis.get::<i32>(&key).await {
                                Ok(Some(nas_id)) => {
                                    resolved = Some(nas_id);
                                    break;
                                },
                                Ok(None) => {},
                                Err(e) => tracing::warn!(
                                    "[netflow] Redis fallback error for {}: {:?}",
                                    source.ip(),
                                    e
                                ),
                            }
                        }
                        resolved
                    } else {
                        None
                    };

                    if nas_id.is_none() {
                        crate::metrics::inc_unknown_flow_exporters();
                    }

                    let mut parsed_flows = Vec::with_capacity(logs.len());

                    for log in logs {
                        // [NEW] Run anomaly detection on each flow
                        let parsed = Self::netflow_log_to_parsed_flow(&log, source, nas_id);
                        let anomalies = anomaly_detector.check_flow(&parsed);

                        // [2026-06-06] Codex
                        // CHANGE  : Hand anomalies to the bounded publisher
                        //           channel instead of tokio::spawn per batch.
                        // REASON  : Per-anomaly task spawn is unbounded and
                        //           silently throttled by the runtime; the
                        //           bounded channel surfaces overflow through
                        //           cniap_anomaly_queue_drops_total.
                        // IMPACT  : No per-anomaly task spawn on the hot
                        //           path; failed sends are logged and
                        //           counted, not lost without signal.
                        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
                        if !anomalies.is_empty() {
                            if anomaly_tx.try_send(anomalies).is_err() {
                                crate::metrics::inc_anomaly_queue_drops();
                                debug!(
                                    "[netflow] anomaly publisher queue full ({}); dropping batch",
                                    ANOMALY_CHANNEL_BUFFER
                                );
                            }
                        }

                        parsed_flows.push(parsed);
                    }

                    // Send to aggregator
                    if !parsed_flows.is_empty() && flow_tx.try_send(parsed_flows).is_err() {
                        crate::metrics::inc_flow_channel_drops();
                    }
                },
                Err(e) => {
                    eprintln!("NetFlow UDP recv error: {}", e);
                },
            }
        }
    }

    /// Convert NetFlowLog to ParsedFlow for anomaly detection
    fn netflow_log_to_parsed_flow(
        log: &NetFlowLog,
        source: SocketAddr,
        nas_id: Option<i32>,
    ) -> ParsedFlow {
        ParsedFlow {
            src_ip: match log.src_ip {
                std::net::IpAddr::V4(ip) => ip,
                std::net::IpAddr::V6(_) => Ipv4Addr::UNSPECIFIED,
            },
            dst_ip: match log.dst_ip {
                std::net::IpAddr::V4(ip) => ip,
                std::net::IpAddr::V6(_) => Ipv4Addr::UNSPECIFIED,
            },
            src_port: log.src_port as u16,
            dst_port: log.dst_port as u16,
            protocol: log.protocol as u8,
            packets: log.packet_count as u32,
            bytes: log.byte_count as u64,
            tcp_flags: log.tcp_flags as u8,
            timestamp: log.timestamp.timestamp() as u32,
            exporter: match source.ip() {
                std::net::IpAddr::V4(ip) => ip,
                std::net::IpAddr::V6(_) => Ipv4Addr::UNSPECIFIED,
            },
            nas_id,
        }
    }

    /// Bounded anomaly publisher worker.
    ///
    /// Drains a single mpsc receiver and forwards each batch through
    /// `publish_anomalies`. The receiver is owned by the worker, so the
    /// call to publish_anomalies happens serially on one task.
    // [2026-06-06] Codex
    // CHANGE  : Add a dedicated publisher loop fed by a bounded mpsc
    //           channel so hot-path code never spawns a task per batch.
    // IMPACT  : Bounded backpressure, single fan-out point, no per-anomaly
    //           tokio::spawn churn. Behaviour under drop is the same as
    //           before (anomalies are not retried) but it is now
    //           observable via the new metrics counter.
    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
    async fn run_anomaly_publisher(
        mut anomaly_rx: mpsc::Receiver<Vec<DetectedAnomaly>>,
        queue_client: Option<Arc<QueueClient>>,
        nats_client: Option<NatsClient>,
    ) {
        while let Some(anomalies) = anomaly_rx.recv().await {
            Self::publish_anomalies(queue_client.clone(), nats_client.clone(), anomalies).await;
        }
    }

    /// Publish detected anomalies to RabbitMQ and NATS Jetstream
    async fn publish_anomalies(
        queue_client: Option<Arc<QueueClient>>,
        nats_client: Option<NatsClient>,
        anomalies: Vec<DetectedAnomaly>,
    ) {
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
                "fingerprint": anomaly.fingerprint,
                "description": anomaly.description,
                "timestamp": Utc::now().to_rfc3339(),
            });

            // [PATH 1] RabbitMQ (Legacy/Control Plane)
            if let Some(qc) = &queue_client {
                if let Err(e) = qc
                    .publish("rust.anomaly.detected", "AnomalyDetected", &payload)
                    .await
                {
                    eprintln!("[queue] Failed to publish anomaly to RabbitMQ: {}", e);
                }
            }

            // [PATH 2] NATS Jetstream (High-Performance/Telemetry Plane)
            if let Some(nc) = &nats_client {
                let subject = format!(
                    "telemetry.anomaly.detected.{}",
                    anomaly.src_ip.replace('.', "_")
                );
                if let Err(e) = nc.publish(&subject, &payload).await {
                    eprintln!("[nats] Failed to publish anomaly to NATS: {}", e);
                }
            }
        }
    }

    fn parse_netflow_with_parser(
        parser: &Arc<parking_lot::Mutex<NetflowParser>>,
        data: &[u8],
        _source: SocketAddr,
    ) -> Vec<NetFlowLog> {
        let mut parser_guard = parser.lock();
        let parse_result = parser_guard.parse_bytes(data);
        drop(parser_guard);

        let mut logs = Vec::new();
        let timestamp = Utc::now();

        for packet in parse_result.packets {
            match packet {
                NetflowPacket::V5(v5) => {
                    for flow in &v5.flowsets {
                        logs.push(NetFlowLog {
                            timestamp,
                            src_ip: std::net::IpAddr::V4(flow.src_addr),
                            dst_ip: std::net::IpAddr::V4(flow.dst_addr),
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
                            src_ip: std::net::IpAddr::V4(flow.src_addr),
                            dst_ip: std::net::IpAddr::V4(flow.dst_addr),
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
                _ => {},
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
            src_ip: std::net::IpAddr::V4(Ipv4Addr::UNSPECIFIED),
            dst_ip: std::net::IpAddr::V4(Ipv4Addr::UNSPECIFIED),
            src_port: 0,
            dst_port: 0,
            protocol: 0,
            tcp_flags: 0,
            packet_count: 0,
            byte_count: 0,
            flow_version: 9,
        };

        for pair in record {
            match pair.0 {
                V9Field::Ipv4SrcAddr => log.src_ip = Self::val_to_ip(&pair.1),
                V9Field::Ipv4DstAddr => log.dst_ip = Self::val_to_ip(&pair.1),
                V9Field::L4SrcPort => log.src_port = Self::val_to_u64(&pair.1) as i32,
                V9Field::L4DstPort => log.dst_port = Self::val_to_u64(&pair.1) as i32,
                V9Field::Protocol => log.protocol = Self::val_to_u64(&pair.1) as i32,
                V9Field::TcpFlags => log.tcp_flags = Self::val_to_u64(&pair.1) as i32,
                V9Field::InPkts => log.packet_count = Self::val_to_u64(&pair.1) as i64,
                V9Field::InBytes => log.byte_count = Self::val_to_u64(&pair.1) as i64,
                _ => {},
            }
        }

        if log.src_ip.is_unspecified() && log.dst_ip.is_unspecified() {
            return None; // Skip invalid/empty flows
        }
        Some(log)
    }

    fn extract_ipfix_flow(
        record: &netflow_parser::variable_versions::ipfix::IPFixFlowRecord,
        timestamp: chrono::DateTime<Utc>,
    ) -> Option<NetFlowLog> {
        let mut log = NetFlowLog {
            timestamp,
            src_ip: std::net::IpAddr::V4(Ipv4Addr::UNSPECIFIED),
            dst_ip: std::net::IpAddr::V4(Ipv4Addr::UNSPECIFIED),
            src_port: 0,
            dst_port: 0,
            protocol: 0,
            tcp_flags: 0,
            packet_count: 0,
            byte_count: 0,
            flow_version: 10,
        };

        for pair in record {
            if let IPFixField::IANA(iana) = pair.0 {
                match iana {
                    IANAIPFixField::SourceIpv4address => log.src_ip = Self::val_to_ip(&pair.1),
                    IANAIPFixField::DestinationIpv4address => log.dst_ip = Self::val_to_ip(&pair.1),
                    IANAIPFixField::SourceTransportPort => {
                        log.src_port = Self::val_to_u64(&pair.1) as i32
                    },
                    IANAIPFixField::DestinationTransportPort => {
                        log.dst_port = Self::val_to_u64(&pair.1) as i32
                    },
                    IANAIPFixField::ProtocolIdentifier => {
                        log.protocol = Self::val_to_u64(&pair.1) as i32
                    },
                    IANAIPFixField::TcpControlBits => {
                        log.tcp_flags = Self::val_to_u64(&pair.1) as i32
                    },
                    IANAIPFixField::PacketDeltaCount => {
                        log.packet_count = Self::val_to_u64(&pair.1) as i64
                    },
                    IANAIPFixField::OctetDeltaCount => {
                        log.byte_count = Self::val_to_u64(&pair.1) as i64
                    },
                    _ => {},
                }
            }
        }

        if log.src_ip.is_unspecified() && log.dst_ip.is_unspecified() {
            return None;
        }
        Some(log)
    }

    fn val_to_ip(val: &FieldValue) -> std::net::IpAddr {
        match val {
            FieldValue::Ip4Addr(ip) => std::net::IpAddr::V4(*ip),
            FieldValue::Ip6Addr(ip) => std::net::IpAddr::V6(*ip),
            _ => std::net::IpAddr::V4(Ipv4Addr::UNSPECIFIED),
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

    #[allow(dead_code)] // Disimpan sebagai cadangan bila logging granular diperlukan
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
                    .push_bind(log.src_ip)
                    .push_bind(log.dst_ip)
                    .push_bind(log.src_port)
                    .push_bind(log.dst_port)
                    .push_bind(log.protocol)
                    .push_bind(log.tcp_flags)
                    .push_bind(log.packet_count)
                    .push_bind(log.byte_count)
                    .push_bind(log.flow_version);
            },
        );

        // [2026-06-05] Codex
        // CHANGE  : Mark raw NetFlow batch inserts as non-persistent SQLx statements.
        // REASON  : PgBouncer transaction pooling cannot safely retain SQLx prepared statement state between server connections.
        // IMPACT  : Raw NetFlow writes avoid prepared-statement reuse; query shape and schema remain unchanged.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-05
        let query = query_builder.build().persistent(false);
        query.execute(pool).await?;

        debug!("[netflow] Flushed {} records to database", batch.len());
        Ok(())
    }
}
