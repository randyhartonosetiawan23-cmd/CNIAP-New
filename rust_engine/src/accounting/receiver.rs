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
}

impl AccountingState {
    pub fn new() -> Self {
        Self {
            buffer: DashMap::new(),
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

    // [DATE: 2026-07-28] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Stop mutating the backend-owned cniap:nas:<id>:radius aggregate.
    // REASON  : Rust and Backend processed the same accounting signal and double-counted sessions.
    // IMPACT  : Rust still buffers durable accounting; Go->RabbitMQ->Backend owns the NAS projection.
    // REF     : CNIAP-0155

    // Return 200 OK — FreeRADIUS rlm_rest with force_to='plain' will store the body
    // in reply:REST-HTTP-Body and return 'ok/updated' for any 2xx response.
    HttpResponse::Ok()
        .content_type("application/json")
        .body("{\"status\":\"received\"}")
}
