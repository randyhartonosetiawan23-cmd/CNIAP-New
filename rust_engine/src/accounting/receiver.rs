use actix_web::{HttpResponse, Responder, post, web};
use dashmap::DashMap;
use serde::{Deserialize, Serialize};
use std::sync::Arc;

/// RADIUS Accounting Payload formatted strictly by FreeRADIUS `rlm_rest`
#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct RadiusAccountingRequest {
    pub session_id: String,
    pub username: String,
    pub status_type: String, // "Start", "Stop", "Interim-Update"
    pub input_octets: u64,
    pub output_octets: u64,
    #[serde(default)]
    pub input_gigawords: u64,
    #[serde(default)]
    pub output_gigawords: u64,
    pub nas_ip: String,
    pub framed_ip: String,
    pub session_time: u64,
}

/// Shared State for buffering accounting requests before database flush
pub struct AccountingState {
    // Maps session_id -> latest request
    pub buffer: DashMap<String, RadiusAccountingRequest>,
    pub cache_client: Option<Arc<crate::cache::CacheClient>>,
}

impl AccountingState {
    pub fn new() -> Self {
        Self {
            buffer: DashMap::new(),
            cache_client: None,
        }
    }

    pub fn with_cache(cache_client: Arc<crate::cache::CacheClient>) -> Self {
        Self {
            buffer: DashMap::new(),
            cache_client: Some(cache_client),
        }
    }
}

// [2026-05-07] AI-ASSISTANT
// CHANGE  : Accept raw bytes instead of web::Json<T> to bypass Content-Type enforcement
// REASON  : FreeRADIUS rlm_rest with body='none' sends raw JSON without a Content-Type
//           header. Actix-web's web::Json extractor strictly requires Content-Type:
//           application/json and rejects with 400 "Content type error" when absent.
//           Using web::Bytes + manual serde_json::from_slice bypasses this restriction
//           while maintaining full JSON deserialization and strict field validation.
// IMPACT  : accounting/receiver.rs, FreeRADIUS -> Rust Engine accounting pipeline
// REF     : https://actix.rs/docs/extractors/

/// High-throughput endpoint optimized for receiving FreeRADIUS JSON payload.
/// Accepts raw bytes to bypass Content-Type enforcement, since FreeRADIUS rlm_rest
/// with body='none' does not set Content-Type: application/json.
#[post("/api/v1/radius/accounting")]
pub async fn accounting_api(
    body: web::Bytes,
    state: web::Data<Arc<AccountingState>>,
) -> impl Responder {
    let payload: RadiusAccountingRequest = match serde_json::from_slice(&body) {
        Ok(p) => p,
        Err(e) => {
            log::warn!("[accounting] Failed to deserialize payload: {}", e);
            return HttpResponse::BadRequest()
                .content_type("application/json")
                .body(format!("{{\"error\": \"Invalid JSON: {}\"}}", e));
        },
    };

    // Insert/Update into the lock-free buffer
    // The batch_writer will drain this periodically
    state
        .buffer
        .insert(payload.session_id.clone(), payload.clone());

    // [REAL-TIME TELEMETRY] Update active sessions in Redis
    if let Some(ref cache) = state.cache_client {
        let nas_ip = payload.nas_ip.clone();
        let status_type = payload.status_type.clone();
        let cache_clone = cache.clone();

        tokio::spawn(async move {
            // 1. Get NAS ID from reverse lookup
            let lookup_key = format!("nas:lookup:ip:{}", nas_ip);
            match cache_clone.get::<String>(&lookup_key).await {
                Ok(Some(nas_id_str)) => {
                    let state_key = format!("telemetry:nas:{}:state", nas_id_str);

                    // 2. Adjust counter based on status
                    let delta = match status_type.to_lowercase().as_str() {
                        "start" => 1,
                        "stop" | "accounting-off" => -1,
                        _ => 0, // Interim-Update doesn't change session count
                    };

                    if delta != 0 {
                        let _ = cache_clone
                            .hincrby(&state_key, "active_sessions", delta)
                            .await;
                        // Ensure we don't go below 0 due to out-of-order packets or restarts
                        // (Optional: can add a check or just let it be,
                        // the poller will eventually sync from DB/SNMP)
                    }

                    // 3. Update last_seen timestamp
                    let now = chrono::Utc::now().to_rfc3339();
                    let _ = cache_clone.hset(&state_key, "last_seen", &now).await;
                },
                _ => {
                    log::debug!("[accounting] No NAS ID found for IP: {}", nas_ip);
                },
            }
        });
    }

    // Return 200 OK — FreeRADIUS rlm_rest with force_to='plain' will store the body
    // in reply:REST-HTTP-Body and return 'ok/updated' for any 2xx response.
    HttpResponse::Ok()
        .content_type("application/json")
        .body("{\"status\":\"received\"}")
}
