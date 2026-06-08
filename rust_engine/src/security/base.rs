//! # Security Module for Rust Engine
//!
//! Implements Zero Trust principles for cross-engine communication.
//!
//! ## OWASP Integration
//! - A09: Logging all message processing
//! - A08: Software and Data Integrity (message validation)
//!
//! ## Zero Trust Principles
//! - Validate all incoming messages
//! - Never trust message source claims without verification
//! - Rate limiting on incoming requests

use actix_web::{dev::Payload, Error, FromRequest, HttpRequest};
use rustls::server::WebPkiClientVerifier;
use rustls::{RootCertStore, ServerConfig};
use serde::{Deserialize, Serialize};
use std::fs::File;
use std::future::{ready, Ready};
use std::io::BufReader;
use std::path::Path;
use tracing::{info, warn};

fn resolve_cert_path(candidates: &[&'static str]) -> Result<&'static str, String> {
    candidates
        .iter()
        .copied()
        .find(|path| Path::new(path).exists())
        .ok_or_else(|| format!("No certificate file found in candidates: {:?}", candidates))
}

/// Load TLS configuration for Actix-web server (mTLS enabled)
pub fn load_tls_config() -> Result<ServerConfig, String> {
    let cert_path = resolve_cert_path(&[
        "/app/certs/server.crt",
        "/app/certs/rabbitmq/server.crt",
        "certs/server.crt",
        "certs/rabbitmq/server.crt",
    ])?;
    let key_path = resolve_cert_path(&[
        "/app/certs/server.key",
        "/app/certs/rabbitmq/server.key",
        "certs/server.key",
        "certs/rabbitmq/server.key",
    ])?;
    let ca_path = resolve_cert_path(&[
        "/app/certs/ca.crt",
        "/app/certs/rabbitmq/ca.crt",
        "certs/ca.crt",
        "certs/rabbitmq/ca.crt",
    ])?;

    let cert_file = &mut BufReader::new(
        File::open(cert_path)
            .map_err(|e| format!("Failed to open server certificate {}: {}", cert_path, e))?,
    );
    let key_file = &mut BufReader::new(
        File::open(key_path)
            .map_err(|e| format!("Failed to open server key {}: {}", key_path, e))?,
    );
    let ca_file = &mut BufReader::new(
        File::open(ca_path)
            .map_err(|e| format!("Failed to open CA certificate {}: {}", ca_path, e))?,
    );

    // [SECURITY] Load server certificate chain
    let cert_chain = rustls_pemfile::certs(cert_file)
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to load certs: {}", e))?;

    // [SECURITY] Load private key
    let keys = rustls_pemfile::pkcs8_private_keys(key_file)
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to load keys: {}", e))?;

    if keys.is_empty() {
        return Err(format!("No private keys found in {}", key_path));
    }

    // [SECURITY] Configure client certificate verification (mTLS)
    let mut roots = RootCertStore::empty();
    let ca_certs = rustls_pemfile::certs(ca_file)
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to load CA certs: {}", e))?;

    for cert in ca_certs {
        roots
            .add(cert)
            .map_err(|e| format!("Failed to add CA cert to store: {}", e))?;
    }

    let verifier = WebPkiClientVerifier::builder(Arc::new(roots))
        .build()
        .map_err(|e| format!("Failed to build client verifier: {}", e))?;

    ServerConfig::builder()
        .with_client_cert_verifier(verifier)
        .with_single_cert(
            cert_chain,
            rustls::pki_types::PrivateKeyDer::Pkcs8(keys[0].clone_key()),
        )
        .map_err(|e| format!("Failed to create TLS config: {}", e))
}

/// Actix-web extractor for API Key authentication (Zero Trust)
///
/// Usage: Add `_guard: ApiKeyGuard` to protected endpoint handlers
///
/// ```rust
/// use actix_web::{get, Responder};
/// use cniap_engine::security::ApiKeyGuard;
///
/// #[get("/protected")]
/// async fn protected_endpoint(_guard: ApiKeyGuard) -> impl Responder {
///     // Only reached if API key is valid
///     "Access Granted"
/// }
/// ```
pub struct ApiKeyGuard;

impl FromRequest for ApiKeyGuard {
    type Error = Error;
    type Future = Ready<Result<Self, Self::Error>>;

    fn from_request(req: &HttpRequest, _payload: &mut Payload) -> Self::Future {
        // [2026-06-06] Codex
        // CHANGE  : Read the expected API key from Config::global() instead
        //           of std::env::var at request time.
        // REASON  : std::env::var pays a syscall per request and discards
        //           the shared secret-file aware resolution that Config
        //           already performs once at startup.
        // IMPACT  : ApiKeyGuard is now a single field load with no
        //           allocation; the constant-time comparison and 401
        //           response behaviour are preserved.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
        let expected_key = crate::config::Config::global().internal_api_key.as_deref();

        // [2026-06-06] Codex
        // CHANGE  : Read the `x-api-key` header directly from actix's HeaderMap
        //           instead of building a per-request HashMap<String, String>.
        // REASON  : The previous code allocated N header-name lowercase Strings
        //           and N header-value Strings, then built a HashMap with N
        //           entries, just to do a single lookup. Protected endpoints
        //           sit on the hot path; the allocation cost is unnecessary.
        // IMPACT  : 0 allocations on the auth path; behaviour identical
        //           (permissive if expected is None; constant-time XOR compare
        //           otherwise).
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
        if check_api_key_header(req.headers(), expected_key.as_deref()) {
            ready(Ok(ApiKeyGuard))
        } else {
            warn!("[security] Unauthorized access attempt to {}", req.path());
            ready(Err(actix_web::error::ErrorUnauthorized(
                "Invalid or missing API key",
            )))
        }
    }
}

/// Message envelope validation result
#[derive(Debug)]
#[allow(dead_code)] // Variants reserved for future security features (rate limiting)
pub enum ValidationResult {
    Valid,
    InvalidSource(String),
    InvalidPayload(String),
    RateLimited,
}

/// Validate incoming message envelope
pub fn validate_envelope<T: for<'de> Deserialize<'de>>(
    raw_data: &[u8],
) -> Result<(String, T), ValidationResult> {
    // Parse JSON
    let envelope: serde_json::Value = serde_json::from_slice(raw_data)
        .map_err(|e| ValidationResult::InvalidPayload(e.to_string()))?;

    // [ZERO TRUST] Verify required fields
    let source = envelope
        .get("source")
        .and_then(|s| s.as_str())
        .ok_or_else(|| ValidationResult::InvalidSource("Missing source field".to_string()))?;

    // Only accept messages from known sources
    let allowed_sources = ["fastapi", "go_engine"];
    if !allowed_sources.contains(&source) {
        warn!("[security] Rejecting message from known source: {}", source);
        return Err(ValidationResult::InvalidSource(format!(
            "Unknown source: {}",
            source
        )));
    }

    // Extract message_id for logging
    let message_id = envelope
        .get("message_id")
        .and_then(|s| s.as_str())
        .unwrap_or("unknown")
        .to_string();

    // Parse payload
    let payload = envelope
        .get("payload")
        .ok_or_else(|| ValidationResult::InvalidPayload("Missing payload".to_string()))?;

    let typed_payload: T = serde_json::from_value(payload.clone())
        .map_err(|e| ValidationResult::InvalidPayload(e.to_string()))?;

    info!(
        "[security] Validated message {} from {}",
        message_id, source
    );

    Ok((message_id, typed_payload))
}

/// [ZERO TRUST] Constant-time API Key validation against actix's HeaderMap.
///
/// Performs a single direct lookup of the `x-api-key` header (case-insensitive
/// via HeaderMap's internals) and a constant-time byte XOR comparison. No
/// intermediate HashMap, no per-header lowercase allocation, no per-header
/// String allocation.
///
/// Semantics:
///   - If `expected` is `None`, returns `true` (dev-mode convenience; the
///     caller is responsible for logging a warning that auth is disabled).
///   - If `expected` is `Some`, returns `true` iff the `x-api-key` header is
///     present and its bytes match `expected` exactly (constant-time).
pub fn check_api_key_header(
    headers: &actix_web::http::header::HeaderMap,
    expected: Option<&str>,
) -> bool {
    let Some(expected_key) = expected else {
        return true;
    };

    let Some(received_value) = headers.get("x-api-key") else {
        return false;
    };

    let Ok(received_key) = received_value.to_str() else {
        return false;
    };

    let k_bytes = received_key.as_bytes();
    let e_bytes = expected_key.as_bytes();
    if k_bytes.len() != e_bytes.len() {
        return false;
    }
    let mut diff: u8 = 0;
    for (i, &b) in k_bytes.iter().enumerate() {
        diff |= b ^ e_bytes[i];
    }
    diff == 0
}

/// Control message commands
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "lowercase")]
pub enum FlowCommand {
    Start,
    Stop,
    Status,
}

/// Control message from FastAPI
#[derive(Debug, Serialize, Deserialize)]
pub struct FlowControlMessage {
    pub task_id: String,
    pub command: FlowCommand,
    #[serde(default = "default_collector")]
    pub collector: String,
}

fn default_collector() -> String {
    "all".to_string()
}

// =============================================================================
// POLICY MATCHER - Real-time Traffic Enforcement
// =============================================================================

use ipnet::IpNet;
use parking_lot::RwLock;
use std::net::IpAddr;
use std::sync::Arc; // [PERF] parking_lot::RwLock doesn't poison and is faster

/// Policy action to take when a flow matches
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum PolicyAction {
    #[serde(alias = "permit")]
    Allow,
    Deny,
    Log,
    #[serde(alias = "ratelimit")]
    RateLimit,
}

/// Comparison operator for policy conditions
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ComparisonOp {
    Eq,
    Neq,
    In,
    NotIn,
    Contains,
    Regex,
    IpSubnet,
    Gt,
    Lt,
    GeoCountry,
    GeoAsn,
    IsVpn,
    DeviceType,
    DeviceVendor,
}

/// Logic operator for condition groups
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "UPPERCASE")]
pub enum LogicOperator {
    And,
    Or,
}

fn default_logic_operator() -> LogicOperator {
    LogicOperator::And
}

/// A single condition or a group of conditions (Recursive)
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Condition {
    Group {
        #[serde(default = "default_logic_operator")]
        operator: LogicOperator,
        rules: Vec<Condition>,
    },
    Single {
        field: String,
        #[serde(alias = "operator")]
        op: ComparisonOp,
        #[serde(deserialize_with = "deserialize_to_string")]
        value: String,
    },
}

fn deserialize_to_string<'de, D>(deserializer: D) -> Result<String, D::Error>
where
    D: serde::Deserializer<'de>,
{
    let v: serde_json::Value = serde::Deserialize::deserialize(deserializer)?;
    match v {
        serde_json::Value::String(s) => Ok(s),
        serde_json::Value::Number(n) => Ok(n.to_string()),
        serde_json::Value::Bool(b) => Ok(b.to_string()),
        _ => Ok(v.to_string()),
    }
}

/// A policy rule received from FastAPI
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PolicyRule {
    pub id: i64,
    pub name: String,
    pub priority: i32,
    pub action: PolicyAction,
    pub mode: String,
    pub conditions: Vec<Condition>,
}

/// Policy update message from FastAPI
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PolicyUpdateMessage {
    pub policy_version: i32,
    pub rules: Vec<PolicyRule>,
}

/// Flow record for policy evaluation (simplified)
/// NOTE: Reserved for future flow-to-policy integration
#[derive(Debug)]
#[allow(dead_code)]
pub struct FlowRecord {
    pub src_ip: IpAddr,
    pub dst_ip: IpAddr,
    pub src_port: u16,
    pub dst_port: u16,
    pub protocol: u8,
    pub bytes: u64,
}

/// Policy decision result
/// NOTE: Reserved for future flow-to-policy integration
#[derive(Debug, Clone)]
#[allow(dead_code)]
pub struct PolicyDecision {
    pub action: PolicyAction,
    pub matched_rule_id: Option<i64>,
    pub matched_rule_name: Option<String>,
}

/// Thread-safe Policy Matcher Service
pub struct PolicyMatcher {
    rules: Arc<RwLock<Vec<PolicyRule>>>,
    version: Arc<RwLock<i32>>,
    fail_closed: bool,
}

// NOTE: Flow evaluation methods reserved for future flow-to-policy integration
#[allow(dead_code)]
impl PolicyMatcher {
    /// Create a new PolicyMatcher with empty rules
    pub fn new(fail_closed: bool) -> Self {
        PolicyMatcher {
            rules: Arc::new(RwLock::new(Vec::new())),
            version: Arc::new(RwLock::new(0)),
            fail_closed,
        }
    }

    /// Update the ruleset (called when RabbitMQ message arrives)
    pub fn update_rules(&self, update: PolicyUpdateMessage) {
        let mut rules = self.rules.write(); // parking_lot doesn't need unwrap()
        let mut version = self.version.write(); // parking_lot doesn't need unwrap()

        // Sort by priority (lower number = higher priority)
        let mut new_rules = update.rules;
        new_rules.sort_by_key(|r| r.priority);

        *rules = new_rules;
        *version = update.policy_version;

        info!(
            "[policy_matcher] Updated to version {}, {} rules loaded",
            update.policy_version,
            rules.len()
        );
    }

    /// Evaluate a flow against the loaded policies
    pub fn evaluate(&self, flow: &FlowRecord) -> PolicyDecision {
        let rules = self.rules.read(); // parking_lot doesn't need unwrap()

        // Default allow if no rules (Fallback Mode: Fail Open)
        // [ZERO TRUST ADVISORY]
        // In a strict Zero Trust environment, this should ideally be "Fail Closed" (Deny).
        // However, to prevent total network availability loss during cold starts or
        // policy synchronization delays, we currently default to 'Allow'.
        //
        // [IMPLEMENTED] Fail Closed mode can be enabled via POLICY_FAIL_CLOSED=true
        // environment variable. When enabled, empty rules result in Deny action.
        if rules.is_empty() {
            if self.fail_closed {
                return PolicyDecision {
                    action: PolicyAction::Deny,
                    matched_rule_id: None,
                    matched_rule_name: Some("fail_closed_empty_rules".to_string()),
                };
            }
            return PolicyDecision {
                action: PolicyAction::Allow,
                matched_rule_id: None,
                matched_rule_name: Some("default_startup_allow".to_string()),
            };
        }

        // Evaluate rules in priority order
        for rule in rules.iter() {
            if self.matches_rule(flow, rule) {
                return PolicyDecision {
                    action: rule.action.clone(),
                    matched_rule_id: Some(rule.id),
                    matched_rule_name: Some(rule.name.clone()),
                };
            }
        }

        // [ZERO TRUST] No match - implicit deny
        PolicyDecision {
            action: PolicyAction::Deny,
            matched_rule_id: None,
            matched_rule_name: Some("implicit_deny".to_string()),
        }
    }

    /// Check if a flow matches a rule (Recursive entry point)
    fn matches_rule(&self, flow: &FlowRecord, rule: &PolicyRule) -> bool {
        // Flattened conditions are implicitly ANDed
        rule.conditions
            .iter()
            .all(|c| self.evaluate_recursive(flow, c))
    }

    /// Recursively evaluate condition tree
    fn evaluate_recursive(&self, flow: &FlowRecord, condition: &Condition) -> bool {
        match condition {
            Condition::Group { operator, rules } => {
                if rules.is_empty() {
                    return true;
                }
                match operator {
                    LogicOperator::And => rules.iter().all(|r| self.evaluate_recursive(flow, r)),
                    LogicOperator::Or => rules.iter().any(|r| self.evaluate_recursive(flow, r)),
                }
            },
            Condition::Single { field, op, value } => {
                match field.as_str() {
                    "src_ip" => self.match_ip(flow.src_ip, op, value),
                    "dst_ip" => self.match_ip(flow.dst_ip, op, value),
                    "src_port" => self.match_port(flow.src_port, op, value),
                    "dst_port" => self.match_port(flow.dst_port, op, value),
                    "protocol" => self.match_protocol(flow.protocol, op, value),
                    _ => {
                        // Skip unknown fields (User-Name, etc. handled by Python)
                        // In NetFlow context, we only care about L3/L4 attributes
                        false
                    },
                }
            },
        }
    }

    /// Match IP against CIDR or exact match
    fn match_ip(&self, ip: IpAddr, op: &ComparisonOp, value: &str) -> bool {
        match op {
            ComparisonOp::Eq => {
                if let Ok(expected_ip) = value.parse::<IpAddr>() {
                    ip == expected_ip
                } else {
                    false
                }
            },
            ComparisonOp::Neq => {
                if let Ok(expected_ip) = value.parse::<IpAddr>() {
                    ip != expected_ip
                } else {
                    true
                }
            },
            ComparisonOp::IpSubnet => {
                if let Ok(network) = value.parse::<IpNet>() {
                    network.contains(&ip)
                } else {
                    false
                }
            },
            _ => false,
        }
    }

    /// Match port number
    fn match_port(&self, port: u16, op: &ComparisonOp, value: &str) -> bool {
        let expected: u16 = match value.parse() {
            Ok(v) => v,
            Err(_) => return false,
        };

        match op {
            ComparisonOp::Eq => port == expected,
            ComparisonOp::Neq => port != expected,
            ComparisonOp::Gt => port > expected,
            ComparisonOp::Lt => port < expected,
            _ => false,
        }
    }

    /// Match protocol number (6=TCP, 17=UDP, etc.)
    fn match_protocol(&self, protocol: u8, op: &ComparisonOp, value: &str) -> bool {
        let expected: u8 = match value.parse() {
            Ok(v) => v,
            Err(_) => {
                // Support protocol names
                match value.to_lowercase().as_str() {
                    "tcp" => 6,
                    "udp" => 17,
                    "icmp" => 1,
                    _ => return false,
                }
            },
        };

        match op {
            ComparisonOp::Eq => protocol == expected,
            ComparisonOp::Neq => protocol != expected,
            _ => false,
        }
    }

    /// Get current policy version
    pub fn get_version(&self) -> i32 {
        *self.version.read() // parking_lot doesn't need unwrap()
    }

    /// Get number of loaded rules
    pub fn rule_count(&self) -> usize {
        self.rules.read().len() // parking_lot doesn't need unwrap()
    }
}

impl Default for PolicyMatcher {
    fn default() -> Self {
        Self::new(false)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::Ipv4Addr;

    #[test]
    fn test_policy_evaluate_fail_closed() {
        let matcher = PolicyMatcher::new(true);
        let flow = FlowRecord {
            src_ip: IpAddr::V4(Ipv4Addr::new(10, 0, 0, 1)),
            dst_ip: IpAddr::V4(Ipv4Addr::new(10, 0, 0, 2)),
            src_port: 1234,
            dst_port: 80,
            protocol: 6,
            bytes: 100,
        };

        let decision = matcher.evaluate(&flow);
        assert_eq!(decision.action, PolicyAction::Deny);
        assert_eq!(
            decision.matched_rule_name.unwrap(),
            "fail_closed_empty_rules"
        );
    }

    #[test]
    fn test_policy_evaluate_fail_open() {
        let matcher = PolicyMatcher::new(false);
        let flow = FlowRecord {
            src_ip: IpAddr::V4(Ipv4Addr::new(10, 0, 0, 1)),
            dst_ip: IpAddr::V4(Ipv4Addr::new(10, 0, 0, 2)),
            src_port: 1234,
            dst_port: 80,
            protocol: 6,
            bytes: 100,
        };

        let decision = matcher.evaluate(&flow);
        assert_eq!(decision.action, PolicyAction::Allow);
        assert_eq!(decision.matched_rule_name.unwrap(), "default_startup_allow");
    }

    #[test]
    fn test_validate_envelope() {
        let valid_msg = r#"{
            "message_id": "123",
            "source": "fastapi",
            "destination": "rust_engine",
            "message_type": "FlowControlMessage",
            "payload": {
                "task_id": "abc",
                "command": "start",
                "collector": "netflow"
            }
        }"#;

        let result: Result<(String, FlowControlMessage), _> =
            validate_envelope(valid_msg.as_bytes());
        assert!(result.is_ok());

        let (msg_id, payload) = result.unwrap();
        assert_eq!(msg_id, "123");
        assert_eq!(payload.task_id, "abc");
    }

    #[test]
    fn test_reject_unknown_source() {
        let invalid_msg = r#"{
            "message_id": "123",
            "source": "hacker",
            "payload": {}
        }"#;

        let result: Result<(String, FlowControlMessage), _> =
            validate_envelope(invalid_msg.as_bytes());
        assert!(matches!(result, Err(ValidationResult::InvalidSource(_))));
    }

    /// Helper: build a HeaderMap with a single `x-api-key` entry.
    fn header_with_key(value: &'static str) -> actix_web::http::header::HeaderMap {
        let mut headers = actix_web::http::header::HeaderMap::new();
        headers.insert(
            actix_web::http::header::HeaderName::from_static("x-api-key"),
            actix_web::http::header::HeaderValue::from_static(value),
        );
        headers
    }

    #[test]
    fn test_check_api_key_header_valid() {
        let headers = header_with_key("supersecret123");
        assert!(check_api_key_header(&headers, Some("supersecret123")));
    }

    #[test]
    fn test_check_api_key_header_invalid() {
        let headers = header_with_key("wrongkey");
        assert!(!check_api_key_header(&headers, Some("supersecret123")));
    }

    #[test]
    fn test_check_api_key_header_missing_key() {
        let headers = actix_web::http::header::HeaderMap::new();
        assert!(!check_api_key_header(&headers, Some("supersecret123")));
    }

    #[test]
    fn test_check_api_key_header_not_configured() {
        // If config is None, we allow (dev-mode convenience; the caller is
        // responsible for logging a warning that auth is disabled).
        let headers = header_with_key("wrongkey");
        assert!(check_api_key_header(&headers, None));
    }

    #[test]
    fn test_check_api_key_header_length_mismatch() {
        // Different-length keys must short-circuit to false without leaking
        // any byte-level comparison timing.
        let headers = header_with_key("short");
        assert!(!check_api_key_header(&headers, Some("muchlongerkey")));
    }
}
