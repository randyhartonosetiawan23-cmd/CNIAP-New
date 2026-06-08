use actix_web::{post, web, HttpResponse, Responder};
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
            // [2026-05-31] Codex
            // CHANGE  : Move RADIUS counters to a dedicated namespaced hash and retain lookup fallback.
            // REASON  : HINCRBY against the shared SNMP JSON key produced WRONGTYPE errors and allowed
            //           accounting activity to overwrite SNMP freshness semantics.
            // IMPACT  : Rust accounting Redis writes and NAS active-session telemetry.
            // REF     : NAS-REDIS-CHANNEL-OWNERSHIP
            let lookup_keys = [
                format!("cniap:nas:lookup:ip:{}", nas_ip),
                format!("nas:lookup:ip:{}", nas_ip),
            ];
            let mut nas_id = None;
            for lookup_key in lookup_keys {
                if let Ok(Some(value)) = cache_clone.get::<String>(&lookup_key).await {
                    nas_id = Some(value);
                    break;
                }
                if let Ok(Some(value)) = cache_clone.get::<i32>(&lookup_key).await {
                    nas_id = Some(value.to_string());
                    break;
                }
            }

            let Some(nas_id) = nas_id else {
                log::debug!("[accounting] No NAS ID found for IP: {}", nas_ip);
                return;
            };
            let state_key = format!("cniap:nas:{{{}}}:radius", nas_id);
            let delta = match status_type.to_lowercase().as_str() {
                "start" => 1,
                "stop" | "accounting-off" => -1,
                _ => 0,
            };

            if delta != 0 {
                if let Err(e) = cache_clone
                    .hincrby(&state_key, "active_sessions", delta)
                    .await
                {
                    log::warn!(
                        "[accounting] Failed to update session count for nas_id={}: {}",
                        nas_id,
                        e
                    );
                }
            }

            let now = chrono::Utc::now().to_rfc3339();
            if let Err(e) = cache_clone.hset(&state_key, "last_seen", &now).await {
                log::warn!(
                    "[accounting] Failed to update RADIUS freshness for nas_id={}: {}",
                    nas_id,
                    e
                );
            }
        });
    }

    // Return 200 OK — FreeRADIUS rlm_rest with force_to='plain' will store the body
    // in reply:REST-HTTP-Body and return 'ok/updated' for any 2xx response.
    HttpResponse::Ok()
        .content_type("application/json")
        .body("{\"status\":\"received\"}")
}
