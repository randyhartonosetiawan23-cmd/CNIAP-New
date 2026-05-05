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

/// High-throughput endpoint optimized for receiving FreeRADIUS JSON payload
#[post("/api/v1/radius/accounting")]
pub async fn accounting_api(
    req: web::Json<RadiusAccountingRequest>,
    state: web::Data<Arc<AccountingState>>,
) -> impl Responder {
    let payload = req.into_inner();
    
    // Insert/Update into the lock-free buffer
    // The batch_writer will drain this periodically
    state.buffer.insert(payload.session_id.clone(), payload);

    // Return 200 OK immediately so FreeRADIUS does not block
    HttpResponse::Ok().json(serde_json::json!({"status": "received"}))
}
