//! # CNIAP Rust Engine - High-Performance Data Plane
//! --------------------------------------------------------------------------
//! ARCHITECTURE ROLE: "THE SENSES" & "SUB-SYMBOLIC BRAIN"
//!
//! This engine acts as the high-performance data plane and primary signal processor.
//! It ingests massive streams of raw network telemetry (NetFlow, sFlow, IPFIX),
//! normalizes them, and performs statistical anomaly detection (Layer 2 Intelligence).
//!
//! DATA FLOW:
//! 1. INGEST: Receives UDP packets -> `NetFlowCollector`
//! 2. DETECT: `FlowAnomalyDetector` (Shared State) checks for statistical deviations.
//! 3. EXPOSE: Anomalies are stored in memory and exposed via HTTP API (`/api/v1/anomalies/recent`).
//! 4. CONSUME: The Python Backend ("The Symbolic Brain") polls this API to enrich signals with context.
//!
//!
//! ## Architecture Role: Stream Processor & High-Throughput Data Plane
//!
//! ```text
//! ┌─────────────────────────────────────────────────────────────────────────┐
//! │                         CNIAP DATA FLOW                                  │
//! ├─────────────────────────────────────────────────────────────────────────┤
//! │  [Network Devices] --NetFlow/sFlow/IPFIX--> [Rust Engine]               │
//! │                                                   |                      │
//! │                                    +---------------+--------------+       |
//! |                                    v                             v       |
//! |                              [TimescaleDB]              [Redis Cache]    |
//! |                              (Flow Storage)           (Session State)    |
//! |                                    |                             |       |
//! |  [FastAPI] <---- Query/API --------+-----------------------------+       |
//! +-------------------------------------------------------------------------+
//! ```
//!
//! ## Responsibilities:
//! - **NetFlow/IPFIX Collector**: Receive and parse network flow data (UDP 2055/4739)
//! - **sFlow Collector**: Sample-based flow collection (UDP 6343)
//! - **Session Correlator**: Map RADIUS sessions to flow data
//! - **High-Performance Cache**: Sub-millisecond MAC/IP lookups
//! - **Policy Evaluation**: Low-latency policy rule evaluation
//! - **RADIUS Accounting (Historical)**: Persistence of usage trends to TimescaleDB
//!
//! ## Non-Responsibilities (delegated to other components):
//! - Policy CRUD (FastAPI)
//! - Authentication decisions (FreeRADIUS)
//! - Configuration deployment (Go Engine)
//! - Background job orchestration (TaskIQ)
//! - Real-time Session State Management (delegated to Go Engine / Redis)
//!
//! ## Integration:
//! - **Input**: UDP flows from routers/switches
//! - **Output**: TimescaleDB (flows), Redis (cache), RabbitMQ (events)
//! - **Query**: REST API for FastAPI to query real-time data

use actix_web::{App, HttpResponse, HttpServer, web};
use sqlx::postgres::PgConnectOptions;
use tokio::sync::mpsc;
use tracing::{error, info};

#[global_allocator]
static GLOBAL: mimalloc::MiMalloc = mimalloc::MiMalloc;

mod accounting;
mod aggregator;
mod analytics;
mod anomaly;
mod api;
mod cache;
mod config;
mod db;
mod grpc;
mod ipfix;
mod metrics;
mod models;
mod nas_cache;
mod prediction;
mod queue;
mod security;
mod services;
mod sflow;
mod snmp;
mod utils;
mod websocket;

use crate::api::AppState;
use crate::models::ParsedFlow;
use crate::websocket::{WebSocketHub, ws_handler, ws_stats};
use aggregator::AggregationResult;
use db::{FlowReader, FlowWriter};
use security::PolicyMatcher;
use services::policy_consumer::spawn_policy_consumer;
use std::str::FromStr;
use std::sync::Arc;
use tokio::sync::RwLock;

fn rust_db_connect_options(
    database_url: &str,
    pool_label: &str,
) -> Result<PgConnectOptions, sqlx::Error> {
    let application_name = format!("cniap-rust:{pool_label}");
    let options = PgConnectOptions::from_str(database_url)?
        .application_name(&application_name)
        .statement_cache_capacity(0);
    Ok(options)
}

// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Calculate flow telemetry rates from raw record totals with a
//               non-truncating numeric denominator.
// REASON      : Aggregation stores one entry per flow key, while a window can
//               contain many records for the same key; integer division also
//               erased valid sub-unit rates.
// RISK        : The flow-stat wire contract changes numeric values from whole
//               numbers to precise JSON numbers for non-divisible windows.
// MITIGATION  : Widen the existing FastAPI numeric fields to float; integers
//               remain valid input and existing dashboard consumers use Number.
// TESTING     : Rust rate regression, full cargo test, fmt, and clippy.
// APPROVAL    : Pending repository review.
// REF         : CNIAP-FLOW-STATS-RATE-2026-08-29
// ============================================================
fn calculate_flow_rates(total_flow_count: u64, total_bytes: u64, window_secs: u64) -> (f64, f64) {
    let denominator = window_secs.max(1) as f64;
    (
        total_flow_count as f64 / denominator,
        total_bytes as f64 / denominator,
    )
}

// [2026-06-05] Codex
// CHANGE  : Run the Rust data plane on Tokio's multi-thread runtime instead of the Actix single-system entrypoint.
// REASON  : DEV audit showed concurrent DB and Redis futures timing out while Postgres/Redis were healthy, indicating runtime head-of-line blocking under mixed collectors.
// IMPACT  : Rust async collectors, DB writers, Redis cache, and Actix HTTP server share a multi-thread scheduler; no API/schema/contract change.
// REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-05
#[tokio::main(flavor = "multi_thread")]
async fn main() -> std::io::Result<()> {
    dotenvy::dotenv().ok();
    let _ = rustls::crypto::ring::default_provider().install_default();
    let config = config::Config::init();

    let log_filter = format!(
        "{},async_snmp::client=off,async_snmp::v3=error",
        config.log_level
    );
    unsafe {
        std::env::set_var("RUST_LOG", &log_filter);
    }
    env_logger::init();

    let is_development = std::env::var("ENVIRONMENT")
        .map(|v| v.eq_ignore_ascii_case("development") || v.eq_ignore_ascii_case("dev"))
        .unwrap_or(false);

    info!("+============================================================+");
    info!("|  CNIAP Rust Engine v0.9.0                                |");
    info!("|  Role: Data Plane Stream Processor                        |");
    info!("+============================================================+");

    // ==================================================================
    // QUEUE CLIENT (RabbitMQ)
    // ==================================================================
    // [2026-08-22] ADR-0004 Fase 2: reserved clone so the accounting event
    // publisher never depends on later ownership moves of `config`.
    let rabbitmq_url = config.rabbitmq_url.clone();
    let queue_client = queue::QueueClient::new(rabbitmq_url.clone());
    if let Err(e) = queue_client.connect().await {
        log::error!("Failed to connect to RabbitMQ: {}", e);
        log::warn!("Continuing without queue integration...");
    } else {
        let queue_clone = queue_client.clone();
        tokio::spawn(async move {
            if let Err(e) =
                queue_clone
                    .consume(
                        "rust.flow.control",
                        |body: Vec<u8>| match security::validate_envelope::<
                            security::FlowControlMessage,
                        >(&body)
                        {
                            Ok((msg_id, control_msg)) => {
                                info!(
                                    "[queue] Processing control message {}: {:?}",
                                    msg_id, control_msg
                                );
                                match control_msg.command {
                                    security::FlowCommand::Start => {
                                        info!(
                                            "[control] Starting collectors ({})",
                                            control_msg.collector
                                        );
                                        metrics::set_collector_running(true);
                                    },
                                    security::FlowCommand::Stop => {
                                        info!(
                                            "[control] Stopping collectors ({})",
                                            control_msg.collector
                                        );
                                        metrics::set_collector_running(false);
                                    },
                                    security::FlowCommand::Status => {
                                        let running = metrics::is_collector_running();
                                        info!("[control] Collector status: running={}", running);
                                    },
                                }
                                Ok(())
                            },
                            Err(e) => {
                                log::warn!("[security] Rejected invalid message: {:?}", e);
                                Ok(())
                            },
                        },
                    )
                    .await
            {
                log::error!("Failed to start consumer: {}", e);
            }
        });
        info!("Queue client initialized");
    }

    // ==================================================================
    // NATS CLIENT (Jetstream)
    // ==================================================================
    let mut nats_client =
        queue::NatsClient::new(config.nats_url.clone(), config.nats_token.clone());
    if let Err(e) = nats_client.connect().await {
        log::error!("Failed to connect to NATS: {}", e);
        log::warn!("Continuing without NATS integration (Telemetry might be degraded)");
    } else {
        info!("NATS Jetstream client initialized");
    }

    // ==================================================================
    // POLICY ENGINE
    // ==================================================================
    let policy_matcher = Arc::new(RwLock::new(PolicyMatcher::new(config.fail_closed)));
    let config_arc = Arc::new(config.clone());
    let _policy_consumer_handle =
        spawn_policy_consumer(Arc::clone(&policy_matcher), Arc::clone(&config_arc));
    info!("Policy Engine initialized (listening for updates on rust.policy.update)");

    // ==================================================================
    // CACHE CLIENT (Redis)
    // ==================================================================
    let redis_url_with_db = {
        let url = &config.redis_url;
        let has_db_path = url
            .rfind('/')
            .map(|pos| {
                pos > url.find("://").map_or(0, |p| p + 2)
                    && url[pos + 1..]
                        .chars()
                        .next()
                        .is_some_and(|c| c.is_ascii_digit())
            })
            .unwrap_or(false);
        if has_db_path {
            url.clone()
        } else {
            format!("{}/{}", url.trim_end_matches('/'), config.redis_db)
        }
    };

    let cache_client = match cache::CacheClient::new(&redis_url_with_db).await {
        Ok(client) => {
            let shared = Arc::new(client);
            info!("Cache client initialized (Redis DB: {})", config.redis_db);
            Some(shared)
        },
        Err(e) => {
            log::error!("Failed to connect to Redis: {}", e);
            log::warn!("Continuing without cache integration...");
            None
        },
    };

    if config.enable_tls {
        info!("TLS is enabled for secure connections");
    } else if is_development {
        info!("TLS is disabled in development mode");
    } else {
        log::warn!("TLS is disabled - not recommended for production");
    }

    // ==================================================================
    // AGGREGATION CHANNEL
    // ==================================================================
    let (agg_tx, mut agg_rx) = mpsc::channel::<AggregationResult>(100);

    // ==================================================================
    // DB POOLS (6 dedicated pools per service)
    // ==================================================================
    let pool_size = config.max_concurrent_connections.clamp(5, 32);

    let netflow_db_pool = {
        let mut retry_count = 0u32;
        let max_retries = 5u32;
        loop {
            match sqlx::postgres::PgPoolOptions::new()
                .max_connections(pool_size)
                .min_connections(1)
                .connect_with(
                    rust_db_connect_options(&config.database_url, "flow")
                        .expect("invalid Rust flow database_url"),
                )
                .await
            {
                Ok(pool) => {
                    info!("NetFlow DB pool initialized after {} retries", retry_count);
                    break Some(pool);
                },
                Err(e) => {
                    retry_count += 1;
                    if retry_count >= max_retries {
                        log::warn!(
                            "NetFlow DB connection failed after {} retries: {}",
                            max_retries,
                            e
                        );
                        break None;
                    }
                    let delay_secs = retry_count * 5;
                    log::warn!(
                        "NetFlow DB connection attempt {} failed: {}. Retrying in {}s...",
                        retry_count,
                        e,
                        delay_secs
                    );
                    let delay = std::time::Duration::from_secs(delay_secs as u64);
                    std::thread::sleep(delay);
                },
            }
        }
    };

    let syslog_db_pool = match sqlx::postgres::PgPoolOptions::new()
        .max_connections(4)
        .connect_with(
            rust_db_connect_options(&config.database_url, "syslog-dns")
                .expect("invalid Rust syslog_dns database_url"),
        )
        .await
    {
        Ok(pool) => Some(pool),
        Err(e) => {
            log::warn!("Syslog DNS DB connection failed: {}", e);
            None
        },
    };

    let snmp_db_pool = match sqlx::postgres::PgPoolOptions::new()
        .max_connections(4)
        .min_connections(2)
        .connect_with(
            rust_db_connect_options(&config.database_url, "snmp-read")
                .expect("invalid Rust snmp_read database_url"),
        )
        .await
    {
        Ok(pool) => Some(pool),
        Err(e) => {
            log::warn!("SNMP read DB connection failed: {}", e);
            None
        },
    };

    let writer_db_pool = match sqlx::postgres::PgPoolOptions::new()
        .max_connections(6)
        .min_connections(2)
        .connect_with(
            rust_db_connect_options(&config.database_url, "writer")
                .expect("invalid Rust writer database_url"),
        )
        .await
    {
        Ok(pool) => Some(pool),
        Err(e) => {
            log::warn!("Consolidated writer DB connection failed: {}", e);
            None
        },
    };

    // ==================================================================
    // SYSLOG SERVICE
    // ==================================================================
    let syslog_port = config.syslog_port;
    match syslog_db_pool.clone() {
        Some(pool) => {
            let dhcp_pool = writer_db_pool.clone();
            tokio::spawn(async move {
                let svc = services::syslog::service::SyslogService::from_pools(
                    pool,
                    dhcp_pool,
                    syslog_port,
                );
                if let Err(e) = svc.start().await {
                    log::error!("Syslog service error: {}", e);
                }
            });
            info!("Syslog DNS Receiver started on UDP {}", syslog_port);
        },
        None => {
            log::warn!("Syslog DNS service unavailable (DB issue): DNS pool not initialized");
        },
    }

    // ==================================================================
    // SNMP SUBSYSTEM (Trap + Poller + Interface)
    // ==================================================================
    let snmp_engine_state = crate::snmp::SnmpEngineState::new();

    // SNMP Trap Receiver
    let snmp_trap_engine = crate::snmp::SnmpTrapReceiverEngine::new(
        config.snmp_trap_port,
        snmp_engine_state.clone(),
        cache_client.clone(),
        Some(nats_client.clone()),
    );
    tokio::spawn(async move {
        snmp_trap_engine.start().await;
    });

    let credential_manager = if config.snmp_poller_enabled || config.snmp_interface_poller_enabled {
        Some(Arc::new(
            crate::security::credential_manager::CredentialManager::new(),
        ))
    } else {
        None
    };

    // SNMP Poller
    if config.snmp_poller_enabled {
        let poller = crate::snmp::SnmpPollerEngine::new(crate::snmp::SnmpPollerEngineConfig {
            state: snmp_engine_state.clone(),
            interval_seconds: config.snmp_poller_interval_secs,
            cache_client: cache_client.clone(),
            nats_client: Some(nats_client.clone()),
            db_pool: snmp_db_pool.clone(),
            credential_manager: credential_manager
                .as_ref()
                .expect("credential manager initialized when SNMP poller is enabled")
                .clone(),
            max_concurrent_targets: config.snmp_max_concurrent_targets,
            request_timeout_ms: config.snmp_request_timeout_ms,
            request_retries: config.snmp_request_retries,
        });
        tokio::spawn(async move {
            poller.start().await;
        });
    } else {
        log::warn!("[snmp_poller] Rust SNMP poller disabled by SNMP_POLLER_ENABLED=false");
    }

    // SNMP Interface Poller
    if config.snmp_interface_poller_enabled {
        let interface_poller = crate::snmp::SnmpInterfacePollerEngine::new(
            config.snmp_interface_poller_interval_secs,
            cache_client.clone(),
            snmp_db_pool.clone(),
            credential_manager
                .as_ref()
                .expect("credential manager initialized when SNMP interface poller is enabled")
                .clone(),
            config.snmp_max_concurrent_targets,
            config.snmp_request_timeout_ms,
            config.snmp_request_retries,
        );
        tokio::spawn(async move {
            interface_poller.start().await;
        });
    } else {
        log::warn!("[snmp_interface_poller] Rust interface poller disabled");
    }

    // ==================================================================
    // WEBSOCKET HUB
    // ==================================================================
    let websocket_hub = Arc::new(WebSocketHub::new());
    info!("WebSocket hub initialized for real-time push notifications");

    // ==================================================================
    // ICMP PINGER
    // ==================================================================
    services::pinger::spawn_icmp_pinger(
        writer_db_pool.clone(),
        cache_client.clone(),
        Some(nats_client.clone()),
        config.ping_interval_secs,
        config.ping_max_concurrent_targets,
    );

    // ==================================================================
    // NAS IP CACHE
    // ==================================================================
    let nas_ip_cache = if let Some(ref rc) = cache_client {
        let c = nas_cache::NasIpCache::new(Arc::clone(rc)).into_arc();
        c.start_refresh_task();
        info!("[nas_cache] Local NAS IP cache initialized with 60s refresh");
        Some(c)
    } else {
        log::warn!("[nas_cache] Redis unavailable -- NAS lookup disabled");
        None
    };

    // ==================================================================
    // DEFERRED COLLECTORS (IPFIX + sFlow)
    // ==================================================================
    // [2026-07-07] CNIAP-RUST-IPFIX-FLOW-FIX-2026-07-07
    // CHANGE  : Start IPFIX collector with internal FlowAggregator.
    // REASON  : IPFIX needs its own FlowAggregator channel that sends
    //           ParsedFlow vecs internally, then outputs AggregationResult
    //           to the global DB writer via agg_tx.
    // IMPACT  : IPFIX flows (UDP 4739) now persist to TimescaleDB.
    // REF     : CNIAP-RUST-IPFIX-FLOW-FIX-2026-07-07
    {
        let ipfix_port = config.ipfix_port;
        let ipfix_agg_tx = agg_tx.clone();
        let ipfix_cache = cache_client.clone();
        let ipfix_nas_cache = nas_ip_cache.clone();
        // [DATE: 2026-08-30] [randyhartonosetiawan23@mhs.politala.ac.id]
        // CHANGE  : Inject the shared NAS IP cache into the IPFIX collector.
        // REASON  : IPFIX data must retain exporter identity before aggregation
        //           so selected-NAS flow trends do not fall back to device_id=0.
        // IMPACT  : Rust IPFIX collector attribution and downstream TimescaleDB
        //           flow aggregation; no public API or schema change.
        // REF     : CNIAP-IPFIX-FLOW-FIX-2026-08-30
        tokio::spawn(async move {
            // Create internal flow channel (ParsedFlow -> FlowAggregator -> AggregationResult -> DB writer)
            let (ipfix_flow_tx, ipfix_flow_rx) = mpsc::channel::<Vec<ParsedFlow>>(1000);
            let aggregator_tx = ipfix_agg_tx;
            let short_window_secs = config.aggregation_window_secs;
            let long_window_secs = short_window_secs.saturating_mul(5).min(900);
            let cache_clone = ipfix_cache.clone();
            tokio::spawn(async move {
                // [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
                // CHANGE  : Tag IPFIX top-talker snapshots with their collector.
                // REASON  : FastAPI merges collector snapshots into one read model;
                //           an untagged report would reintroduce last-writer-wins.
                // IMPACT  : IPFIX aggregation metadata and FastAPI cache merging.
                // REF     : CNIAP-FLOW-TOPTALKER-INTEGRATION-2026-08-29
                let mut aggregator = crate::aggregator::FlowAggregator::with_source_windows(
                    aggregator_tx,
                    short_window_secs,
                    long_window_secs,
                    cache_clone,
                    "ipfix",
                );
                aggregator.run(ipfix_flow_rx).await;
            });
            let collector = crate::ipfix::IpfixCollector::with_nas_cache(
                ipfix_port,
                ipfix_flow_tx,
                ipfix_nas_cache,
            );
            if let Err(e) = collector.start().await {
                log::error!("IPFIX collector error: {}", e);
            }
        });
        info!("IPFIX collector started on UDP {}", config.ipfix_port);
    }

    // [2026-07-07] CNIAP-RUST-SFLOW-NAS-FIX-2026-07-07
    // CHANGE  : Pass NasIpCache to sFlow collector for agent IP -> nas_id resolution.
    // REASON  : sFlow flows previously had nas_id=None, resulting in device_id=0
    //           in TimescaleDB and no Redis realtime attribution.
    // IMPACT  : sFlow flows now correctly attributed to NAS devices.
    // REF     : CNIAP-RUST-SFLOW-NAS-FIX-2026-07-07
    {
        let sflow_port = config.sflow_port;
        let sflow_agg_tx = agg_tx.clone();
        let sflow_nas_cache = nas_ip_cache.clone();
        let sflow_short_window_secs = config.aggregation_window_secs;
        let sflow_long_window_secs = sflow_short_window_secs.saturating_mul(5).min(900);
        tokio::spawn(async move {
            // [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
            // CHANGE  : Pass the configured flow windows into sFlow.
            // REASON  : All flow collectors must publish comparable rates and
            //           top-talker windows instead of mixing fixed and configured cadences.
            // IMPACT  : sFlow runtime aggregation configuration only.
            // REF     : CNIAP-FLOW-TOPTALKER-INTEGRATION-2026-08-29
            let collector = crate::sflow::SflowCollector::with_windows(
                sflow_port,
                sflow_agg_tx,
                sflow_nas_cache,
                sflow_short_window_secs,
                sflow_long_window_secs,
            );
            if let Err(e) = collector.start().await {
                log::error!("sFlow collector error: {}", e);
            }
        });
        info!("sFlow collector started on UDP {}", sflow_port);
    }

    // ==================================================================
    // NETFLOW SERVICE (v5/v7/v9/IPFIX + Anomaly Detection)
    // ==================================================================
    let anomaly_detector_for_api = if let Some(ref pool) = netflow_db_pool {
        let netflow_service = std::sync::Arc::new(
            crate::services::netflow::service::NetflowService::with_queue(
                pool.clone(),
                config.netflow_port,
                Some(nats_client.clone()),
                cache_client.clone(),
                nas_ip_cache.clone(),
                agg_tx,
                config.aggregation_window_secs,
            ),
        );
        let detector_ref = netflow_service.get_anomaly_detector();
        tokio::spawn(async move {
            netflow_service.run().await;
        });
        info!(
            "NetFlow Service (v5/v7/v9/IPFIX + Anomaly Detection) on UDP {}",
            config.netflow_port
        );

        // Allow-list poller
        let poller_detector = Arc::clone(&detector_ref);
        let poller_pool = pool.clone();
        tokio::spawn(async move {
            let mut interval = tokio::time::interval(std::time::Duration::from_secs(60));
            interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
            loop {
                interval.tick().await;
                match sqlx::query_scalar::<_, String>(
                    "SELECT source_ip FROM anomaly_feedback WHERE allow_listed = true ORDER BY source_ip"
                ).fetch_all(&poller_pool).await {
                    Ok(rows) => {
                        let new_list: std::collections::HashSet<std::net::Ipv4Addr> =
                            rows.iter().filter_map(|s| s.parse::<std::net::Ipv4Addr>().ok()).collect();
                        let count = new_list.len();
                        poller_detector.refresh_allow_list(new_list);
                        log::debug!("allow_list.refreshed count={} total_db_rows={}", count, rows.len());
                    }
                    Err(e) => { log::warn!("allow_list.poll_failed error={} -- retaining last-good set", e); }
                }
            }
        });
        info!("Allow-list poller started (60s interval)");
        Some(detector_ref)
    } else {
        None
    };

    // ==================================================================
    // gRPC SERVER
    // ==================================================================
    let grpc_addr = "0.0.0.0:50051".parse().unwrap();
    let grpc_service = crate::grpc::server::EngineServiceImpl::new(Arc::clone(&policy_matcher));
    info!("gRPC Control Plane starting on {}", grpc_addr);
    tokio::spawn(async move {
        use crate::grpc::engine::engine_service_server::EngineServiceServer;
        use tonic::transport::Server;
        if let Err(e) = Server::builder()
            .add_service(EngineServiceServer::new(grpc_service))
            .serve(grpc_addr)
            .await
        {
            error!("[grpc] Server error: {}", e);
        }
    });

    // ==================================================================
    // FLOW DB WRITER
    // ==================================================================
    let nats_clone_for_db = nats_client.clone();
    match netflow_db_pool.clone() {
        Some(pool) => {
            tokio::spawn(async move {
                let writer = FlowWriter::from_pool(pool, config.batch_insert_size);
                while let Some(result) = agg_rx.recv().await {
                    if let Err(e) = writer.write_flows(&result).await {
                        log::error!("Failed to write flows: {}", e);
                    }
                    crate::metrics::inc_flows(result.unique_ips);
                    // [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
                    // CHANGE  : Derive published flow rates from the flushed
                    //               aggregation window instead of a hard-coded 300s.
                    // REASON  : The long window is configurable and is capped at
                    //           900s in the active runtime configuration.
                    // IMPACT  : `telemetry.flow.stats` rate accuracy only.
                    // REF     : CNIAP-FLOW-TOPTALKER-INTEGRATION-2026-08-29
                    let window_secs = result.window_secs.max(1);
                    let (flows_per_second, bytes_per_second) = calculate_flow_rates(
                        result.total_flow_count(),
                        result.total_bytes,
                        window_secs,
                    );
                    let stats = serde_json::json!({
                        "timestamp": chrono::Utc::now().to_rfc3339(),
                        // [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
                        // CHANGE  : Publish rates from raw flow counts and retain
                        //           fractional values for sparse windows.
                        // REASON  : `result.flows.len()` is only the number of
                        //           unique keys, and integer division turned many
                        //           valid rates into zero.
                        // IMPACT  : Flow-stat numeric fields are now precise JSON
                        //           numbers; existing integer payloads remain valid
                        //           for FastAPI's widened numeric contract.
                        // REF     : CNIAP-FLOW-STATS-RATE-2026-08-29
                        "flows_per_second": flows_per_second,
                        "bytes_per_second": bytes_per_second,
                        "active_exporters": result.unique_ips as i64,
                        "dropped_packets": 0,
                        "window_seconds": window_secs,
                    });
                    if let Err(e) = nats_clone_for_db
                        .publish("telemetry.flow.stats", &stats)
                        .await
                    {
                        log::warn!("Failed to publish flow stats to NATS: {}", e);
                    }

                    // ============================================================
                    // CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
                    // ============================================================
                    // [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
                    // CHANGE      : Publish five-minute top-talker reports on the
                    //               existing TELEMETRY JetStream stream.
                    // REASON      : The aggregator now produces the report, but
                    //               without this bridge FastAPI never receives it.
                    // RISK        : A broker failure makes the browser cache stale;
                    //               the existing warning preserves visibility while
                    //               flow persistence and stats publication continue.
                    // MITIGATION  : Keep the report optional and use the same NATS
                    //               client and error handling as flow statistics.
                    // TESTING     : Rust aggregation/publish contract and backend
                    //               NATS routing tests.
                    // APPROVAL    : Pending repository review.
                    // REF         : CNIAP-FLOW-TOPTALKER-INTEGRATION-2026-08-29
                    // ============================================================
                    if let Some(top_talkers) = result.top_talkers.as_ref() {
                        if let Err(e) = nats_clone_for_db
                            .publish("telemetry.flow.toptalkers", top_talkers)
                            .await
                        {
                            log::warn!("Failed to publish top talkers to NATS: {}", e);
                        }
                    }
                }
            });
        },
        None => {
            log::warn!("Database not available, flows will not be persisted");
        },
    }

    // ==================================================================
    // FLOW READER
    // ==================================================================
    let flow_reader = netflow_db_pool.clone().map(FlowReader::from_pool);

    // ==================================================================
    // ACCOUNTING RECEIVER & BATCH WRITER
    // ==================================================================
    let accounting_state = Arc::new(accounting::AccountingState::new());
    let accounting_data = web::Data::new(accounting_state.clone());

    // ============================================================
    // CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
    // ============================================================
    // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE      : Batch writer now receives an optional AccountingEventV2
    //               publisher gated by RUST_ACCOUNTING_EVENT_V2_PUBLISH (OFF).
    // REASON      : ADR-0004 Fase 2 - lifecycle events may only be emitted after
    //               the authoritative DB flush succeeds; activation additionally
    //               waits for RabbitMQ DLX hardening and the backend shadow
    //               consumer (Fase 3).
    // RISK        : None while gated OFF; enabling early only adds broker traffic.
    // MITIGATION  : Unset the env var or rebuild from the previous revision.
    // TESTING     : cargo fmt/clippy/test gates; staging shadow soak in Fase 3.
    // APPROVAL    : Randy Hartono Setiawan
    // REF         : docs/adr/0004-radius-session-identity-accounting-v2.md
    // ============================================================
    match writer_db_pool.clone() {
        Some(pool) => {
            let event_publisher: Option<Arc<queue::QueueClient>> =
                if std::env::var("RUST_ACCOUNTING_EVENT_V2_PUBLISH")
                    .map(|value| value == "1" || value.eq_ignore_ascii_case("true"))
                    .unwrap_or(false)
                {
                    Some(Arc::new(queue::QueueClient::new(rabbitmq_url.clone())))
                } else {
                    None
                };
            tokio::spawn(async move {
                accounting::batch_writer::start_batch_writer(
                    accounting_state,
                    pool,
                    10,
                    event_publisher,
                )
                .await;
            });
        },
        None => {
            log::warn!("Could not connect to DB for Accounting Batch Writer!");
        },
    }

    // ==================================================================
    // HTTP API SERVER
    // ==================================================================
    let app_state = web::Data::new(AppState {
        flow_reader,
        anomaly_detector: anomaly_detector_for_api,
        websocket_hub: websocket_hub.clone(),
        cache_client: cache_client.clone(),
        db_pool: snmp_db_pool.clone(),
    });

    let ws_hub_data = web::Data::new(websocket_hub);
    let vpn_queue_data = web::Data::new(Arc::new(queue_client.clone()));
    let config_for_server = Arc::clone(&config_arc);

    info!("Starting HTTP API on port 8090...");
    info!("WebSocket endpoint: ws://0.0.0.0:8090/ws/events");

    let server = HttpServer::new(move || {
        let config_inner = config_for_server.clone();

        App::new()
            .wrap_fn(move |req, srv| {
                use actix_web::dev::Service;
                use std::future::Future;
                use std::pin::Pin;

                let internal_key: Option<&str> = config_inner.internal_api_key.as_deref();
                let has_valid_key = if let Some(key) = internal_key {
                    if let Some(header_val) = req.headers().get("X-API-Key") {
                        if let Ok(val) = header_val.to_str() {
                            let k_bytes = val.as_bytes();
                            let e_bytes = key.as_bytes();
                            if k_bytes.len() != e_bytes.len() {
                                false
                            } else {
                                let mut diff = 0u8;
                                for (i, &b) in k_bytes.iter().enumerate() {
                                    diff |= b ^ e_bytes[i];
                                }
                                diff == 0
                            }
                        } else {
                            false
                        }
                    } else {
                        false
                    }
                } else {
                    log::error!("Access Denied: INTERNAL_API_KEY not configured in environment.");
                    false
                };

                type BoxFut = Pin<
                    Box<
                        dyn Future<
                            Output = Result<actix_web::dev::ServiceResponse, actix_web::Error>,
                        >,
                    >,
                >;
                if !has_valid_key {
                    let response = req.into_response(
                        HttpResponse::Forbidden().body("Access Denied: Invalid Internal API Key"),
                    );
                    return Box::pin(async move { Ok(response) }) as BoxFut;
                }
                let fut = srv.call(req);
                Box::pin(fut) as BoxFut
            })
            .app_data(app_state.clone())
            .app_data(ws_hub_data.clone())
            .app_data(vpn_queue_data.clone())
            .app_data(accounting_data.clone())
            .service(crate::api::health_check)
            .service(crate::api::index)
            .service(crate::api::prometheus_metrics)
            .service(crate::api::collectors_status)
            // [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
            // CHANGE  : Register the backward-compatible collector-status route.
            // REASON  : Existing backend and diagnostic clients use the legacy
            //           /api/v1/collectors/status path.
            // IMPACT  : Rust internal HTTP route compatibility; no data-path change.
            // REF     : CNIAP-COLLECTOR-ROUTE-COMPAT-2026-08-29
            .service(crate::api::collectors_status_legacy)
            .service(crate::api::cache_stats)
            .service(crate::api::discover_snmp_interfaces)
            .service(crate::api::flow_query)
            .service(crate::api::recent_anomalies)
            .service(crate::api::allowlist_ips)
            .service(crate::api::traffic_predictions)
            .service(crate::api::detect_device_anomaly)
            .service(services::vpn_logger::ingest_vpn_logs)
            .service(accounting::accounting_api)
            .route("/ws/events", web::get().to(ws_handler))
            .route("/ws/stats", web::get().to(ws_stats))
    });

    if config.enable_tls {
        match security::load_tls_config() {
            Ok(tls_config) => {
                info!("[security] mTLS enabled - Binding with strict certificate verification");
                server
                    .bind_rustls_0_23(("0.0.0.0", 8090), tls_config)?
                    .run()
                    .await
            },
            Err(err) => {
                log::error!("[security] TLS config failed: {}", err);
                log::warn!("[security] Falling back to plain HTTP binding on 8090");
                server.bind(("0.0.0.0", 8090))?.run().await
            },
        }
    } else {
        if is_development {
            info!("[security] Development mode: binding plain HTTP on 8090");
        } else {
            log::warn!("[security] TLS disabled - Binding to unsafe plain HTTP");
        }
        server.bind(("0.0.0.0", 8090))?.run().await
    }
}

#[cfg(test)]
mod rate_tests {
    use super::calculate_flow_rates;

    #[test]
    fn calculate_flow_rates_preserves_fractional_sparse_window_values() {
        let (flows_per_second, bytes_per_second) = calculate_flow_rates(2, 1_000, 300);

        assert!((flows_per_second - (2.0 / 300.0)).abs() < f64::EPSILON);
        assert!((bytes_per_second - (1_000.0 / 300.0)).abs() < f64::EPSILON);
    }

    #[test]
    fn calculate_flow_rates_guards_against_zero_window() {
        let (flows_per_second, bytes_per_second) = calculate_flow_rates(2, 1_000, 0);

        assert_eq!(flows_per_second, 2.0);
        assert_eq!(bytes_per_second, 1_000.0);
    }
}
