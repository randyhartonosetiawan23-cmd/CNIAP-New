use actix_web::{HttpResponse, Responder, post, web};
use dashmap::DashMap;
use serde::{Deserialize, Serialize};
use std::sync::Arc;

// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Additive ADR-0004 payload-v1 fields on RadiusAccountingRequest
//               (schema_version, acct_unique_id, event_timestamp, acct_delay_time,
//               nas_identifier, calling_station_id, called_station_id); buffer entries
//               wrapped in BufferedAccounting{request, attempts}; receiver-side
//               newest-wins merge keyed by canonical correlation key.
// REASON      : Canonical session identity must survive the hop into the batch writer.
//               Buffering by Acct-Session-Id alone allowed cross-NAS/generation
//               overwrites; unguarded inserts let out-of-order packets regress newer
//               counters; failed flushes previously lost records because attempts were
//               not tracked (ADR-0004 Fase 2).
// RISK        : Low. New fields are optional (serde default), so legacy FreeRADIUS V0
//               payloads keep deserializing unchanged. Merge guard only drops packets
//               whose session_time regresses versus buffered state.
// MITIGATION  : Revert this file to restore previous buffering semantics; runtime keeps
//               old binary until next image rebuild.
// TESTING     : cargo test accounting::receiver::tests; contract matrix covered in
//               backend Fase 3 tests; live Interim observation after rollout.
// APPROVAL    : Randy Hartono Setiawan
// REF         : docs/adr/0004-radius-session-identity-accounting-v2.md
// ============================================================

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
    /// ADR-0004 payload schema marker: absent/null = V0, Some(1) = enriched identity set.
    #[serde(default)]
    pub schema_version: Option<u8>,
    /// FreeRADIUS `Acct-Unique-Session-Id`; canonical correlation when present/non-empty.
    #[serde(default)]
    pub acct_unique_id: Option<String>,
    /// RADIUS `Event-Timestamp` expansion; informational ordering hint.
    #[serde(default)]
    pub event_timestamp: Option<String>,
    /// RADIUS `Acct-Delay-Time`; seconds the NAS held the packet before sending.
    #[serde(default)]
    pub acct_delay_time: u64,
    /// RADIUS `NAS-Identifier`; empty string from rlm_rest defaults is treated as absent.
    #[serde(default)]
    pub nas_identifier: Option<String>,
    #[serde(default)]
    pub calling_station_id: Option<String>,
    #[serde(default)]
    pub called_station_id: Option<String>,
}

impl RadiusAccountingRequest {
    /// Canonical unique id when the payload carries a usable one (ADR-0004).
    pub fn effective_unique_id(&self) -> Option<&str> {
        match &self.acct_unique_id {
            Some(id) if !id.trim().is_empty() => Some(id.as_str()),
            _ => None,
        }
    }

    /// Buffer correlation key: unique-id first, legacy session-id fallback (V0 payloads).
    pub fn correlation_key(&self) -> String {
        self.effective_unique_id()
            .map(str::to_owned)
            .unwrap_or_else(|| self.session_id.clone())
    }
}

/// Buffered accounting entry with bounded-retry bookkeeping for zero-row flushes.
#[derive(Debug, Clone)]
pub struct BufferedAccounting {
    pub request: RadiusAccountingRequest,
    pub attempts: u32,
}

/// Shared State for buffering accounting requests before database flush
pub struct AccountingState {
    // Maps canonical correlation key -> latest buffered record
    pub buffer: DashMap<String, BufferedAccounting>,
}

impl AccountingState {
    pub fn new() -> Self {
        Self {
            buffer: DashMap::new(),
        }
    }
}

impl Default for AccountingState {
    fn default() -> Self {
        Self::new()
    }
}

impl AccountingState {
    /// ADR-0004 newest-wins upsert shared by the HTTP receiver and the writer requeue
    /// path: equal-or-fresher progress replaces buffered state (and resets retry
    /// bookkeeping); regressed packets are dropped so counters stay monotonic.
    pub fn upsert_newest_wins(&self, request: RadiusAccountingRequest, attempts: u32) {
        let key = request.correlation_key();
        match self.buffer.get_mut(&key) {
            Some(mut existing) => {
                if request.session_time >= existing.request.session_time {
                    *existing = BufferedAccounting { request, attempts };
                }
            },
            None => {
                self.buffer
                    .insert(key, BufferedAccounting { request, attempts });
            },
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

    // Insert/merge into the lock-free buffer under the ADR-0004 newest-wins guard.
    // The batch_writer drains this periodically and owns retry bookkeeping.
    state.upsert_newest_wins(payload, 0);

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

#[cfg(test)]
mod tests {
    use super::*;

    fn base_request(session_id: &str, session_time: u64) -> RadiusAccountingRequest {
        RadiusAccountingRequest {
            session_id: session_id.to_string(),
            username: "user@example.com".to_string(),
            status_type: "Interim-Update".to_string(),
            input_octets: 100,
            output_octets: 200,
            input_gigawords: 0,
            output_gigawords: 0,
            nas_ip: "10.0.0.1".to_string(),
            framed_ip: "10.0.0.9".to_string(),
            session_time,
            schema_version: None,
            acct_unique_id: None,
            event_timestamp: None,
            acct_delay_time: 0,
            nas_identifier: None,
            calling_station_id: None,
            called_station_id: None,
        }
    }

    #[test]
    fn v0_payload_falls_back_to_session_id_key() {
        let req = base_request("sess-1", 10);
        assert_eq!(req.effective_unique_id(), None);
        assert_eq!(req.correlation_key(), "sess-1");
    }

    #[test]
    fn v1_payload_prefers_unique_id_and_ignores_empty_marker() {
        let mut req = base_request("sess-1", 10);
        req.acct_unique_id = Some(String::new());
        assert_eq!(req.effective_unique_id(), None);

        req.acct_unique_id = Some("abc123".to_string());
        req.schema_version = Some(1);
        assert_eq!(req.effective_unique_id(), Some("abc123"));
        assert_eq!(req.correlation_key(), "abc123");
    }

    #[test]
    fn deserializes_legacy_v0_body_without_new_fields() {
        let raw = br#"{"session_id":"s","username":"u","status_type":"Interim-Update","input_octets":1,"output_octets":2,"nas_ip":"10.0.0.1","framed_ip":"10.0.0.9","session_time":5}"#;
        let parsed: RadiusAccountingRequest = serde_json::from_slice(raw).expect("v0 must parse");
        assert_eq!(parsed.schema_version, None);
        assert_eq!(parsed.acct_delay_time, 0);
        assert_eq!(parsed.correlation_key(), "s");
    }

    #[test]
    fn deserializes_enriched_v1_body() {
        let raw = br#"{"schema_version":1,"session_id":"s","username":"u","status_type":"Interim-Update","input_octets":1,"output_octets":2,"input_gigawords":0,"output_gigawords":0,"nas_ip":"10.0.0.1","framed_ip":"10.0.0.9","session_time":5,"acct_unique_id":"uid","event_timestamp":"","acct_delay_time":3,"nas_identifier":"nas1","calling_station_id":"AA-BB","called_station_id":"CC-DD"}"#;
        let parsed: RadiusAccountingRequest = serde_json::from_slice(raw).expect("v1 must parse");
        assert_eq!(parsed.schema_version, Some(1));
        assert_eq!(parsed.effective_unique_id(), Some("uid"));
        assert_eq!(parsed.acct_delay_time, 3);
    }

    #[test]
    fn newest_wins_upsert_accepts_equal_and_newer_only() {
        let state = AccountingState::new();
        let older = base_request("s", 10);
        let newer = base_request("s", 20);

        state.upsert_newest_wins(older.clone(), 0);
        assert_eq!(state.buffer.get("s").unwrap().request.session_time, 10);

        // Stale arrival must not regress the buffered counters.
        state.upsert_newest_wins(base_request("s", 5), 0);
        assert_eq!(state.buffer.get("s").unwrap().request.session_time, 10);

        // Fresher arrival replaces and resets retry bookkeeping.
        state.upsert_newest_wins(newer, 2);
        let buffered = state.buffer.get("s").unwrap();
        assert_eq!(buffered.request.session_time, 20);
        assert_eq!(buffered.attempts, 2);

        // Distinct correlation keys never collide (unique-id vs session-id fallback).
        let mut unique = base_request("sess-x", 30);
        unique.acct_unique_id = Some("uid-x".to_string());
        state.upsert_newest_wins(unique, 0);
        assert!(state.buffer.contains_key("uid-x"));
        assert!(state.buffer.contains_key("s"));
    }
}
