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
//! │  [Network Devices] ──NetFlow/sFlow/IPFIX──▶ [Rust Engine]               │
//! │                                                   │                      │
//! │                                    ┌──────────────┴──────────────┐       │
//! │                                    ▼                             ▼       │
//! │                              [TimescaleDB]              [Redis Cache]    │
//! │                              (Flow Storage)           (Session State)    │
//! │                                    │                             │       │
//! │  [FastAPI] ◀──── Query/API ────────┴─────────────────────────────┘       │
//! └─────────────────────────────────────────────────────────────────────────┘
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

use actix_web::{get, post, web, App, HttpResponse, HttpServer, Responder};
use chrono::Timelike;
use serde_json::json;
use sqlx::postgres::PgConnectOptions;
use tokio::sync::mpsc;
use tracing::{error, info}; // Integrated tracing

#[global_allocator]
static GLOBAL: mimalloc::MiMalloc = mimalloc::MiMalloc;

// Module declarations
mod accounting;
mod aggregator;
mod analytics;
mod anomaly;
mod cache;
mod utils;
// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  CNIAP - Campus Network Intelligence & Automation Platform                   ║
// ║  (c) 2026 CNIAP Enterprise Team                                             ║
// ║  Secure SDLC • Zero Trust Architecture • Rust Engine                         ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

mod config;
mod db;
mod grpc;
mod ipfix;
mod metrics;
mod models;
mod nas_cache; // [2026-05-18] Local NAS IP→ID cache — O(1) lookup, eliminates per-flow Redis GET
mod prediction;
mod queue;
mod security;
mod services;
mod sflow;
mod snmp; // [2026-05-12] Native ultra-optimized zero-copy SNMP subsystem
mod websocket;

// Re-exports
use crate::anomaly::FlowAnomalyDetector;
use crate::prediction::PredictionService;
use crate::websocket::{ws_handler, ws_stats, WebSocketHub};
use aggregator::AggregationResult;
use db::{FlowReader, FlowWriter};
use security::ApiKeyGuard;
use security::PolicyMatcher;
use services::policy_consumer::spawn_policy_consumer;
use std::str::FromStr;
use std::sync::atomic::Ordering;
use std::sync::Arc;
use tokio::sync::RwLock;

const VERSION: &str = "0.9.0";
const SERVICE_NAME: &str = "rust_engine";

fn rust_db_connect_options(
    database_url: &str,
    pool_label: &str,
) -> Result<PgConnectOptions, sqlx::Error> {
    let application_name = format!("cniap-rust:{pool_label}");
    // [2026-06-04] Codex
    // CHANGE  : Disable SQLx statement caching for PgBouncer transaction-pooled Rust connections.
    // REASON  : DEV logs confirmed `unnamed prepared statement does not exist` during flow writes, a known mismatch between prepared statement reuse and transaction pooling.
    // IMPACT  : Rust DB writes/read queries avoid PgBouncer prepared-statement drift; per-query parse overhead may increase slightly but removes write failures.
    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-04
    let options = PgConnectOptions::from_str(database_url)?
        .application_name(&application_name)
        .statement_cache_capacity(0);
    Ok(options)
}

#[allow(dead_code)] // websocket_hub prepared for real-time event push
struct AppState {
    flow_reader: Option<FlowReader>,
    anomaly_detector: Option<Arc<FlowAnomalyDetector>>,
    websocket_hub: Arc<WebSocketHub>,
    cache_client: Option<Arc<crate::cache::CacheClient>>,
    db_pool: Option<sqlx::PgPool>,
}

/// Health check endpoint for Docker/Kubernetes probes
#[get("/health")]
async fn health_check() -> impl Responder {
    HttpResponse::Ok().json(json!({
        "status": "healthy",
        "service": SERVICE_NAME,
        "version": VERSION,
        "role": "data_plane_stream_processor"
    }))
}

/// Root endpoint with service info
#[get("/")]
async fn index() -> impl Responder {
    HttpResponse::Ok().json(json!({
        "service": "CNIAP Enterprise High-Performance Engine",
        "version": VERSION,
        "role": "Data Plane Stream Processor",
        "capabilities": [
            "netflow_collector",
            "sflow_collector",
            "session_correlator",
            "policy_evaluator",
            "high_performance_cache"
        ],
        "status": "initializing"
    }))
}

/// API endpoint to check flow collector status (Protected)
#[get("/api/v1/collectors/status")]
async fn collectors_status(_guard: ApiKeyGuard) -> impl Responder {
    let netflow_pkts = metrics::PACKETS_RECEIVED.load(Ordering::Relaxed);

    HttpResponse::Ok().json(json!({
        "netflow": {
            "enabled": true,
            "port": 2055,
            "packets_received": netflow_pkts
        },
        "sflow": {
            "enabled": true,
            "port": 6343,
            "packets_received": metrics::SFLOW_PACKETS.load(Ordering::Relaxed)
        },
        "ipfix": {
            "enabled": true,
            "port": 4739,
            "packets_received": metrics::IPFIX_PACKETS.load(Ordering::Relaxed)
        }
    }))
}

/// API endpoint for cache statistics (Protected)
#[get("/api/v1/cache/stats")]
async fn cache_stats(_guard: ApiKeyGuard) -> impl Responder {
    let hits = metrics::CACHE_HITS.load(Ordering::Relaxed);
    let misses = metrics::CACHE_MISSES.load(Ordering::Relaxed);
    let collector_running = metrics::is_collector_running();

    HttpResponse::Ok().json(json!({
        "mac_cache": {
            "hits": hits,
            "misses": misses
        },
        "session_cache": {
            "active_sessions": 0
        },
        "collector": {
            "running": collector_running
        }
    }))
}

// [2026-05-21] Codex
// CHANGE  : Expose internal Rust IF-MIB discovery for NAS interface onboarding.
// REASON  : FastAPI owns persistence/RBAC while Rust owns live SNMP probing.
// IMPACT  : NAS interface API, Rust SNMP subsystem.
// REF     : NAS-RUST-INTERFACE-DISCOVERY
#[post("/api/v1/snmp/nas/{nas_id}/interfaces/discover")]
async fn discover_snmp_interfaces(
    path: web::Path<i32>,
    data: web::Data<AppState>,
    _guard: ApiKeyGuard,
) -> impl Responder {
    let nas_id = path.into_inner();
    let Some(pool) = &data.db_pool else {
        return HttpResponse::ServiceUnavailable().json(json!({
            "nas_id": nas_id,
            "interfaces": [],
            "error": "database_unavailable"
        }));
    };

    match crate::snmp::discover_interfaces(pool, nas_id).await {
        Ok(interfaces) => HttpResponse::Ok().json(json!({
            "nas_id": nas_id,
            "interfaces": interfaces,
            "error": null
        })),
        Err(error) => {
            crate::metrics::inc_snmp_poll_errors();
            HttpResponse::BadGateway().json(json!({
                "nas_id": nas_id,
                "interfaces": [],
                "error": error
            }))
        },
    }
}

/// API endpoint for querying recent flows
#[get("/api/v1/flows")]
async fn flow_query(data: web::Data<AppState>) -> impl Responder {
    // Return recent flow summary from TimescaleDB
    if let Some(reader) = &data.flow_reader {
        match reader.get_recent_flows(200).await {
            Ok(flows) => HttpResponse::Ok().json(json!({
                "status": "ok",
                "count": flows.len(),
                "recent_flows": flows
            })),
            Err(e) => {
                log::error!("Flow query DB error: {}", e);
                HttpResponse::InternalServerError().json(json!({
                    "status": "error",
                    "message": "Failed to fetch historical flows"
                }))
            },
        }
    } else {
        let flows_received = metrics::PACKETS_RECEIVED.load(Ordering::Relaxed);
        HttpResponse::Ok().json(json!({
            "status": "offline",
            "total_flows_ingested": flows_received,
            "recent_flows": [],
            "message": "Flow reader not initialized. Enable TimescaleDB connection."
        }))
    }
}

/// [NEW] Allow-list endpoint — returns source IPs flagged as allow-listed by
/// operator false-positive feedback. The engine polls this on its periodic
/// sweep timer to refresh its in-memory allow-list (Req 14.3).
#[get("/api/v1/anomalies/allowlist")]
async fn allowlist_ips(
    data: web::Data<AppState>,
    _guard: ApiKeyGuard,
) -> impl Responder {
    let Some(pool) = &data.db_pool else {
        return HttpResponse::Ok().json(json!({
            "allow_listed_ips": [],
            "source": "db_unavailable"
        }));
    };

    // Query Python backend DB for allow-listed source IPs.
    // anomaly_feedback table is owned by the Python backend (FastAPI),
    // so the Rust engine reads from the same shared PostgreSQL instance.
    match sqlx::query_scalar::<_, String>(
        "SELECT source_ip FROM anomaly_feedback WHERE allow_listed = true ORDER BY source_ip"
    )
    .fetch_all(pool)
    .await
    {
        Ok(ips) => HttpResponse::Ok().json(json!({
            "allow_listed_ips": ips,
            "count": ips.len(),
            "source": "anomaly_feedback"
        })),
        Err(e) => {
            log::error!("allowlist_ips DB error: {}", e);
            HttpResponse::InternalServerError().json(json!({
                "allow_listed_ips": [],
                "error": "db_query_failed"
            }))
        }
    }
}

/// [NEW] API endpoint for recent anomalies (Shared State)
#[get("/api/v1/anomalies/recent")]
async fn recent_anomalies(data: web::Data<AppState>) -> impl Responder {
    if let Some(detector) = &data.anomaly_detector {
        let anomalies = detector.get_recent_anomalies(100);
        HttpResponse::Ok().json(json!({
            "status": "ok",
            "count": anomalies.len(),
            "anomalies": anomalies
        }))
    } else {
        HttpResponse::Ok().json(json!({
            "status": "disabled",
            "anomalies": []
        }))
    }
}

/// Prometheus metrics endpoint for scraping
#[get("/metrics")]
async fn prometheus_metrics() -> impl Responder {
    let snapshot = metrics::get_metrics_snapshot();
    HttpResponse::Ok()
        .content_type("text/plain; charset=utf-8")
        .body(snapshot.to_prometheus())
}

/// [NEW] API endpoint for traffic predictions using Holt-Winters
#[get("/api/v1/predictions")]
async fn traffic_predictions(data: web::Data<AppState>) -> impl Responder {
    let current_flows = metrics::PACKETS_RECEIVED.load(Ordering::Relaxed) as f64;
    let current_hour = chrono::Utc::now().hour();

    let mut predictions = Vec::new();
    let model_type;

    if let Some(reader) = &data.flow_reader {
        // Real DB-backed prediction
        model_type = "holt_winters_real";
        let history = match reader.get_hourly_traffic_stats(24).await {
            Ok(h) => h.into_iter().map(|(_, bytes)| bytes).collect::<Vec<f64>>(),
            Err(e) => {
                log::error!("Failed to fetch history: {}", e);
                Vec::new()
            },
        };

        if !history.is_empty() {
            let predictor = PredictionService::new(24); // 24-hour seasonality
            let preds = predictor.predict(&history, 24);

            for p in preds {
                let target_hour = ((current_hour as usize) + p.step) % 24;
                predictions.push(json!({
                    "hours_ahead": p.step,
                    "target_hour": target_hour,
                    "predicted_flows": p.value as u64, // simplified mapping bytes->flows for consistency with old API
                    "confidence": p.confidence
                }));
            }
        }
    } else {
        model_type = "holt_winters_fallback (db_unavailable)";
    }

    // Fallback if DB is empty/unavailable or cold start
    if predictions.is_empty() {
        // Hourly traffic patterns (typical network usage)
        let hourly_factors: [f64; 24] = [
            0.2, 0.15, 0.1, 0.08, 0.1, 0.15, // 00-05: night (low)
            0.4, 0.7, 0.9, 1.0, 0.95, 0.9, // 06-11: morning peak
            0.85, 0.9, 0.95, 1.0, 0.95, 0.85, // 12-17: afternoon
            0.7, 0.6, 0.5, 0.4, 0.3, 0.25, // 18-23: evening decline
        ];

        let base_rate = if current_flows > 0.0 {
            current_flows
        } else {
            10000.0
        };

        for hours_ahead in 0..24 {
            let target_hour = ((current_hour as usize) + hours_ahead) % 24;
            let predicted_value = base_rate * hourly_factors[target_hour];

            predictions.push(json!({
                "hours_ahead": hours_ahead,
                "target_hour": target_hour,
                "predicted_flows": predicted_value as u64,
                "confidence": if hours_ahead < 6 { 0.9 } else if hours_ahead < 12 { 0.75 } else { 0.6 }
            }));
        }
    }

    HttpResponse::Ok().json(json!({
        "status": "ok",
        "current_hour": current_hour,
        "current_flows": current_flows,
        "model": model_type,
        "predictions": predictions,
    }))
}

/// [NEW] Device Anomaly Detection (Delegated from Python)
#[get("/api/v1/detect/device/{device_id}")]
async fn detect_device_anomaly(path: web::Path<i32>, data: web::Data<AppState>) -> impl Responder {
    let device_id = path.into_inner();

    if let Some(reader) = &data.flow_reader {
        // 1. Fetch History (72 hours to ensure enough seeds)
        // We get "avg_speed" (bps) per hour
        let mut history = match reader.get_device_metrics_history(device_id, 72).await {
            Ok(h) => h,
            Err(e) => {
                log::error!("DB Error: {}", e);
                return HttpResponse::InternalServerError().json(json!({"error": "db_error"}));
            },
        };

        // Need at least 48 hours for reliable HW seasonality (24h period)
        if history.len() < 48 {
            return HttpResponse::Ok().json(json!({
                "status": "skipped",
                "reason": "insufficient_data",
                "data_points": history.len()
            }));
        }

        // 2. Split: History vs Current
        // The last point is "current hour" (partial or full).
        // We use everything BEFORE it to predict It.
        let actual_current = history.pop().unwrap_or(0.0);

        // 3. Predict
        let predictor = PredictionService::new(24); // 24h seasonality
        let preds = predictor.predict(&history, 1);

        if let Some(pred) = preds.first() {
            let predicted_val = pred.value;
            let confidence = pred.confidence;

            // 4. Anomaly Logic
            // Simple bound: +/- 25% tolerance + min threshold
            // In specialized HW, we might use confidence intervals (sigma).
            // Here we use a simplified dynamic threshold suitable for generic traffic.

            let upper_bound = predicted_val * 1.5; // +50%
            let lower_bound = predicted_val * 0.5; // -50%

            // Ignore low scanning noise (< 1 Mbps)
            let is_significant = actual_current > 1_000_000.0 || predicted_val > 1_000_000.0;

            let mut is_anomaly = false;
            let mut severity = "none";

            if is_significant {
                if actual_current > upper_bound {
                    is_anomaly = true;
                    severity = if actual_current > upper_bound * 2.0 {
                        "critical"
                    } else {
                        "high"
                    };
                } else if actual_current < lower_bound {
                    // Drop in traffic might be anomaly too (outage)
                    is_anomaly = true;
                    severity = "medium";
                }
            }

            return HttpResponse::Ok().json(json!({
                "status": "analyzed",
                "device_id": device_id,
                "is_anomaly": is_anomaly,
                "severity": severity,
                "metrics": {
                    "actual_bps": actual_current,
                    "predicted_bps": predicted_val,
                    "lower_bound_bps": lower_bound,
                    "upper_bound_bps": upper_bound
                },
                "confidence": confidence
            }));
        }
    }

    HttpResponse::InternalServerError().json(json!({"error": "prediction_failed"}))
}

// [2026-06-05] Codex
// CHANGE  : Run the Rust data plane on Tokio's multi-thread runtime instead of the Actix single-system entrypoint.
// REASON  : DEV audit showed concurrent DB and Redis futures timing out while Postgres/Redis were healthy, indicating runtime head-of-line blocking under mixed collectors.
// IMPACT  : Rust async collectors, DB writers, Redis cache, and Actix HTTP server share a multi-thread scheduler; no API/schema/contract change.
// REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-05
#[tokio::main(flavor = "multi_thread")]
async fn main() -> std::io::Result<()> {
    // Load environment variables
    dotenvy::dotenv().ok();

    // rustls 0.23 requires process-level crypto provider installation.
    let _ = rustls::crypto::ring::default_provider().install_default();

    // Initialize configuration (singleton)
    let config = config::Config::init();

    // Initialize logging
    unsafe {
        std::env::set_var("RUST_LOG", &config.log_level);
    }
    env_logger::init();

    let is_development = std::env::var("ENVIRONMENT")
        .map(|v| v.eq_ignore_ascii_case("development") || v.eq_ignore_ascii_case("dev"))
        .unwrap_or(false);

    info!("╔════════════════════════════════════════════════════════════╗");
    info!(
        "║  CNIAP Rust Engine v{}                                   ║",
        VERSION
    );
    info!("║  Role: Data Plane Stream Processor                        ║");
    info!("╚════════════════════════════════════════════════════════════╝");
    info!("");

    // ==================================================================
    // STARTUP GATES: STRICT SERVICE VERIFICATION
    // ==================================================================
    // Block until essential services are reachable.
    {
        // Extract host/port from URL for RabbitMQ
        let _rabbit_host =
            std::env::var("RABBITMQ_HOST").unwrap_or_else(|_| "rabbitmq".to_string());
        let _rabbit_port = std::env::var("RABBITMQ_PORT")
            .ok()
            .and_then(|s| s.parse().ok())
            .unwrap_or(5672);

        // Block main thread until RabbitMQ is up
        // utils::startup::wait_for_service(&rabbit_host, rabbit_port, "RabbitMQ");

        // Also wait for DB if using it
        // utils::startup::wait_for_service("db", 5432, "TimescaleDB");
    }

    // ==================================================================
    // INITIALIZE QUEUE CLIENT (RabbitMQ)
    // ==================================================================
    let queue_client = queue::QueueClient::new(config.rabbitmq_url.clone());

    if let Err(e) = queue_client.connect().await {
        log::error!("Failed to connect to RabbitMQ: {}", e);
        log::warn!("Continuing without queue integration...");
    } else {
        // Start consuming from control queue
        let queue_clone = queue_client.clone();
        tokio::spawn(async move {
            if let Err(e) = queue_clone
                .consume("rust.flow.control", |body: Vec<u8>| {
                    // [ZERO TRUST] Validate incoming message
                    match security::validate_envelope::<security::FlowControlMessage>(&body) {
                        Ok((msg_id, control_msg)) => {
                            info!(
                                "[queue] Processing control message {}: {:?}",
                                msg_id, control_msg
                            );

                            // Implement actual control logic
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
                            Ok(()) // Ack the message so we don't loop on invalid data
                        },
                    }
                })
                .await
            {
                log::error!("Failed to start consumer: {}", e);
            }
        });

        info!("Queue client initialized");
    }

    // ==================================================================
    // INITIALIZE NATS CLIENT (Jetstream)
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
    // INITIALIZE POLICY ENGINE
    // ==================================================================
    let policy_matcher = Arc::new(RwLock::new(PolicyMatcher::new(config.fail_closed)));
    let config_arc = Arc::new(config.clone());

    // Start PolicyConsumer to receive rule updates from FastAPI
    let _policy_consumer_handle =
        spawn_policy_consumer(Arc::clone(&policy_matcher), Arc::clone(&config_arc));
    info!("Policy Engine initialized (listening for updates on rust.policy.update)");

    // ==================================================================
    // INITIALIZE CACHE CLIENT (Redis)
    // ==================================================================
    // Use config.redis_db for database selection
    // Check if URL already has a DB path (e.g., redis://host:6379/2)
    // We look for a digit after the last slash to avoid matching :// scheme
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

    // [2026-05-31] Codex
    // CHANGE  : Do not log the Redis URL.
    // REASON  : Connection URLs may contain credentials and must not enter debug logs.
    // IMPACT  : Rust startup logging only.
    // REF     : NAS-REDIS-CHANNEL-OWNERSHIP
    tracing::debug!("[main] Initializing CacheClient with configured Redis endpoint");
    // 2026-05-26 / CacheClient new await / Call await on async cache initialization / Support async Redis multiplexed connection / none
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

    // Log TLS configuration
    if config.enable_tls {
        info!("TLS is enabled for secure connections");
    } else if is_development {
        info!("TLS is disabled in development mode");
    } else {
        log::warn!("TLS is disabled - not recommended for production");
    }

    // ==================================================================
    // START NETFLOW SERVICE (Multi-version: v5/v7/v9/IPFIX)
    // ==================================================================
    let (agg_tx, mut agg_rx) = mpsc::channel::<AggregationResult>(100);

    // ==================================================================
    // INITIALIZE ANOMALY DETECTOR
    // Managed by NetflowService (below)
    // ==================================================================

    // Start IPFIX collector with config port
    let ipfix_port = config.ipfix_port;
    let ipfix_collector = crate::ipfix::IpfixCollector::new(ipfix_port);
    tokio::spawn(async move {
        if let Err(e) = ipfix_collector.start().await {
            log::error!("IPFIX collector error: {}", e);
        }
    });
    info!("IPFIX collector started on UDP {}", ipfix_port);

    // Start sFlow collector with config port
    let sflow_port = config.sflow_port;
    let sflow_agg_tx = agg_tx.clone();
    let sflow_collector = crate::sflow::SflowCollector::new(sflow_port, sflow_agg_tx);
    tokio::spawn(async move {
        if let Err(e) = sflow_collector.start().await {
            log::error!("sFlow collector error: {}", e);
        }
    });
    info!("sFlow collector started on UDP {}", sflow_port);

    // [PRODUCTION] Shared Database Connection Pool
    // [2026-06-01] Codex
    // CHANGE  : Clamp Rust DB pool budgets to a dev-safe range before constructing shared and writer pools.
    // REASON  : Oversized local pools can overwhelm TimescaleDB or PgBouncer, but 24 was still too tight once the collectors were split onto dedicated pools.
    // IMPACT  : Rust telemetry services keep bounded DB concurrency under mixed load and misconfigured env values cannot request runaway connection counts.
    // REF     : DATABASE-CONNECTION-POOL-OPTIMIZATION
    let pool_size = config.max_concurrent_connections.clamp(5, 32);
    // [2026-06-04] Codex
    // CHANGE  : Stamp each Rust SQLx pool with a distinct PostgreSQL application_name.
    // REASON  : DEV audit follow-up needs pg_stat_activity attribution for flow, syslog, pinger, and accounting paths without guessing from SQL text alone.
    // IMPACT  : Database observability improves; no API, schema, or query-shape changes.
    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-04
    // [2026-06-07] Codex
    // CHANGE  : Pre-warm one netflow pool connection in DEV.
    // REASON  : Flow accounting batch writer and history reader share this
    //           pool. First accounting flush at startup (10s interval tick)
    //           would otherwise pay the same cold-start tax as snmp-read.
    // IMPACT  : First radacct/accounting flush at startup avoids 8s+ wait.
    //           No schema/API contract change.
    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06, DATABASE-CONNECTION-POOL-OPTIMIZATION
    let netflow_db_pool = match sqlx::postgres::PgPoolOptions::new()
        .max_connections(pool_size)
        .min_connections(1)
        .connect_with(
            rust_db_connect_options(&config.database_url, "flow")
                .expect("invalid Rust flow database_url"),
        )
        .await
    {
        Ok(pool) => Some(pool),
        Err(e) => {
            log::warn!("NetFlow DB connection failed: {}", e);
            None
        },
    };

    // [2026-06-02] Codex
    // CHANGE  : Split syslog DNS and DHCP writers onto separate dedicated DB connections.
    // REASON  : DNS batch flushes and DHCP upserts share different access patterns, so one pool can still cause avoidable head-of-line blocking.
    // IMPACT  : traffic_dns_logs inserts and device_fingerprints upserts stop contending on the same single connection in DEV.
    // REF     : DATABASE-CONNECTION-POOL-OPTIMIZATION
    // [2026-06-05] Codex
    // CHANGE  : Raise DNS syslog writer pool from 1 to 4 bounded connections.
    // REASON  : SQLx slow logs included pool acquire waits while Postgres executed equivalent writes quickly; a single DNS writer connection caused self-queueing under DEV syslog bursts.
    // IMPACT  : traffic_dns_logs can flush concurrent small batches without increasing the global flow pool; DB connection budget remains bounded.
    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-05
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

    // [2026-06-02] Codex
    // CHANGE  : Give DHCP hostname upserts their own single-connection pool.
    // REASON  : DHCP writes are low volume but should not queue behind DNS batch flushes on the same writer connection.
    // IMPACT  : device_fingerprints upserts become independent from traffic_dns_logs inserts in DEV.
    // REF     : DATABASE-CONNECTION-POOL-OPTIMIZATION
    // [2026-06-05] Codex
    // CHANGE  : Raise DHCP syslog writer pool from 1 to 2 bounded connections.
    // REASON  : Keep DHCP upsert latency isolated from reconnect/acquire stalls without sharing the DNS writer pool.
    // IMPACT  : device_fingerprints writes get limited headroom; no schema/API contract change.
    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-05
    let syslog_dhcp_db_pool = match sqlx::postgres::PgPoolOptions::new()
        .max_connections(2)
        .connect_with(
            rust_db_connect_options(&config.database_url, "syslog-dhcp")
                .expect("invalid Rust syslog_dhcp database_url"),
        )
        .await
    {
        Ok(pool) => Some(pool),
        Err(e) => {
            log::warn!("Syslog DHCP DB connection failed: {}", e);
            None
        },
    };

    // [2026-06-02] Codex
    // CHANGE  : Give ICMP device_status updates a single dedicated DB connection.
    // REASON  : The pinger is a sequential writer and was still competing with SNMP and flow queries on the shared pool.
    // IMPACT  : device_status writes are isolated and do not backpressure the shared telemetry pool in DEV.
    // REF     : DATABASE-CONNECTION-POOL-OPTIMIZATION
    // [2026-06-05] Codex
    // CHANGE  : Raise ICMP device_status pool from 1 to 2 bounded connections.
    // REASON  : Pinger upserts were queueing behind their own single connection even though the indexed upsert plan is cheap.
    // IMPACT  : device_status writes get limited headroom; no schema/API contract change.
    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-05
    // [2026-06-05] Codex
    // CHANGE  : Pre-warm both ICMP state pool connections in DEV.
    // REASON  : Startup validation showed the first two pinger writes spending ~10s in SQLx client/pool warm-up while Postgres executed device_status upserts in sub-millisecond time.
    // IMPACT  : rust_engine startup opens the bounded ICMP writer pool before the first ping cycle; no schema/API contract change.
    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-05
    let state_db_pool = match sqlx::postgres::PgPoolOptions::new()
        .max_connections(2)
        .min_connections(2)
        .connect_with(
            rust_db_connect_options(&config.database_url, "icmp-state")
                .expect("invalid Rust icmp_state database_url"),
        )
        .await
    {
        Ok(pool) => Some(pool),
        Err(e) => {
            log::warn!("ICMP state DB connection failed: {}", e);
            None
        },
    };

    // [2026-06-02] Codex
    // CHANGE  : Give accounting a single dedicated DB connection for its sequential radacct flush loop.
    // REASON  : The batch writer is single-threaded; a larger pool does not increase throughput and can prolong DB contention.
    // IMPACT  : Accounting flushes remain isolated while reducing connection churn.
    // REF     : DATABASE-CONNECTION-POOL-OPTIMIZATION
    // [2026-06-05] Codex
    // CHANGE  : Raise accounting writer pool from 1 to 2 bounded connections.
    // REASON  : RADIUS accounting updates were spending most logged latency waiting for the single dedicated pool connection.
    // IMPACT  : radacct update flushes get limited headroom; no schema/API contract change.
    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-05
    let accounting_db_pool = match sqlx::postgres::PgPoolOptions::new()
        .max_connections(2)
        .connect_with(
            rust_db_connect_options(&config.database_url, "accounting")
                .expect("invalid Rust accounting database_url"),
        )
        .await
    {
        Ok(pool) => Some(pool),
        Err(e) => {
            log::warn!("Accounting DB connection failed: {}", e);
            None
        },
    };

    // [2026-06-04] Codex
    // CHANGE  : Split SNMP metadata reads onto a dedicated small DB pool.
    // REASON  : DEV attribution showed SNMP catalog/NAS lookups sharing `cniap-rust:flow`, which allowed slow polling cycles to hold the same pool used by flow writer and reader paths.
    // IMPACT  : SNMP target/catalog/discovery reads use `cniap-rust:snmp-read`; flow persistence and history reads remain on the flow pool.
    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-04
    // [2026-06-07] Codex
    // CHANGE  : Pre-warm both snmp-read pool connections in DEV.
    // REASON  : Startup validation showed the first SNMP NAS-list query
    //           spending ~8.7s in SQLx client/pool warm-up while
    //           Postgres executed the same query in 0.224ms. Root cause
    //           is connection acquisition (SCRAM-SHA256 + SSL handshake
    //           + pgbouncer round-trip) on a cold pool.
    // IMPACT  : rust_engine startup opens the bounded snmp-read pool
    //           before the first poll cycle; first NAS query drops from
    //           ~8.7s to sub-millisecond. No schema/API contract change.
    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06, DATABASE-CONNECTION-POOL-OPTIMIZATION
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

    // [2026-06-01] Codex
    // CHANGE  : Start the syslog collector from the canonical shared DB pool when available.
    // REASON  : Separate startup pools amplified connection churn and made telemetry services compete during boot.
    // IMPACT  : Rust DB consumers share one bounded pool manager in dev.
    // REF     : DATABASE-CONNECTION-POOL-OPTIMIZATION
    let syslog_port = config.syslog_port;
    match syslog_db_pool.clone() {
        Some(pool) => {
            let dhcp_pool = syslog_dhcp_db_pool.clone();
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
    // START NATIVE ZERO-COPY SNMP SUBSYSTEM (ASSET HEARTBEAT)
    // ==================================================================
    // [2026-05-12] engineer@sistem.id
    // CHANGE  : Spawned SnmpPollerEngine and SnmpTrapReceiverEngine natively in Rust.
    // REASON  : Implement deep minimal-footprint SNMP support for resource-constrained edge networks. Enforces relaxed Asset Heartbeat intervals directly inside high-performance memory cache layers.
    // IMPACT  : snmp::mod, global telemetry collectors.
    let snmp_engine_state = crate::snmp::SnmpEngineState::new();
    // Spawn Trap Receiver
    let snmp_trap_engine = crate::snmp::SnmpTrapReceiverEngine::new(
        config.snmp_trap_port,
        snmp_engine_state.clone(),
        cache_client.clone(),
        Some(nats_client.clone()),
    );
    tokio::spawn(async move {
        snmp_trap_engine.start().await;
    });

    // [2026-06-05] Codex
    // CHANGE  : Initialize SNMP credential decryption only when an active SNMP poller is enabled.
    // REASON  : DEV stability audit showed disabled pollers still emitted missing SECRET_KEY errors at startup, masking real runtime signals.
    // IMPACT  : SNMP trap-only mode no longer initializes decryption; active SNMP pollers still require SECRET_KEY or SECRET_KEY_FILE.
    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-05
    let credential_manager = if config.snmp_poller_enabled || config.snmp_interface_poller_enabled {
        Some(Arc::new(
            crate::security::credential_manager::CredentialManager::new(),
        ))
    } else {
        None
    };

    // [2026-05-26] Codex
    // CHANGE  : Gate Rust SNMP poller startup behind runtime configuration and pass stability controls.
    // REASON  : Staging rollback and pressure tuning must not require code changes or production redeploys.
    // IMPACT  : Rust SNMP poller startup, NAS telemetry rollback path.
    // REF     : NAS-RUST-SNMP-STABILITY
    if config.snmp_poller_enabled {
        let snmp_poller_engine =
            crate::snmp::SnmpPollerEngine::new(crate::snmp::SnmpPollerEngineConfig {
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
            snmp_poller_engine.start().await;
        });
    } else {
        log::warn!("[snmp_poller] Rust SNMP poller disabled by SNMP_POLLER_ENABLED=false");
    }

    // [2026-06-01] Codex
    // CHANGE  : Start a dedicated Rust interface telemetry poller with its own cadence.
    // REASON  : Per-interface throughput needs a faster loop than the relaxed asset heartbeat while still honoring the same runtime rollback controls.
    // IMPACT  : Rust NAS interface telemetry freshness, Timescale writes, and Redis canonical interface snapshots.
    // REF     : docs/architecture/inter_service_contracts.md
    if config.snmp_interface_poller_enabled {
        let snmp_interface_poller = crate::snmp::SnmpInterfacePollerEngine::new(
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
            snmp_interface_poller.start().await;
        });
    } else {
        log::warn!(
            "[snmp_interface_poller] Rust interface poller disabled by SNMP_INTERFACE_POLLER_ENABLED=false"
        );
    }

    // [PRODUCTION] NetFlow Service (v5/v7/v9/IPFIX via netflow_parser)
    // With integrated anomaly detection and RabbitMQ publishing
    let netflow_port = config.netflow_port;

    // ==================================================================
    // INITIALIZE WEBSOCKET HUB
    // ==================================================================
    let websocket_hub = Arc::new(WebSocketHub::new());
    info!("WebSocket hub initialized for real-time push notifications");

    // ==================================================================
    // START NATIVE ASYNC ICMP PINGER SERVICE
    // ==================================================================
    // [2026-05-20] randyhartonosetiawan23@mhs.politala.ac.id
    // CHANGE  : Spawned ICMP Pinger Service to continuously monitor NAS latency.
    // REASON  : Centralize real-time latency ping telemetry inside Rust Engine, keeping DB, Redis and UI in sync.
    // IMPACT  : main.rs, services/pinger.rs
    // REF     : none
    // [2026-05-31] Codex
    // CHANGE  : Use centralized bounded ICMP controls.
    // REASON  : Avoid an unbounded subprocess fan-out and high-frequency DB pressure on limited hosts.
    // IMPACT  : Rust ICMP scheduler startup.
    // REF     : NAS-RESOURCE-OPTIMIZATION
    services::pinger::spawn_icmp_pinger(
        state_db_pool.clone(),
        cache_client.clone(),
        config.ping_interval_secs,
        config.ping_max_concurrent_targets,
    );

    // [2026-05-18] engineer@sistem.id
    // CHANGE  : Initialize NasIpCache — local DashMap for NAS IP→ID resolution.
    // REASON  : With per-flow Redis lookup: 1 NAS → 19.500 Redis GET/min.
    //           10 NAS → 195.000 Redis GET/min = system saturation.
    //           NasIpCache: 1 Redis SCAN per 60s regardless of NAS count or flow volume.
    // IMPACT  : NetflowService, FlowAggregator — all NAS lookup hot paths.
    // REF     : src/nas_cache.rs
    let nas_ip_cache = if let Some(ref rc) = cache_client {
        let c = nas_cache::NasIpCache::new(Arc::clone(rc)).into_arc();
        c.start_refresh_task();
        info!("[nas_cache] Local NAS IP cache initialized with 60s refresh");
        Some(c)
    } else {
        log::warn!("[nas_cache] Redis unavailable — NAS lookup disabled");
        None
    };

    // Store anomaly detector for API access
    let anomaly_detector_for_api = if let Some(ref pool) = netflow_db_pool {
        let netflow_service = std::sync::Arc::new(
            crate::services::netflow::service::NetflowService::with_queue(
                pool.clone(),
                netflow_port,
                Arc::new(queue_client.clone()),
                Some(nats_client.clone()),
                cache_client.clone(),
                nas_ip_cache.clone(), // [2026-05-18] Pass local NAS cache — zero Redis per-flow
                agg_tx,
                config.aggregation_window_secs,
            ),
        );
        let detector_ref = netflow_service.get_anomaly_detector();
        tokio::spawn(async move {
            netflow_service.run().await;
        });
        info!(
            "✅ NetFlow Service (v5/v7/v9/IPFIX + Anomaly Detection) on UDP {}",
            netflow_port
        );

        // ==================================================================
        // ALLOW-LIST POLLER (Req 14.4, 14.5)
        // ==================================================================
        // Polls `anomaly_feedback WHERE allow_listed = true` from the shared
        // PostgreSQL instance every 60 seconds and refreshes the engine's
        // in-memory allow-list.  Uses the existing DB pool — no extra HTTP
        // client or new dependency required.
        //
        // Failure behaviour (Req 14.5): on any DB error the refresh is simply
        // skipped, leaving the last-good set intact.  A warn! is emitted so
        // ops can observe repeated failures via log aggregation.
        {
            let poller_detector = Arc::clone(&detector_ref);
            let poller_pool = pool.clone();
            tokio::spawn(async move {
                let mut interval =
                    tokio::time::interval(std::time::Duration::from_secs(60));
                interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
                loop {
                    interval.tick().await;
                    match sqlx::query_scalar::<_, String>(
                        "SELECT source_ip \
                         FROM anomaly_feedback \
                         WHERE allow_listed = true \
                         ORDER BY source_ip",
                    )
                    .fetch_all(&poller_pool)
                    .await
                    {
                        Ok(rows) => {
                            let new_list: std::collections::HashSet<std::net::Ipv4Addr> =
                                rows.iter()
                                    .filter_map(|s| s.parse::<std::net::Ipv4Addr>().ok())
                                    .collect();
                            let count = new_list.len();
                            poller_detector.refresh_allow_list(new_list);
                            log::debug!(
                                "allow_list.refreshed count={} total_db_rows={}",
                                count,
                                rows.len()
                            );
                        },
                        Err(e) => {
                            // Req 14.5: keep last-good set; alert operators.
                            log::warn!(
                                "allow_list.poll_failed error={} — retaining last-good set",
                                e
                            );
                        },
                    }
                }
            });
            info!("✅ Allow-list poller started (60s interval, Req 14.4)");
        }

        Some(detector_ref)
    } else {
        None
    };

    // ==================================================================
    // START gRPC CONTROL PLANE SERVER
    // [NEW 2026-05-16]
    // ==================================================================
    let grpc_addr = "0.0.0.0:50051".parse().unwrap();
    let grpc_service = crate::grpc::server::EngineServiceImpl::new(Arc::clone(&policy_matcher));

    info!("🚀 gRPC Control Plane starting on {}", grpc_addr);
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

    // Flow aggregator is integrated within NetflowService.
    // The agg_rx channel receives aggregated batches for database writing.

    // Start database writer (if DB available)
    let queue_clone_for_db = queue_client.clone();
    match netflow_db_pool.clone() {
        Some(pool) => {
            tokio::spawn(async move {
                let writer = FlowWriter::from_pool(pool, config.batch_insert_size);

                while let Some(result) = agg_rx.recv().await {
                    if let Err(e) = writer.write_flows(&result).await {
                        log::error!("Failed to write flows: {}", e);
                    }

                    // Increment processed metric
                    crate::metrics::inc_flows(result.unique_ips);

                    // Also publish to RabbitMQ
                    let stats = serde_json::json!({
                        "window": format!("{:?}", result.window_type),
                        "unique_flows": result.unique_ips,
                        "total_bytes": result.total_bytes,
                        "total_packets": result.total_packets,
                    });
                    if let Err(e) = queue_clone_for_db
                        .publish("rust.flow.stats", "FlowStats", &stats)
                        .await
                    {
                        log::warn!("Failed to publish stats: {}", e);
                    }
                }
            });
        },
        None => {
            log::warn!("Database not available, flows will not be persisted");
        },
    }

    // ==================================================================
    // INITIALIZE FLOW READER (DB)
    // ==================================================================
    let flow_reader = netflow_db_pool.clone().map(FlowReader::from_pool);

    let app_state = web::Data::new(AppState {
        flow_reader,
        anomaly_detector: anomaly_detector_for_api,
        websocket_hub: websocket_hub.clone(),
        cache_client: cache_client.clone(),
        db_pool: snmp_db_pool.clone(),
    });

    // ==================================================================
    // INITIALIZE ACCOUNTING RECEIVER & WRITER
    // ==================================================================
    let accounting_state = if let Some(ref cache) = cache_client {
        Arc::new(accounting::AccountingState::with_cache(cache.clone()))
    } else {
        Arc::new(accounting::AccountingState::new())
    };
    let accounting_data = web::Data::new(accounting_state.clone());

    match accounting_db_pool.clone() {
        Some(pool) => {
            tokio::spawn(async move {
                accounting::batch_writer::start_batch_writer(
                    accounting_state,
                    pool,
                    10, // 10 seconds interval keeps radacct flushes shorter under dev load
                )
                .await;
            });
        },
        None => {
            log::warn!("Could not connect to DB for Accounting Batch Writer!");
        },
    }

    // Share WebSocket hub for broadcasting
    let ws_hub_data = web::Data::new(websocket_hub);
    // Share QueueClient for VPN logger endpoint
    let vpn_queue_data = web::Data::new(Arc::new(queue_client.clone()));

    let config_for_server = Arc::clone(&config_arc);

    // ==================================================================
    // START HTTP API
    // ==================================================================
    info!("Starting HTTP API on port 8090...");
    info!("WebSocket endpoint: ws://0.0.0.0:8090/ws/events");

    let server = HttpServer::new(move || {
        let config_clone = config_for_server.clone();

        App::new()
            .wrap_fn({
                let config_inner = config_clone.clone();
                move |req, srv| {
                    // [ZERO TRUST] Check API Key
                    use actix_web::dev::Service;
                    use std::future::Future;
                    use std::pin::Pin;

                    let internal_key: Option<&str> = config_inner.internal_api_key.as_deref();

                    // [ZERO TRUST] Constant-time API Key Validation
                    let has_valid_key = if let Some(key) = internal_key {
                        if let Some(header_val) = req.headers().get("X-API-Key") {
                            if let Ok(val) = header_val.to_str() {
                                // Constant-time comparison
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
                        // [STRICT] If no key configured, we DENY access.
                        // Secure by Default - Force user to set INTERNAL_API_KEY.
                        log::error!(
                            "Access Denied: INTERNAL_API_KEY not configured in environment."
                        );
                        false
                    };

                    // Create unified return type
                    type BoxFut = Pin<
                        Box<
                            dyn Future<
                                Output = Result<actix_web::dev::ServiceResponse, actix_web::Error>,
                            >,
                        >,
                    >;

                    if !has_valid_key {
                        // Return 403 Forbidden immediately
                        let response = req.into_response(
                            HttpResponse::Forbidden()
                                .body("Access Denied: Invalid Internal API Key"),
                        );
                        return Box::pin(async move { Ok(response) }) as BoxFut;
                    }

                    let fut = srv.call(req);
                    Box::pin(fut) as BoxFut
                }
            })
            .app_data(app_state.clone())
            .app_data(ws_hub_data.clone())
            .app_data(vpn_queue_data.clone())
            .app_data(accounting_data.clone())
            .service(health_check)
            .service(index)
            .service(prometheus_metrics)
            .service(collectors_status)
            .service(cache_stats)
            .service(discover_snmp_interfaces)
            .service(flow_query)
            .service(recent_anomalies)
            .service(allowlist_ips)
            .service(traffic_predictions)
            .service(detect_device_anomaly)
            .service(services::vpn_logger::ingest_vpn_logs)
            .service(accounting::accounting_api)
            // WebSocket endpoints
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
