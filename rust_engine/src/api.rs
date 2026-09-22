use actix_web::{HttpResponse, Responder, get, post, web};
use chrono::Timelike;
use serde_json::json;
use std::sync::Arc;

// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Preserve the legacy collector-status route as a compatibility alias.
// REASON      : Existing FastAPI and diagnostic consumers request
//               /api/v1/collectors/status while the canonical Rust route is
//               /api/v1/collectors.
// RISK        : Two internal paths expose the same collector-status payload.
// MITIGATION  : Both handlers share one response builder and remain protected
//               by the existing internal API-key middleware.
// TESTING     : Required: route compatibility test, cargo test, clippy, fmt.
// APPROVAL    : Pending repository review.
// REF         : CNIAP-COLLECTOR-ROUTE-COMPAT-2026-08-29
// ============================================================

// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-11] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Read two full seasonal periods for traffic predictions.
// REASON      : Holt-Winters requires at least 48 hourly samples for its
//               configured 24-hour season, while the endpoint requested 24.
// RISK        : A wider history query can increase load if no hourly CAGG is
//               available.
// MITIGATION  : FlowReader prefers verified hourly projections and retains the
//               bounded raw fallback when projections are unavailable.
// TESTING     : Two-season prediction regression and Rust cargo validation.
// APPROVAL    : Pending repository review and rollout approval.
// REF         : AI-PREDICTION-HISTORY-2026-09-11
// ============================================================

const VERSION: &str = "0.9.0";
const SERVICE_NAME: &str = "rust_engine";

#[allow(dead_code)]
pub struct AppState {
    pub flow_reader: Option<crate::db::FlowReader>,
    pub anomaly_detector: Option<Arc<crate::anomaly::FlowAnomalyDetector>>,
    pub websocket_hub: Arc<crate::websocket::WebSocketHub>,
    pub cache_client: Option<Arc<crate::cache::CacheClient>>,
    pub db_pool: Option<sqlx::PgPool>,
}

#[get("/health")]
pub async fn health_check() -> impl Responder {
    let last_write =
        crate::metrics::LAST_FLOW_WRITE_TIME.load(std::sync::atomic::Ordering::Relaxed);
    let age_secs = crate::metrics::seconds_since_last_flow_write();
    HttpResponse::Ok().json(json!({
        "status": "healthy",
        "service": SERVICE_NAME,
        "version": VERSION,
        "role": "data_plane_stream_processor",
        "flow_telemetry": {
            "last_flow_write_time": last_write,
            "last_flow_write_age_seconds": age_secs,
            "flow_data_fresh": age_secs.is_some_and(|s| s < 600)
        }
    }))
}

#[get("/")]
pub async fn index() -> impl Responder {
    HttpResponse::Ok().json(json!({
        "service": "CNIAP Enterprise High-Performance Engine",
        "version": VERSION,
        "role": "Data Plane Stream Processor",
        "capabilities": [
            "netflow",
            "sflow",
            "ipfix",
            "anomaly_detection",
            "traffic_prediction",
            "radius_accounting",
            "snmp_polling",
            "snmp_traps",
            "websocket_push"
        ]
    }))
}

fn collector_status_response() -> HttpResponse {
    let running = crate::metrics::is_collector_running();
    let flows = crate::metrics::PACKETS_RECEIVED.load(std::sync::atomic::Ordering::Relaxed);

    HttpResponse::Ok().json(json!({
        "collectors": {
            "netflow": running,
            "sflow": running,
            "ipfix": running,
            "syslog": running,
            "snmp_trap": running
        },
        "total_flows_ingested": flows,
        "status": if running { "active" } else { "idle" }
    }))
}

#[get("/api/v1/collectors")]
pub async fn collectors_status() -> impl Responder {
    collector_status_response()
}

#[get("/api/v1/collectors/status")]
pub async fn collectors_status_legacy() -> impl Responder {
    collector_status_response()
}

#[get("/api/v1/cache/stats")]
pub async fn cache_stats(_guard: crate::security::ApiKeyGuard) -> impl Responder {
    let hits = crate::metrics::CACHE_HITS.load(std::sync::atomic::Ordering::Relaxed);
    let misses = crate::metrics::CACHE_MISSES.load(std::sync::atomic::Ordering::Relaxed);
    let collector_running = crate::metrics::is_collector_running();

    HttpResponse::Ok().json(json!({
        "mac_cache": { "hits": hits, "misses": misses },
        "session_cache": { "active_sessions": 0 },
        "collector": { "running": collector_running }
    }))
}

#[post("/api/v1/snmp/nas/{nas_id}/interfaces/discover")]
pub async fn discover_snmp_interfaces(
    path: web::Path<i32>,
    data: web::Data<AppState>,
    _guard: crate::security::ApiKeyGuard,
) -> impl Responder {
    let nas_id = path.into_inner();
    let Some(pool) = &data.db_pool else {
        return HttpResponse::ServiceUnavailable().json(json!({
            "nas_id": nas_id, "interfaces": [], "error": "database_unavailable"
        }));
    };

    match crate::snmp::discover_interfaces(pool, nas_id).await {
        Ok(interfaces) => HttpResponse::Ok().json(json!({
            "nas_id": nas_id, "interfaces": interfaces, "error": null
        })),
        Err(error) => {
            crate::metrics::inc_snmp_poll_errors();
            HttpResponse::BadGateway().json(json!({
                "nas_id": nas_id, "interfaces": [], "error": error
            }))
        },
    }
}

#[get("/api/v1/flows")]
pub async fn flow_query(data: web::Data<AppState>) -> impl Responder {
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
        let flows_received =
            crate::metrics::PACKETS_RECEIVED.load(std::sync::atomic::Ordering::Relaxed);
        HttpResponse::Ok().json(json!({
            "status": "offline",
            "total_flows_ingested": flows_received,
            "recent_flows": [],
            "message": "Flow reader not initialized. Enable TimescaleDB connection."
        }))
    }
}

#[get("/api/v1/anomalies/allowlist")]
pub async fn allowlist_ips(
    data: web::Data<AppState>,
    _guard: crate::security::ApiKeyGuard,
) -> impl Responder {
    let Some(pool) = &data.db_pool else {
        return HttpResponse::Ok().json(json!({
            "allow_listed_ips": [], "source": "db_unavailable"
        }));
    };

    match sqlx::query_scalar::<_, String>(
        "SELECT source_ip FROM anomaly_feedback WHERE allow_listed = true ORDER BY source_ip",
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
                "allow_listed_ips": [], "error": "db_query_failed"
            }))
        },
    }
}

#[get("/api/v1/anomalies/recent")]
pub async fn recent_anomalies(data: web::Data<AppState>) -> impl Responder {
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

#[get("/metrics")]
pub async fn prometheus_metrics() -> impl Responder {
    let snapshot = crate::metrics::get_metrics_snapshot();
    HttpResponse::Ok()
        .content_type("text/plain; charset=utf-8")
        .body(snapshot.to_prometheus())
}

#[get("/api/v1/predictions")]
pub async fn traffic_predictions(data: web::Data<AppState>) -> impl Responder {
    use crate::prediction::{
        PredictionService, TRAFFIC_PREDICTION_HISTORY_HOURS, TRAFFIC_PREDICTION_PERIOD,
    };

    let current_flows =
        crate::metrics::PACKETS_RECEIVED.load(std::sync::atomic::Ordering::Relaxed) as f64;
    let current_hour = chrono::Utc::now().hour();

    let mut predictions = Vec::new();
    let model_type;

    if let Some(reader) = &data.flow_reader {
        model_type = "holt_winters_real";
        let history = match reader
            .get_hourly_traffic_stats(TRAFFIC_PREDICTION_HISTORY_HOURS)
            .await
        {
            Ok(h) => h.into_iter().map(|(_, bytes)| bytes).collect::<Vec<f64>>(),
            Err(e) => {
                log::error!("Failed to fetch history: {}", e);
                Vec::new()
            },
        };

        if !history.is_empty() {
            let predictor = PredictionService::new(TRAFFIC_PREDICTION_PERIOD);
            let preds = predictor.predict(&history, TRAFFIC_PREDICTION_PERIOD);
            for p in preds {
                let target_hour = ((current_hour as usize) + p.step) % 24;
                predictions.push(json!({
                    "hours_ahead": p.step,
                    "target_hour": target_hour,
                    "predicted_flows": p.value as u64,
                    "confidence": p.confidence
                }));
            }
        }
    } else {
        model_type = "holt_winters_fallback (db_unavailable)";
    }

    if predictions.is_empty() {
        let hourly_factors: [f64; 24] = [
            0.2, 0.15, 0.1, 0.08, 0.1, 0.15, 0.4, 0.7, 0.9, 1.0, 0.95, 0.9, 0.85, 0.9, 0.95, 1.0,
            0.95, 0.85, 0.7, 0.6, 0.5, 0.4, 0.3, 0.25,
        ];
        let base_rate = if current_flows > 0.0 {
            current_flows
        } else {
            10000.0
        };
        for hours_ahead in 0..24 {
            let target_hour = ((current_hour as usize) + hours_ahead) % 24;
            predictions.push(json!({
                "hours_ahead": hours_ahead,
                "target_hour": target_hour,
                "predicted_flows": (base_rate * hourly_factors[target_hour]) as u64,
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

#[get("/api/v1/detect/device/{device_id}")]
pub async fn detect_device_anomaly(
    path: web::Path<i32>,
    data: web::Data<AppState>,
) -> impl Responder {
    use crate::prediction::PredictionService;

    let device_id = path.into_inner();
    if let Some(reader) = &data.flow_reader {
        let mut history = match reader.get_device_metrics_history(device_id, 72).await {
            Ok(h) => h,
            Err(e) => {
                log::error!("DB Error: {}", e);
                return HttpResponse::InternalServerError().json(json!({"error": "db_error"}));
            },
        };

        if history.len() < 48 {
            return HttpResponse::Ok().json(json!({
                "status": "skipped", "reason": "insufficient_data", "data_points": history.len()
            }));
        }

        let actual_current = history.pop().unwrap_or(0.0);
        let predictor = PredictionService::new(24);
        let preds = predictor.predict(&history, 1);

        if let Some(pred) = preds.first() {
            let predicted_val = pred.value;
            let confidence = pred.confidence;
            let upper_bound = predicted_val * 1.5;
            let lower_bound = predicted_val * 0.5;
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

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::{App, body::to_bytes, http::StatusCode, test};

    #[actix_rt::test]
    async fn legacy_collector_status_route_returns_the_canonical_payload() {
        let app = test::init_service(
            App::new()
                .service(collectors_status)
                .service(collectors_status_legacy),
        )
        .await;

        for path in ["/api/v1/collectors", "/api/v1/collectors/status"] {
            let response =
                test::call_service(&app, test::TestRequest::get().uri(path).to_request()).await;

            assert_eq!(response.status(), StatusCode::OK);
            let body = to_bytes(response.into_body()).await.unwrap();
            let payload: serde_json::Value = serde_json::from_slice(&body).unwrap();
            assert!(payload["collectors"].is_object());
            assert!(payload["status"].is_string());
        }
    }
}
