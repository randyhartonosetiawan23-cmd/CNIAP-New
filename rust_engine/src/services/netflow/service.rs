/// Production NetFlow Service using netflow_parser v0.7.3
///
/// Features:
/// - Multi-version support (v5, v7, v9, IPFIX)
/// - LRU template cache (2000 entries, 2h TTL)  
/// - Batch database writes (1000 records)
/// - Full field extraction for V9 and IPFIX
use crate::services::netflow::models::NetFlowLog;
use chrono::Utc;
use netflow_parser::variable_versions::data_number::{DataNumber, FieldValue};
use netflow_parser::variable_versions::ipfix_lookup::{IANAIPFixField, IPFixField};
use netflow_parser::variable_versions::ttl::TtlConfig;
use netflow_parser::variable_versions::v9_lookup::V9Field;
use netflow_parser::{NetflowPacket, NetflowParser};
use sqlx::{PgPool, QueryBuilder};
use std::net::SocketAddr;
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
}

impl NetflowService {
    pub fn new(pool: PgPool, port: u16) -> Self {
        Self { pool, port }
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

        let mut buf = [0u8; 4096];
        loop {
            match socket.recv_from(&mut buf).await {
                Ok((size, source)) => {
                    let data = &buf[..size];
                    let logs = Self::parse_netflow_with_parser(&parser, data, source);

                    for log in logs {
                        let _ = tx.try_send(log);
                    }
                },
                Err(e) => {
                    eprintln!("NetFlow UDP recv error: {}", e);
                },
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

        query_builder.push_values(batch, |mut b, log| {
            b.push_bind(log.timestamp)
                .push_bind(&log.src_ip)
                .push_bind(&log.dst_ip)
                .push_bind(log.src_port)
                .push_bind(log.dst_port)
                .push_bind(log.protocol)
                .push_bind(log.tcp_flags)
                .push_bind(log.packet_count)
                .push_bind(log.byte_count)
                .push_bind(log.flow_version);
        });

        let query = query_builder.build();
        query.execute(pool).await?;

        println!("✅ Flushed {} NetFlow records to database", batch.len());
        Ok(())
    }
}
