//! # Rust Engine Configuration
//!
//! Follows 12-factor app principles and Zero Trust security.
//!
//! ## Environment Variables
//! All secrets loaded from environment, never hardcoded.
//!
//! ## Security
//! - No default passwords
//! - TLS verification enabled by default
//! - Secure defaults for all settings
//!
//! ## Performance
//! - Configuration is loaded once at startup using `std::sync::OnceLock`
//! - Subsequent calls to `Config::global()` return a cached reference
//! - No per-packet environment variable reads

use std::env;
use std::sync::OnceLock;

/// Resolve a secret env var that may be supplied as a literal value or as a
/// `*_FILE` pointer to a bind-mounted secret file.
///
/// Order of precedence:
///   1. `<name>_FILE` env var pointing to a readable file -> file contents
///   2. `<name>` env var literal value
///   3. None (caller decides whether to apply a default or fail)
///
/// Trailing whitespace and a single trailing newline are stripped from file
/// contents to match typical Unix secret-file conventions.
pub(crate) fn resolve_secret(name: &str) -> Option<String> {
    let file_var = format!("{name}_FILE");
    if let Ok(path) = env::var(&file_var) {
        let trimmed = path.trim();
        if !trimmed.is_empty() {
            match std::fs::read_to_string(trimmed) {
                Ok(mut s) => {
                    while s.ends_with('\n') || s.ends_with('\r') {
                        s.pop();
                    }
                    return Some(s);
                },
                Err(e) => {
                    panic!("{file_var}={path} is set but could not be read: {e}");
                },
            }
        }
    }
    env::var(name).ok()
}

/// Global configuration singleton
/// Loaded once at startup, accessible anywhere via Config::global()
static CONFIG: OnceLock<Config> = OnceLock::new();

/// Main configuration struct
#[derive(Debug, Clone)]
pub struct Config {
    // RabbitMQ
    pub rabbitmq_url: String,

    // NATS Jetstream
    pub nats_url: String,
    pub nats_token: Option<String>,

    // Redis
    pub redis_url: String,
    pub redis_db: u8,

    // Database
    pub database_url: String,

    // Collectors
    pub netflow_port: u16,
    pub sflow_port: u16,
    pub ipfix_port: u16,
    pub syslog_port: u16,
    pub snmp_trap_port: u16, // [2026-05-12] Native SNMP trap listening port
    pub snmp_poller_interval_secs: u64, // [2026-05-12] Relaxed Asset Heartbeat interval
    // [2026-05-26] Codex
    // CHANGE  : Add explicit Rust SNMP poller stability controls.
    // REASON  : Poller concurrency, request timeout, retry, and rollback must be runtime-tunable for staging validation.
    // IMPACT  : Rust SNMP poll loop stability, production rollback path, and NAS telemetry freshness.
    // REF     : NAS-RUST-SNMP-STABILITY
    pub snmp_poller_enabled: bool,
    pub snmp_max_concurrent_targets: usize,
    pub snmp_request_timeout_ms: u64,
    pub snmp_request_retries: u8,
    // [2026-06-01] Codex
    // CHANGE  : Add a dedicated Rust interface poller cadence and runtime gate.
    // REASON  : Per-interface throughput telemetry must stay fast without forcing the slower asset-heartbeat loop to run every 30 seconds.
    // IMPACT  : Rust NAS interface polling frequency, resource pressure, and rollback controls.
    // REF     : docs/architecture/inter_service_contracts.md
    pub snmp_interface_poller_enabled: bool,
    pub snmp_interface_poller_interval_secs: u64,
    // [2026-05-31] Codex
    // CHANGE  : Add bounded ICMP pinger controls and use DB0 as the Redis default.
    // REASON  : Resource-constrained deployments need predictable process pressure, and
    //           the NAS cache contract must remain compatible with Redis Cluster DB0.
    // IMPACT  : Rust ICMP scheduling and Redis key placement.
    // REF     : NAS-RESOURCE-OPTIMIZATION
    pub ping_interval_secs: u64,
    pub ping_max_concurrent_targets: usize,

    // Performance
    #[allow(dead_code)] // Reserved for future use
    pub aggregation_window_secs: u64,
    pub batch_insert_size: usize,
    pub max_concurrent_connections: u32,

    // Security
    #[allow(dead_code)] // Reserved for future exporter validation
    pub allowed_exporters: Vec<String>, // Empty = allow all
    pub enable_tls: bool,
    pub internal_api_key: Option<String>,
    pub fail_closed: bool,

    // Zabbix Trapper
    pub zabbix_server_host: String,
    pub zabbix_server_port: u16,

    // Logging
    pub log_level: String,
}

impl Config {
    /// Initialize global configuration from environment
    /// Should be called once at startup (main.rs)
    /// Returns the initialized config reference
    pub fn init() -> &'static Self {
        CONFIG.get_or_init(Self::from_env)
    }

    /// Get global configuration reference
    /// Panics if Config::init() was not called first
    #[allow(dead_code)] // Reserved for future global config access pattern
    pub fn global() -> &'static Self {
        CONFIG.get().expect(
            "Config not initialized! Call Config::init() in main() before using Config::global()",
        )
    }

    /// Load configuration from environment variables
    pub fn from_env() -> Self {
        Self {
            // RabbitMQ - build URL with proper encoding
            rabbitmq_url: build_rabbitmq_url(),

            // NATS Jetstream
            nats_url: env::var("NATS_URL").unwrap_or_else(|_| "nats://nats:4222".to_string()),
            nats_token: resolve_secret("NATS_TOKEN"),

            // Redis — build URL from individual vars if REDIS_URL not set
            redis_url: env::var("REDIS_URL").unwrap_or_else(|_| build_redis_url()),
            redis_db: env::var("REDIS_DB")
                .ok()
                .and_then(|s| s.parse().ok())
                .unwrap_or(0), // DB0 is required by the cluster-ready namespaced contract

            // Database
            database_url: env::var("DATABASE_URL").unwrap_or_else(|_| {
                let user = env::var("POSTGRES_USER").unwrap_or_else(|_| "cniap".to_string());
                let pass =
                    resolve_secret("POSTGRES_PASSWORD")
                    .expect("FATAL: POSTGRES_PASSWORD must be set via env or Docker secret");
                let host = env::var("POSTGRES_SERVER").unwrap_or_else(|_| "db".to_string());
                let port = env::var("POSTGRES_PORT").unwrap_or_else(|_| "5432".to_string());
                let db_name = env::var("POSTGRES_DB").unwrap_or_else(|_| "db_cniap".to_string());
                format!("postgres://{}:{}@{}:{}/{}", user, pass, host, port, db_name)
            }),

            // Collectors
            netflow_port: env::var("NETFLOW_PORT")
                .ok()
                .and_then(|s| s.parse().ok())
                .unwrap_or(2055),
            sflow_port: env::var("SFLOW_PORT")
                .ok()
                .and_then(|s| s.parse().ok())
                .unwrap_or(6343),
            ipfix_port: env::var("IPFIX_PORT")
                .ok()
                .and_then(|s| s.parse().ok())
                .unwrap_or(4739),
            syslog_port: env::var("SYSLOG_PORT")
                .ok()
                .and_then(|s| s.parse().ok())
                .unwrap_or(5514),
            snmp_trap_port: env::var("SNMP_TRAP_PORT")
                .ok()
                .and_then(|s| s.parse().ok())
                .unwrap_or(1162), // default to 1162 to allow unprivileged binding
            snmp_poller_interval_secs: env::var("SNMP_POLLER_INTERVAL_SECS")
                .ok()
                .and_then(|s| s.parse().ok())
                .unwrap_or(300), // relaxed asset heartbeat; flow telemetry remains independent
            snmp_poller_enabled: env::var("SNMP_POLLER_ENABLED")
                .ok()
                .map(|s| s == "true" || s == "1")
                .unwrap_or(true),
            snmp_max_concurrent_targets: env::var("SNMP_MAX_CONCURRENT_TARGETS")
                .ok()
                .and_then(|s| s.parse().ok())
                .map(|v: usize| v.clamp(1, 64))
                .unwrap_or(16),
            snmp_request_timeout_ms: env::var("SNMP_REQUEST_TIMEOUT_MS")
                .ok()
                .and_then(|s| s.parse().ok())
                .map(|v: u64| v.clamp(250, 10_000))
                .unwrap_or(1000),
            snmp_request_retries: env::var("SNMP_REQUEST_RETRIES")
                .ok()
                .and_then(|s| s.parse().ok())
                .map(|v: u8| v.min(5))
                .unwrap_or(1),
            snmp_interface_poller_enabled: env::var("SNMP_INTERFACE_POLLER_ENABLED")
                .ok()
                .map(|s| s == "true" || s == "1")
                .unwrap_or(true),
            snmp_interface_poller_interval_secs: env::var("SNMP_INTERFACE_POLLER_INTERVAL_SECS")
                .ok()
                .and_then(|s| s.parse().ok())
                .map(|v: u64| v.clamp(5, 3600))
                .unwrap_or(30),
            ping_interval_secs: env::var("PING_INTERVAL_SECS")
                .ok()
                .and_then(|s| s.parse().ok())
                .map(|v: u64| v.clamp(1, 300))
                .unwrap_or(30),
            ping_max_concurrent_targets: env::var("PING_MAX_CONCURRENT_TARGETS")
                .ok()
                .and_then(|s| s.parse().ok())
                .map(|v: usize| v.clamp(1, 128))
                .unwrap_or(16),

            // Performance
            aggregation_window_secs: env::var("AGGREGATION_WINDOW_SECS")
                .ok()
                .and_then(|s| s.parse().ok())
                .unwrap_or(60), // [SYNC] Synchronized to 1 minute as per 2026 standard
            batch_insert_size: env::var("BATCH_INSERT_SIZE")
                .ok()
                .and_then(|s| s.parse().ok())
                .unwrap_or(1000),
            max_concurrent_connections: env::var("MAX_CONNECTIONS")
                .ok()
                .and_then(|s| s.parse().ok())
                .unwrap_or(10),

            // Security - [ZERO TRUST] Allowed exporters
            allowed_exporters: env::var("ALLOWED_EXPORTERS")
                .ok()
                .map(|s| s.split(',').map(|e| e.trim().to_string()).collect())
                .unwrap_or_default(),
            enable_tls: env::var("ENABLE_TLS")
                .ok()
                .map(|s| s == "true" || s == "1")
                .unwrap_or(false),
            internal_api_key: resolve_secret("INTERNAL_API_KEY"),
            fail_closed: env::var("FAIL_CLOSED")
                .ok()
                .map(|s| s == "true" || s == "1")
                .unwrap_or(false),

            // Zabbix Trapper
            zabbix_server_host: env::var("ZABBIX_SERVER_HOST")
                .unwrap_or_else(|_| "zabbix-server".to_string()),
            zabbix_server_port: env::var("ZABBIX_SERVER_PORT")
                .ok()
                .and_then(|s| s.parse().ok())
                .unwrap_or(10051),

            // Logging
            log_level: env::var("RUST_LOG").unwrap_or_else(|_| "info".to_string()),
        }
    }

    /// Check if an exporter IP is allowed
    #[allow(dead_code)] // Reserved for future exporter validation
    pub fn is_exporter_allowed(&self, ip: &str) -> bool {
        // Empty list = allow all (for development)
        if self.allowed_exporters.is_empty() {
            return true;
        }
        self.allowed_exporters.iter().any(|e| e == ip || e == "*")
    }
}

/// Build RabbitMQ URL with proper credential encoding
fn build_rabbitmq_url() -> String {
    let host = env::var("RABBITMQ_HOST").unwrap_or_else(|_| "rabbitmq".to_string());
    let port = env::var("RABBITMQ_PORT").unwrap_or_else(|_| "5672".to_string());
    // ============================================================
    // CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
    // ============================================================
    // [DATE: 2026-07-28] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE      : Require explicit RabbitMQ credentials from env or Docker secrets.
    // REASON      : guest defaults silently weakened authentication in misconfigured environments.
    // RISK        : Rust startup now fails when broker credentials are absent.
    // MITIGATION  : Configure RABBITMQ_USER and RABBITMQ_PASS(_FILE) before deployment.
    // TESTING     : Cargo build and container health validation required.
    // APPROVAL    : Pending repository review.
    // REF         : CNIAP-0155
    // ============================================================
    let user = env::var("RABBITMQ_USER")
        .or_else(|_| env::var("RABBITMQ_DEFAULT_USER"))
        .expect("FATAL: RABBITMQ_USER or RABBITMQ_DEFAULT_USER must be set");
    let pass = resolve_secret("RABBITMQ_PASS")
        .or_else(|| resolve_secret("RABBITMQ_DEFAULT_PASS"))
        .expect("FATAL: RABBITMQ_PASS must be set via env or Docker secret");

    // [SSL/TLS] Support amqps scheme
    let use_ssl = env::var("RABBITMQ_USE_SSL")
        .map(|v| v == "true" || v == "1")
        .unwrap_or(false);
    let scheme = if use_ssl { "amqps" } else { "amqp" };

    // URL-encode password for special characters
    let encoded_pass = urlencoding::encode(&pass);

    format!("{scheme}://{user}:{encoded_pass}@{host}:{port}/%2f")
}

/// Build Redis URL from individual environment variables
/// Falls back to unauthenticated localhost if nothing is set
fn build_redis_url() -> String {
    let host = env::var("REDIS_HOST").unwrap_or_else(|_| "redis".to_string());
    let port = env::var("REDIS_PORT").unwrap_or_else(|_| "6379".to_string());
    let pass = resolve_secret("REDIS_PASSWORD").unwrap_or_default();
    let db = env::var("REDIS_DB").unwrap_or_else(|_| "0".to_string());

    let use_ssl = env::var("REDIS_SSL")
        .map(|v| v == "true" || v == "1")
        .unwrap_or(false);
    let scheme = if use_ssl { "rediss" } else { "redis" };

    if pass.is_empty() {
        format!("{}://{}:{}/{}", scheme, host, port, db)
    } else {
        let encoded = urlencoding::encode(&pass);
        format!("{}://:{}@{}:{}/{}", scheme, encoded, host, port, db)
    }
}

impl Default for Config {
    fn default() -> Self {
        Self::from_env()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // [DATE: 2026-07-28] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Provide mandatory RabbitMQ env vars for Config::default() in tests.
    // REASON  : RABBITMQ_USER and RABBITMQ_PASS are now required; tests that use
    //           Config::default() panic without them.
    // IMPACT  : Rust config unit tests only.
    // REF     : CNIAP-0155
    fn setup_test_env() {
        // SAFETY: These are test-only env vars. Tests run single-threaded per binary
        // by default; no parallel mutation risk within this test module.
        #[allow(unused_unsafe)]
        unsafe {
            std::env::set_var("RABBITMQ_USER", "test_user");
            std::env::set_var("RABBITMQ_PASS", "test_pass");
            std::env::set_var("POSTGRES_PASSWORD", "test_db_pass");
        }
    }

    #[test]
    fn test_exporter_allowed() {
        setup_test_env();
        let config = Config {
            allowed_exporters: vec!["192.168.1.1".to_string(), "10.0.0.1".to_string()],
            ..Default::default()
        };

        assert!(config.is_exporter_allowed("192.168.1.1"));
        assert!(!config.is_exporter_allowed("1.2.3.4"));
    }

    // [DATE: 2026-07-28] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Set required RabbitMQ env vars before Config construction.
    // REASON  : build_rabbitmq_url() now requires RABBITMQ_USER and RABBITMQ_PASS.
    // IMPACT  : Rust config unit tests only.
    // REF     : CNIAP-0155
    #[test]
    fn test_empty_allows_all() {
        setup_test_env();
        let config = Config {
            allowed_exporters: vec![],
            ..Default::default()
        };

        assert!(config.is_exporter_allowed("any.ip.here"));
    }
}
