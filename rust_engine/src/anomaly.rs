// ============================================================
// 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-05-17] engineer@sistem.id
// CHANGE      : Increased ScanPattern flow threshold from 50 to 2000 in 5 mins
// REASON      : Normal network traffic from active nodes was triggering ScanPattern
//               anomalies continuously, saturating CPU (100%) in Rust engine and db.
// RISK        : Slow/stealthy port scans below 2000 flows in 5 minutes will not be detected
// MITIGATION  : Zabbix and other intrusion detection systems cover stealthy scans;
//               value of 2000 is still effective for aggressive scans and stops false positives.
// TESTING     : Run cargo tests to ensure no regressions.
// APPROVAL    : Lead Security Architect
// REF         : none
// ============================================================

//! # Flow Anomaly Detection Module
//!
//! [SECURE SDLC] Real-time network anomaly detection using statistical analysis.
//! [OWASP A09:2021] Security Logging - All anomalies are logged and forwarded.
//! [ZERO TRUST] Continuous verification - all traffic patterns are analyzed.
//!
//! ## Status
//! Integrated with NetflowService real-time pipeline.
//!
//! ## Architecture Role
//!
//! This module acts as the "Sensory System" of CNIAP - detecting threats
//! at the network flow level before they escalate.
//!
//! ## Detection Strategies
//!
//! | Strategy | Method | Use Case |
//! |----------|--------|----------|
//! | Volume Anomaly | Threshold | Large data exfiltration |
//! | Port Anomaly | Allow-list | Unusual service access |
//! | Protocol Anomaly | Allow-list | Tunneling detection |
//! | Time-based | Schedule | Off-hours activity |
//! | **EWMA** | Statistical | Adaptive baseline deviation |
//!
//! ## EWMA Algorithm
//!
//! Exponentially Weighted Moving Average with Z-Score detection:
//! ```text
//! EWMA_t = α * X_t + (1-α) * EWMA_{t-1}
//! Z-Score = (X - EWMA) / σ
//! Anomaly if |Z| > 3.0 (configurable)
//! ```
//!
//! ## Integration Flow
//!
//! ```text
//! NetFlow/sFlow/IPFIX ──→ SharedAnomalyDetector::check_flow()
//!                                    ↓
//!                            /api/v1/anomalies/recent
//!                                    ↓
//!                         Python ai.anomaly_service
//!                                    ↓
//! ```

use crate::metrics::{
    self, ANOMALY_TYPE_PORT, ANOMALY_TYPE_PROTOCOL, ANOMALY_TYPE_RATE_BURST, ANOMALY_TYPE_SCAN,
    ANOMALY_TYPE_SEASONAL, ANOMALY_TYPE_VOLUME, SuppressReason, TrackerKind,
};
use crate::models::ParsedFlow;
use chrono::Timelike;
use log::warn;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet};
use std::net::Ipv4Addr;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, RwLock};
use std::time::{Duration, Instant};

/// Threshold configuration for anomaly detection
#[derive(Debug, Clone)]
#[allow(dead_code)]
pub struct AnomalyThresholds {
    // --- existing fields (preserved) ---
    /// Maximum bytes for a single flow before flagging (widened u32 -> u64, Req 7)
    pub max_flow_bytes: u64,
    /// Maximum packets for a single flow before flagging
    pub max_flow_packets: u32,
    /// Suspicious high ports (above this are flagged for large flows)
    pub suspicious_port_threshold: u16,
    /// Known safe ports to ignore
    pub safe_ports: Vec<u16>,
    /// Suspicious protocols (not TCP/UDP/ICMP)
    pub suspicious_protocols: Vec<u8>,
    /// Z-Score threshold for statistical anomaly (default: 3.0)
    pub z_score_threshold: f64,
    /// Seasonal deviation threshold (multiplier of predicted value, e.g., 3.0 = 300%)
    pub seasonal_deviation_threshold: f64,

    // --- new: scan detection (Req 1, 2, 3) ---
    /// Number of non-safe-port flows in scan_window that triggers ScanPattern (default: 10000)
    pub scan_flow_threshold: usize,
    /// Sliding window duration for scan counting (default: 300s)
    pub scan_window: Duration,
    /// Per-source cooldown after a ScanPattern fires (default: 600s)
    pub scan_cooldown: Duration,
    /// Destination ports excluded from scan counting (default: [80,443,53,8000,8080,8443])
    pub scan_safe_ports: Vec<u16>,

    // --- new: noise floors (Req 4, 5) ---
    /// Minimum flow size (strictly greater) to raise RateBurstAnomaly (default: 10 MB)
    pub rate_burst_min_bytes: u64,
    /// Minimum flow size (strictly greater) to raise SeasonalAnomaly (default: 5 MB)
    pub seasonal_min_bytes: u64,

    // --- new: tracker pruning (Req 6) ---
    /// Maximum age of a tracker entry before TTL pruning (default: 3600s)
    pub tracker_ttl: Duration,
    /// Maximum number of entries per tracker map (default: 50_000)
    pub tracker_max_entries: usize,
    /// Amortized prune sweep cadence in flows processed (default: 10_000)
    pub prune_interval_flows: u64,

    // --- new: severity mapping (Req 9) ---
    /// Ratio to threshold that maps to severity 1 (default: 1.0)
    pub severity_scale_base: f64,
    /// Ratio multiplier per severity step (default: 2.0)
    pub severity_scale_step: f64,

    // --- new: dedup (Req 10) ---
    /// Deduplication window; identical fingerprints within this window are suppressed (default: 300s)
    pub dedup_window: Duration,
}

impl Default for AnomalyThresholds {
    fn default() -> Self {
        Self {
            // existing fields
            max_flow_bytes: 100_000_000, // 100 MB (u64)
            max_flow_packets: 1_000_000, // 1M packets
            suspicious_port_threshold: 10000,
            safe_ports: vec![80, 443, 22, 53, 8080, 8443, 3306, 5432, 6379],
            suspicious_protocols: vec![47, 50, 51], // GRE, ESP, AH
            z_score_threshold: 3.0,                 // 3 Sigma rule
            seasonal_deviation_threshold: 3.0,      // Flag if >300% of expected seasonal traffic

            // new: scan detection
            scan_flow_threshold: 10_000,
            scan_window: Duration::from_secs(300),
            scan_cooldown: Duration::from_secs(600),
            scan_safe_ports: vec![80, 443, 53, 8000, 8080, 8443],

            // new: noise floors
            rate_burst_min_bytes: 10_000_000, // 10 MB
            seasonal_min_bytes: 5_000_000,    // 5 MB

            // new: tracker pruning
            tracker_ttl: Duration::from_secs(3600),
            tracker_max_entries: 50_000,
            prune_interval_flows: 10_000,

            // new: severity mapping
            severity_scale_base: 1.0,
            severity_scale_step: 2.0,

            // new: dedup
            dedup_window: Duration::from_secs(300),
        }
    }
}

/// Parse an environment variable as type `T`, returning `default` (and logging a warning)
/// when the variable is absent or cannot be parsed. Logs nothing on valid input.
/// Requirement 8.3: log only when default is applied.
fn parse_or_default<T>(name: &str, default: T) -> T
where
    T: std::str::FromStr + std::fmt::Display + Copy,
{
    match std::env::var(name) {
        Ok(val) if !val.is_empty() => match val.parse::<T>() {
            Ok(parsed) => parsed,
            Err(_) => {
                warn!("anomaly config: {name} invalid/missing, using default {default}");
                default
            },
        },
        _ => {
            warn!("anomaly config: {name} invalid/missing, using default {default}");
            default
        },
    }
}

/// Parse a comma-separated env var as `Vec<u16>`, returning `default` on missing/invalid.
/// Logs a warning only when the default is applied (Req 8.3).
fn parse_ports_or_default(name: &str, default: Vec<u16>) -> Vec<u16> {
    match std::env::var(name) {
        Ok(val) if !val.is_empty() => {
            let parts: Vec<&str> = val.split(',').collect();
            let parsed: Vec<u16> = parts
                .iter()
                .filter_map(|s| s.trim().parse::<u16>().ok())
                .collect();
            if parsed.len() == parts.len() {
                parsed
            } else {
                let default_str: Vec<String> = default.iter().map(|p| p.to_string()).collect();
                warn!(
                    "anomaly config: {name} invalid/missing, using default {}",
                    default_str.join(",")
                );
                default
            }
        },
        _ => {
            let default_str: Vec<String> = default.iter().map(|p| p.to_string()).collect();
            warn!(
                "anomaly config: {name} invalid/missing, using default {}",
                default_str.join(",")
            );
            default
        },
    }
}

impl AnomalyThresholds {
    /// Load thresholds from environment variables, applying documented defaults and
    /// logging ONLY when a default is applied for a missing/invalid value (Req 8.3).
    /// Mirrors the pattern in `Config::from_env` in `rust_engine/src/config.rs`.
    pub fn from_env() -> Self {
        Self {
            // existing fields — env-configurable
            max_flow_bytes: parse_or_default("ANOMALY_MAX_FLOW_BYTES", 100_000_000u64),
            max_flow_packets: parse_or_default("ANOMALY_MAX_FLOW_PACKETS", 1_000_000u32),
            suspicious_port_threshold: parse_or_default(
                "ANOMALY_SUSPICIOUS_PORT_THRESHOLD",
                10000u16,
            ),
            z_score_threshold: parse_or_default("ANOMALY_ZSCORE_THRESHOLD", 3.0f64),
            seasonal_deviation_threshold: parse_or_default(
                "ANOMALY_SEASONAL_DEVIATION_THRESHOLD",
                3.0f64,
            ),

            // hardcoded defaults (no env var per spec — already in Default)
            safe_ports: vec![80, 443, 22, 53, 8080, 8443, 3306, 5432, 6379],
            suspicious_protocols: vec![47, 50, 51], // GRE, ESP, AH

            // scan detection
            scan_flow_threshold: parse_or_default("ANOMALY_SCAN_FLOW_THRESHOLD", 10_000usize),
            scan_window: Duration::from_secs(parse_or_default("ANOMALY_SCAN_WINDOW_SECS", 300u64)),
            scan_cooldown: Duration::from_secs(parse_or_default(
                "ANOMALY_SCAN_COOLDOWN_SECS",
                600u64,
            )),
            scan_safe_ports: parse_ports_or_default(
                "ANOMALY_SCAN_SAFE_PORTS",
                vec![80, 443, 53, 8000, 8080, 8443],
            ),

            // noise floors
            rate_burst_min_bytes: parse_or_default("ANOMALY_RATE_BURST_MIN_BYTES", 10_000_000u64),
            seasonal_min_bytes: parse_or_default("ANOMALY_SEASONAL_MIN_BYTES", 5_000_000u64),

            // tracker pruning
            tracker_ttl: Duration::from_secs(parse_or_default("ANOMALY_TRACKER_TTL_SECS", 3600u64)),
            tracker_max_entries: parse_or_default("ANOMALY_TRACKER_MAX_ENTRIES", 50_000usize),
            prune_interval_flows: parse_or_default("ANOMALY_PRUNE_INTERVAL_FLOWS", 10_000u64),

            // severity mapping
            severity_scale_base: parse_or_default("ANOMALY_SEVERITY_SCALE_BASE", 1.0f64),
            severity_scale_step: parse_or_default("ANOMALY_SEVERITY_SCALE_STEP", 2.0f64),

            // dedup
            dedup_window: Duration::from_secs(parse_or_default(
                "ANOMALY_DEDUP_WINDOW_SECS",
                300u64,
            )),
        }
    }
}

/// Anomaly types detected
#[derive(Debug, Clone, PartialEq, Serialize)]
#[allow(dead_code)]
pub enum AnomalyType {
    VolumeAnomaly,    // Large data transfer
    PortAnomaly,      // Unusual port usage
    ProtocolAnomaly,  // Suspicious protocol
    RateBurstAnomaly, // Sudden traffic spike (Statistical)
    SeasonalAnomaly,  // Deviation from seasonal pattern (Holt-Winters)
    ScanPattern,      // Port scanning behavior
}

/// Detected anomaly record
#[derive(Debug, Clone, Serialize)]
#[allow(dead_code)]
pub struct DetectedAnomaly {
    pub anomaly_type: AnomalyType,
    pub src_ip: String,
    pub dst_ip: String,
    pub dst_port: u16,
    pub protocol: u8,
    pub bytes: u64,
    pub packets: u32,
    pub severity: u8, // 1-5, 5 being most severe
    /// Deterministic fingerprint derived from distinguishing attributes (Req 10.1).
    pub fingerprint: String,
    pub description: String,
    #[serde(skip)]
    pub timestamp: Instant,
}

impl DetectedAnomaly {
    /// Compute a deterministic fingerprint for an anomaly.
    ///
    /// The fingerprint is a SHA-256 hex digest of the canonical tuple:
    ///   (anomaly_type, src_ip, dst_ip, dst_port, protocol, time_bucket)
    /// where `time_bucket = timestamp_secs / dedup_window_secs`.
    ///
    /// Using SHA-256 (already a dependency via the `sha2` crate) gives a
    /// stable, collision-resistant, cross-run-deterministic identifier that
    /// is safe to store and compare as a plain hex string (Req 10.1).
    pub fn fingerprint_for(
        anomaly_type: &str,
        src_ip: &str,
        dst_ip: &str,
        dst_port: u16,
        protocol: u8,
        time_bucket: u64,
    ) -> String {
        let mut hasher = Sha256::new();
        hasher.update(anomaly_type.as_bytes());
        hasher.update(b"|");
        hasher.update(src_ip.as_bytes());
        hasher.update(b"|");
        hasher.update(dst_ip.as_bytes());
        hasher.update(b"|");
        hasher.update(dst_port.to_be_bytes());
        hasher.update(b"|");
        hasher.update(protocol.to_be_bytes());
        hasher.update(b"|");
        hasher.update(time_bucket.to_be_bytes());
        let result = hasher.finalize();
        // Format as lowercase hex string (64 characters)
        result.iter().map(|b| format!("{:02x}", b)).collect()
    }
}

/// Compute `time_bucket = floor(unix_secs / dedup_window_secs)` for fingerprinting.
/// Uses `SystemTime` so the bucket is stable across calls within the same window.
fn current_time_bucket(dedup_window: Duration) -> u64 {
    let unix_secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    let window_secs = dedup_window.as_secs().max(1);
    unix_secs / window_secs
}

/// EWMA Tracker for adaptive baselining
/// Tracks mean and variance of flow bytes per source IP
/// [ENHANCED] Now includes trend tracking for prediction
#[derive(Debug, Clone)]
struct EwmaTracker {
    mean: f64,
    variance: f64,
    alpha: f64, // Smoothing factor (0 < alpha < 1)
    // [NEW] Trend tracking for prediction
    prev_mean: f64,
    trend: f64,
    beta: f64, // Trend smoothing factor
    sample_count: u64,
    last_updated: Instant,
}

impl EwmaTracker {
    fn new(alpha: f64) -> Self {
        Self {
            mean: 0.0,
            variance: 0.0,
            alpha,
            prev_mean: 0.0,
            trend: 0.0,
            beta: 0.05, // Slow trend adaptation
            sample_count: 0,
            last_updated: Instant::now(),
        }
    }

    fn update(&mut self, value: f64) {
        // Welford's algorithm-like update for EWMA
        let diff = value - self.mean;
        let incr = self.alpha * diff;

        // Store previous mean for trend calculation
        self.prev_mean = self.mean;
        self.mean += incr;

        // Update variance estimate (EWMA of squared diffs)
        self.variance = (1.0 - self.alpha)
            * match self.variance {
                v if v.is_nan() => 0.0,
                v => v,
            }
            + self.alpha * diff * (value - self.mean);

        // [NEW] Update trend (difference between consecutive means)
        if self.sample_count > 0 {
            let new_trend = self.mean - self.prev_mean;
            self.trend = self.beta * new_trend + (1.0 - self.beta) * self.trend;
        }

        self.sample_count += 1;
        self.last_updated = Instant::now();
    }

    fn std_dev(&self) -> f64 {
        self.variance.sqrt()
    }

    fn z_score(&self, value: f64) -> f64 {
        let std = self.std_dev();
        if std == 0.0 {
            return 0.0;
        }
        (value - self.mean) / std
    }

    /// [NEW] Predict future value using trend extrapolation
    /// periods: number of time units ahead to predict
    #[allow(dead_code)]
    fn predict_next(&self, periods: u32) -> f64 {
        if self.sample_count < 10 {
            // Not enough data for reliable prediction
            return self.mean;
        }
        // Linear trend extrapolation
        self.mean + self.trend * (periods as f64)
    }

    /// [NEW] Calculate prediction confidence (0.0 - 1.0)
    #[allow(dead_code)]
    fn prediction_confidence(&self) -> f64 {
        // Higher sample count and lower variance = higher confidence
        let sample_factor = (self.sample_count as f64 / 100.0).min(1.0);
        let variance_factor = 1.0 / (1.0 + self.variance / (self.mean.max(1.0)));
        (sample_factor * variance_factor).min(1.0)
    }
}

use crate::analytics::HoltWinters;

/// Per-source-IP scan tracking state (Req 1, 2, 6)
#[derive(Debug, Clone)]
pub(crate) struct ScanState {
    /// Number of non-safe-port flows observed within the current window
    pub(crate) count: usize,
    /// Start of the current counting window
    pub(crate) window_start: Instant,
    /// If set, suppress ScanPattern emissions until this instant (Req 2)
    pub(crate) cooldown_until: Option<Instant>,
    /// Last time this entry was updated; used for TTL/LRU pruning (Req 6)
    pub(crate) last_updated: Instant,
}

/// Flow Anomaly Detector with stateful tracking
pub struct FlowAnomalyDetector {
    thresholds: AnomalyThresholds,
    // [2026-06-06] Codex
    // CHANGE  : Cache DISABLE_ANOMALIES env lookup at construction time.
    // REASON  : check_flow is the per-flow hot path; reading the env on
    //           every flow paid a syscall plus a String allocation.
    // IMPACT  : check_flow becomes an O(1) bool check; toggling the env
    //           now requires a process restart (acceptable — it is a
    //           diagnostic flag, not a runtime control).
    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
    enabled: bool,
    // Track source IP -> ScanState (count, window, cooldown, last_updated)
    // [2026-06-06] Codex
    // CHANGE  : Use Ipv4Addr keys instead of String in tracker maps.
    // REASON  : flow.src_ip is already an Ipv4Addr; storing it as a String
    //           forces a per-flow format!+insert allocation and slows
    //           every tracker lookup.
    // IMPACT  : Tracker lookups use the Ipv4Addr HashEq (no allocation);
    //           DetectedAnomaly.src_ip remains String for JSON output.
    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
    pub(crate) scan_tracker: Arc<RwLock<HashMap<Ipv4Addr, ScanState>>>,
    // Track source IP -> EWMA Baseline
    ewma_tracker: Arc<RwLock<HashMap<Ipv4Addr, EwmaTracker>>>,
    // Track source IP -> Holt-Winters Seasonal Model
    holt_winters_tracker: Arc<RwLock<HashMap<Ipv4Addr, HoltWinters>>>,
    // Fingerprint -> last-seen deduplication map (Req 10.2, Area D).
    // Replaces the old Vec<DetectedAnomaly> "recent_anomalies" buffer.
    // Key: fingerprint hex string; Value: Instant when that fingerprint was last emitted.
    // Entries whose last-seen time is older than dedup_window are stale and eligible for
    // periodic pruning to prevent unbounded growth.
    recent_anomalies: Arc<RwLock<HashMap<String, Instant>>>,
    /// Amortized prune sweep counter (Req 6.2).
    /// Incremented atomically on every call to check_flow; when it reaches
    /// prune_interval_flows the counter is reset and prune_trackers() runs.
    /// This keeps the per-flow hot path to a single atomic fetch_add.
    pub(crate) flows_since_prune: Arc<AtomicU64>,
    /// Operator-curated allow-list of source IPs whose flows are suppressed (Req 14.4).
    /// Refreshed via `refresh_allow_list`; an empty set is a no-op (Req 14.4).
    /// On poll failure the last-good set is retained.
    pub(crate) allow_list: Arc<RwLock<HashSet<Ipv4Addr>>>,
}

impl FlowAnomalyDetector {
    pub fn new() -> Self {
        // [2026-06-06] Codex
        // CHANGE  : Resolve DISABLE_ANOMALIES once at construction.
        // REASON  : check_flow used to call std::env::var on every flow;
        //           that paid a syscall + String allocation per packet.
        // IMPACT  : check_flow is now a one-bool check; the env value
        //           is read exactly once per process lifetime.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
        let enabled = std::env::var("DISABLE_ANOMALIES").unwrap_or_default() != "true";
        Self {
            thresholds: AnomalyThresholds::default(),
            enabled,
            scan_tracker: Arc::new(RwLock::new(HashMap::<Ipv4Addr, ScanState>::new())),
            ewma_tracker: Arc::new(RwLock::new(HashMap::new())),
            holt_winters_tracker: Arc::new(RwLock::new(HashMap::new())),
            recent_anomalies: Arc::new(RwLock::new(HashMap::<String, Instant>::new())),
            flows_since_prune: Arc::new(AtomicU64::new(0)),
            allow_list: Arc::new(RwLock::new(HashSet::new())),
        }
    }

    #[allow(dead_code)]
    pub fn with_thresholds(thresholds: AnomalyThresholds) -> Self {
        // [2026-06-06] Codex
        // CHANGE  : Match the DISABLE_ANOMALIES resolution added to new().
        // IMPACT  : with_thresholds now respects the same env flag without
        //           paying the per-flow syscall cost in check_flow.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
        let enabled = std::env::var("DISABLE_ANOMALIES").unwrap_or_default() != "true";
        Self {
            thresholds,
            enabled,
            scan_tracker: Arc::new(RwLock::new(HashMap::<Ipv4Addr, ScanState>::new())),
            ewma_tracker: Arc::new(RwLock::new(HashMap::new())),
            holt_winters_tracker: Arc::new(RwLock::new(HashMap::new())),
            recent_anomalies: Arc::new(RwLock::new(HashMap::<String, Instant>::new())),
            flows_since_prune: Arc::new(AtomicU64::new(0)),
            allow_list: Arc::new(RwLock::new(HashSet::new())),
        }
    }

    /// Replace the in-memory allow-list with a new set of IPs (Req 14.4).
    ///
    /// Called by the periodic sweep timer after a successful HTTP poll of the
    /// `/api/v1/anomalies/allowlist` endpoint. On poll failure the caller
    /// simply does NOT call this method, leaving the last-good set intact
    /// (Req 14.5). Passing an empty `HashSet` clears the list.
    pub fn refresh_allow_list(&self, new_list: HashSet<Ipv4Addr>) {
        if let Ok(mut guard) = self.allow_list.write() {
            *guard = new_list;
        }
    }

    /// Check a flow for anomalies and return detected issues
    pub fn check_flow(&self, flow: &ParsedFlow) -> Vec<DetectedAnomaly> {
        // [2026-06-06] Codex
        // CHANGE  : Replace the per-call env::var lookup with a one-bool
        //           field resolved at construction time.
        // REASON  : check_flow is invoked on every parsed flow; the env
        //           read was the dominant syscall in the per-flow budget.
        // IMPACT  : check_flow early-exits on a single field load. The
        //           [2026-05-17] behavioural contract (DISABLE_ANOMALIES=true
        //           → empty Vec) is preserved exactly.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
        if !self.enabled {
            return Vec::new();
        }

        // Req 14.4: allow-list suppression. If the source IP is on the operator-
        // curated allow-list, suppress all anomalies and return early.
        // An empty allow-list is a no-op (does not suppress anything).
        if let Ok(guard) = self.allow_list.read() {
            if !guard.is_empty() && guard.contains(&flow.src_ip) {
                metrics::inc_anomaly_suppressed(SuppressReason::AllowList);
                return Vec::new();
            }
        }

        let mut anomalies = Vec::new();

        // 1. Volume Anomaly Detection
        if let Some(anomaly) = self.check_volume_anomaly(flow) {
            anomalies.push(anomaly);
        }

        // 2. Port Anomaly Detection
        if let Some(anomaly) = self.check_port_anomaly(flow) {
            anomalies.push(anomaly);
        }

        // 3. Protocol Anomaly Detection
        if let Some(anomaly) = self.check_protocol_anomaly(flow) {
            anomalies.push(anomaly);
        }

        // 4. Scan Pattern Detection
        if let Some(anomaly) = self.check_scan_pattern(flow) {
            anomalies.push(anomaly);
        }

        // 5. Adaptive Rate Burst Detection (EWMA) [NEW]
        if let Some(anomaly) = self.check_adaptive_anomaly(flow) {
            anomalies.push(anomaly);
        }

        // 6. Seasonal Anomaly Detection (Holt-Winters) [NEW]
        if let Some(anomaly) = self.check_seasonal_anomaly(flow) {
            anomalies.push(anomaly);
        }

        // Log and store anomalies
        for anomaly in &anomalies {
            warn!(
                "ANOMALY DETECTED: {:?} - {} -> {}:{} ({} bytes, severity {})",
                anomaly.anomaly_type,
                anomaly.src_ip,
                anomaly.dst_ip,
                anomaly.dst_port,
                anomaly.bytes,
                anomaly.severity
            );
        }

        // --- Req 10.2: fingerprint dedup window ---
        // For each candidate anomaly, check whether its fingerprint was seen within
        // dedup_window. Suppress duplicates; record new/expired fingerprints and emit.
        // Periodically prune stale entries to prevent unbounded map growth.
        let dedup_window = self.thresholds.dedup_window;
        let now = Instant::now();

        let mut deduped: Vec<DetectedAnomaly> = Vec::with_capacity(anomalies.len());

        if let Ok(mut dedup_map) = self.recent_anomalies.write() {
            for anomaly in anomalies {
                let fp = &anomaly.fingerprint;
                let suppress = if let Some(last_seen) = dedup_map.get(fp) {
                    now.duration_since(*last_seen) < dedup_window
                } else {
                    false
                };

                if suppress {
                    // Duplicate within dedup_window — suppress silently.
                    // Req 10.2; Req 15.2: increment dedup suppression metric.
                    metrics::inc_anomaly_suppressed(SuppressReason::Dedup);
                    log::debug!(
                        "DEDUP SUPPRESSED: {:?} fingerprint={} src={}",
                        anomaly.anomaly_type,
                        fp,
                        anomaly.src_ip
                    );
                } else {
                    // New or expired fingerprint — record and emit.
                    dedup_map.insert(fp.clone(), now);
                    deduped.push(anomaly);
                }
            }

            // Prune stale entries to bound map size.
            // Simple strategy: if the map exceeds 10,000 entries, drain all entries
            // that are older than dedup_window (they can no longer suppress anything).
            // If the map is still >10,000 after TTL pruning, drain to 5,000 by
            // removing the oldest half (approximate LRU by re-collecting with a cutoff).
            const MAX_DEDUP_ENTRIES: usize = 10_000;
            if dedup_map.len() > MAX_DEDUP_ENTRIES {
                // First pass: remove clearly stale entries.
                dedup_map.retain(|_, last_seen| now.duration_since(*last_seen) < dedup_window);

                // Second pass: if still over limit, keep only the most-recent 5,000.
                if dedup_map.len() > MAX_DEDUP_ENTRIES {
                    // Collect entries sorted by last_seen descending, keep top 5,000.
                    let mut entries: Vec<(String, Instant)> = dedup_map.drain().collect();
                    entries.sort_unstable_by_key(|entry| std::cmp::Reverse(entry.1)); // newest first
                    entries.truncate(MAX_DEDUP_ENTRIES / 2);
                    dedup_map.extend(entries);
                }
            }
        }

        // Req 6.2: amortized prune — runs every prune_interval_flows flows,
        // adding only one atomic increment to the per-flow hot path.
        self.maybe_prune();

        deduped
    }

    fn check_volume_anomaly(&self, flow: &ParsedFlow) -> Option<DetectedAnomaly> {
        if flow.bytes > self.thresholds.max_flow_bytes {
            let severity = if flow.bytes > self.thresholds.max_flow_bytes * 10 {
                5
            } else if flow.bytes > self.thresholds.max_flow_bytes * 5 {
                4
            } else if flow.bytes > self.thresholds.max_flow_bytes * 2 {
                3
            } else {
                2
            };

            metrics::inc_anomaly_detected(ANOMALY_TYPE_VOLUME); // Req 15.1
            return Some(DetectedAnomaly {
                anomaly_type: AnomalyType::VolumeAnomaly,
                src_ip: flow.src_ip.to_string(),
                dst_ip: flow.dst_ip.to_string(),
                dst_port: flow.dst_port,
                protocol: flow.protocol,
                bytes: flow.bytes,
                packets: flow.packets,
                severity,
                fingerprint: DetectedAnomaly::fingerprint_for(
                    "VolumeAnomaly",
                    &flow.src_ip.to_string(),
                    &flow.dst_ip.to_string(),
                    flow.dst_port,
                    flow.protocol,
                    current_time_bucket(self.thresholds.dedup_window),
                ),
                description: format!(
                    "Large data transfer: {} MB (threshold: {} MB)",
                    flow.bytes / 1_000_000,
                    self.thresholds.max_flow_bytes / 1_000_000
                ),
                timestamp: Instant::now(),
            });
        }
        None
    }

    fn check_port_anomaly(&self, flow: &ParsedFlow) -> Option<DetectedAnomaly> {
        // Skip safe ports
        if self.thresholds.safe_ports.contains(&flow.dst_port) {
            return None;
        }

        // Flag high ports with significant traffic
        if flow.dst_port > self.thresholds.suspicious_port_threshold && flow.bytes > 10_000_000
        // 10 MB
        {
            metrics::inc_anomaly_detected(ANOMALY_TYPE_PORT); // Req 15.1
            return Some(DetectedAnomaly {
                anomaly_type: AnomalyType::PortAnomaly,
                src_ip: flow.src_ip.to_string(),
                dst_ip: flow.dst_ip.to_string(),
                dst_port: flow.dst_port,
                protocol: flow.protocol,
                bytes: flow.bytes,
                packets: flow.packets,
                severity: 3,
                fingerprint: DetectedAnomaly::fingerprint_for(
                    "PortAnomaly",
                    &flow.src_ip.to_string(),
                    &flow.dst_ip.to_string(),
                    flow.dst_port,
                    flow.protocol,
                    current_time_bucket(self.thresholds.dedup_window),
                ),
                description: format!(
                    "Large traffic to high port {}: {} MB",
                    flow.dst_port,
                    flow.bytes / 1_000_000
                ),
                timestamp: Instant::now(),
            });
        }
        None
    }

    fn check_protocol_anomaly(&self, flow: &ParsedFlow) -> Option<DetectedAnomaly> {
        if self
            .thresholds
            .suspicious_protocols
            .contains(&flow.protocol)
        {
            metrics::inc_anomaly_detected(ANOMALY_TYPE_PROTOCOL); // Req 15.1
            return Some(DetectedAnomaly {
                anomaly_type: AnomalyType::ProtocolAnomaly,
                src_ip: flow.src_ip.to_string(),
                dst_ip: flow.dst_ip.to_string(),
                dst_port: flow.dst_port,
                protocol: flow.protocol,
                bytes: flow.bytes,
                packets: flow.packets,
                severity: 4,
                fingerprint: DetectedAnomaly::fingerprint_for(
                    "ProtocolAnomaly",
                    &flow.src_ip.to_string(),
                    &flow.dst_ip.to_string(),
                    flow.dst_port,
                    flow.protocol,
                    current_time_bucket(self.thresholds.dedup_window),
                ),
                description: format!(
                    "Suspicious protocol {} detected (GRE/ESP/AH tunneling)",
                    flow.protocol
                ),
                timestamp: Instant::now(),
            });
        }
        None
    }

    fn check_scan_pattern(&self, flow: &ParsedFlow) -> Option<DetectedAnomaly> {
        // Req 3 (safe-port filter): flows to safe ports never increment the scan count
        // and never trigger a ScanPattern.
        if self.thresholds.scan_safe_ports.contains(&flow.dst_port) {
            metrics::inc_anomaly_suppressed(SuppressReason::SafePort); // Req 15.2
            return None;
        }

        if let Ok(mut tracker) = self.scan_tracker.write() {
            let now = Instant::now();
            let entry = tracker.entry(flow.src_ip).or_insert(ScanState {
                count: 0,
                window_start: now,
                cooldown_until: None,
                last_updated: now,
            });

            // Window reset: if elapsed time since window_start >= scan_window,
            // start a new window (Req 1 — counting window)
            if now.duration_since(entry.window_start) >= self.thresholds.scan_window {
                entry.count = 0;
                entry.window_start = now;
                entry.cooldown_until = None;
            }

            // Increment the non-safe-port flow counter
            entry.count += 1;
            entry.last_updated = now;

            // Req 2 (cooldown check): if within cooldown, suppress and return None
            if let Some(cooldown_until) = entry.cooldown_until {
                if now < cooldown_until {
                    metrics::inc_anomaly_suppressed(SuppressReason::Cooldown); // Req 15.2
                    return None;
                }
            }

            // Req 1.2 / 16.1: trigger only when count > scan_flow_threshold (strictly greater)
            if entry.count > self.thresholds.scan_flow_threshold {
                // Req 2.1: set cooldown so subsequent flows from this source are suppressed
                entry.cooldown_until = Some(now + self.thresholds.scan_cooldown);

                // Req 9: magnitude-scaled severity (count vs scan_flow_threshold)
                let severity = self
                    .scaled_severity(
                        entry.count as f64,
                        self.thresholds.scan_flow_threshold as f64,
                    )
                    .unwrap_or(1);

                metrics::inc_anomaly_detected(ANOMALY_TYPE_SCAN); // Req 15.1
                return Some(DetectedAnomaly {
                    anomaly_type: AnomalyType::ScanPattern,
                    src_ip: flow.src_ip.to_string(),
                    dst_ip: flow.dst_ip.to_string(),
                    dst_port: flow.dst_port,
                    protocol: flow.protocol,
                    bytes: flow.bytes,
                    packets: flow.packets,
                    severity,
                    fingerprint: DetectedAnomaly::fingerprint_for(
                        "ScanPattern",
                        &flow.src_ip.to_string(),
                        &flow.dst_ip.to_string(),
                        flow.dst_port,
                        flow.protocol,
                        current_time_bucket(self.thresholds.dedup_window),
                    ),
                    description: format!(
                        "Possible port scan from {}: {} connections in {} seconds",
                        flow.src_ip,
                        entry.count,
                        self.thresholds.scan_window.as_secs()
                    ),
                    timestamp: Instant::now(),
                });
            }
        }
        None
    }

    fn check_adaptive_anomaly(&self, flow: &ParsedFlow) -> Option<DetectedAnomaly> {
        // [2026-06-06] Codex
        // CHANGE  : Use Ipv4Addr as the EWMA tracker key.
        // REASON  : Removes a per-flow String allocation from the
        //           Z-score detection path.
        // IMPACT  : EWMA tracker lookup is allocation-free.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
        let value = flow.bytes as f64;

        if let Ok(mut tracker_map) = self.ewma_tracker.write() {
            let tracker = tracker_map
                .entry(flow.src_ip)
                // Initialize with small alpha (0.1) for smoothing history
                .or_insert(EwmaTracker::new(0.1));

            // Calculate Z-Score BEFORE update (detect deviation from PREVIOUS baseline)
            let z_score = tracker.z_score(value);

            // Update stats
            tracker.update(value);

            // If Z-Score > Threshold, it's a statistical anomaly
            // Req 4: noise floor — strictly-greater-than rate_burst_min_bytes (default 10 MB).
            // A flow of exactly 10 MB does NOT fire (Req 4.2).
            if z_score > self.thresholds.z_score_threshold {
                if value <= self.thresholds.rate_burst_min_bytes as f64 {
                    // Req 15.2: noise-floor suppression counter
                    metrics::inc_anomaly_suppressed(SuppressReason::NoiseFloor);
                } else {
                    // Req 9: scale severity by z-score magnitude vs z_score_threshold
                    let severity = self
                        .scaled_severity(z_score, self.thresholds.z_score_threshold)
                        .unwrap_or(1);

                    metrics::inc_anomaly_detected(ANOMALY_TYPE_RATE_BURST); // Req 15.1
                    return Some(DetectedAnomaly {
                        anomaly_type: AnomalyType::RateBurstAnomaly,
                        src_ip: flow.src_ip.to_string(),
                        dst_ip: flow.dst_ip.to_string(),
                        dst_port: flow.dst_port,
                        protocol: flow.protocol,
                        bytes: flow.bytes,
                        packets: flow.packets,
                        severity,
                        fingerprint: DetectedAnomaly::fingerprint_for(
                            "RateBurstAnomaly",
                            &flow.src_ip.to_string(),
                            &flow.dst_ip.to_string(),
                            flow.dst_port,
                            flow.protocol,
                            current_time_bucket(self.thresholds.dedup_window),
                        ),
                        description: format!(
                            "Statistical Burst Detected! Z-Score: {:.2} (Mean: {:.2} MB)",
                            z_score,
                            tracker.mean / 1_000_000.0
                        ),
                        timestamp: Instant::now(),
                    });
                }
            }
        }
        None
    }

    fn check_seasonal_anomaly(&self, flow: &ParsedFlow) -> Option<DetectedAnomaly> {
        // [2026-06-06] Codex
        // CHANGE  : Use Ipv4Addr as the Holt-Winters tracker key.
        // REASON  : Removes a per-flow String allocation from the
        //           seasonal baseline path.
        // IMPACT  : Holt-Winters lookup is allocation-free.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
        let value = flow.bytes as f64;
        let now = chrono::Utc::now();
        let hour = now.hour() as u8;

        if let Ok(mut tracker_map) = self.holt_winters_tracker.write() {
            let tracker = tracker_map
                .entry(flow.src_ip)
                .or_insert_with(|| HoltWinters::new(24));

            // Get prediction for CURRENT hour (based on previous days)
            // Steps ahead = 0, current step = current hour (to get seasonal index)
            let predicted = tracker.predict_step(0, hour as usize);

            // Update model with NEW data (learn pattern)
            tracker.update(value, hour as usize);

            if tracker.sample_count < 24 {
                // Learning phase (need at least 24 hours to have seasonal data)
                return None;
            }

            // Calculate deviation
            // Avoid division by zero/small numbers
            let baseline = predicted.max(100_000.0);

            // Check if deviation exceeds threshold
            let deviation = (value - predicted).abs();
            let deviation_ratio = deviation / baseline;

            if deviation_ratio > self.thresholds.seasonal_deviation_threshold {
                if value <= self.thresholds.seasonal_min_bytes as f64 {
                    // Req 15.2: noise-floor suppression counter
                    metrics::inc_anomaly_suppressed(SuppressReason::NoiseFloor);
                } else {
                    // Req 9: scale severity by deviation_ratio vs seasonal_deviation_threshold
                    let severity = self
                        .scaled_severity(
                            deviation_ratio,
                            self.thresholds.seasonal_deviation_threshold,
                        )
                        .unwrap_or(1);

                    metrics::inc_anomaly_detected(ANOMALY_TYPE_SEASONAL); // Req 15.1
                    return Some(DetectedAnomaly {
                        anomaly_type: AnomalyType::SeasonalAnomaly,
                        src_ip: flow.src_ip.to_string(),
                        dst_ip: flow.dst_ip.to_string(),
                        dst_port: flow.dst_port,
                        protocol: flow.protocol,
                        bytes: flow.bytes,
                        packets: flow.packets,
                        severity,
                        fingerprint: DetectedAnomaly::fingerprint_for(
                            "SeasonalAnomaly",
                            &flow.src_ip.to_string(),
                            &flow.dst_ip.to_string(),
                            flow.dst_port,
                            flow.protocol,
                            current_time_bucket(self.thresholds.dedup_window),
                        ),
                        description: format!(
                            "Seasonal Anomaly! Traffic {:.2} MB vs Expected {:.2} MB (Ratio: {:.1}x)",
                            value / 1_000_000.0,
                            predicted / 1_000_000.0,
                            deviation_ratio
                        ),
                        timestamp: Instant::now(),
                    });
                }
            }
        }
        None
    }

    /// Compute a magnitude-scaled severity in 1..=5 for a measurement that exceeds its threshold.
    ///
    /// Returns `None` when `measured <= threshold` (zero or negative deviation — no anomaly).
    /// Returns `Some(1..=5)` for any positive deviation, clamped so it never leaves that range.
    ///
    /// Formula (Req 9.1, 9.2, 9.3):
    ///   ratio = measured / max(threshold, ε)
    ///   steps = floor(log_{severity_scale_step}(ratio / severity_scale_base))
    ///   severity = clamp(steps + 1, 1, 5)
    fn scaled_severity(&self, measured: f64, threshold: f64) -> Option<u8> {
        if measured <= threshold {
            return None; // Req 9.2: no severity at zero deviation
        }
        let ratio = measured / threshold.max(f64::EPSILON);
        let base = self.thresholds.severity_scale_base.max(f64::EPSILON);
        let step = self.thresholds.severity_scale_step.max(1.0 + f64::EPSILON);
        let steps = (ratio / base).log(step).floor() as i64;
        Some((steps + 1).clamp(1, 5) as u8) // Req 9.2, 9.3: always within 1..=5
    }

    /// Amortized prune trigger (Req 6.2).
    ///
    /// Increments `flows_since_prune` atomically on every call. When the counter
    /// reaches `prune_interval_flows`, the counter is reset to 0 and
    /// `prune_trackers()` is invoked. This adds exactly one atomic operation to
    /// the per-flow hot path instead of per-flow lock acquisition.
    fn maybe_prune(&self) {
        let prev = self.flows_since_prune.fetch_add(1, Ordering::Relaxed);
        if prev + 1 >= self.thresholds.prune_interval_flows {
            self.flows_since_prune.store(0, Ordering::Relaxed);
            self.prune_trackers();
        }
    }

    /// TTL + LRU prune sweep for all three tracker maps (Req 6.1, 6.3, 6.4).
    ///
    /// For each tracker:
    ///   1. **TTL pass**: remove entries where `last_updated.elapsed() > tracker_ttl`.
    ///   2. **LRU eviction**: if `len() > tracker_max_entries`, sort by
    ///      `last_updated` ascending and remove the oldest entries until
    ///      `len() == tracker_max_entries`.
    ///
    /// Each tracker map is locked independently to minimise contention.
    /// TODO (task 7.2): update tracker-size gauges after each sweep.
    fn prune_trackers(&self) {
        let ttl = self.thresholds.tracker_ttl;
        let max_entries = self.thresholds.tracker_max_entries;

        // --- scan_tracker ---
        if let Ok(mut map) = self.scan_tracker.write() {
            // TTL pass
            map.retain(|_, state| state.last_updated.elapsed() <= ttl);
            // LRU eviction
            if map.len() > max_entries {
                let mut entries: Vec<(Ipv4Addr, std::time::Instant)> = map
                    .iter()
                    .map(|(ip, state)| (*ip, state.last_updated))
                    .collect();
                // Sort oldest first
                entries.sort_unstable_by_key(|(_, lu)| *lu);
                let to_remove = map.len() - max_entries;
                for (ip, _) in entries.into_iter().take(to_remove) {
                    map.remove(&ip);
                }
            }
            // Req 15.3: update scan tracker-size gauge after prune sweep
            metrics::set_tracker_size(TrackerKind::Scan, map.len() as u64);
        }

        // --- ewma_tracker ---
        if let Ok(mut map) = self.ewma_tracker.write() {
            // TTL pass
            map.retain(|_, tracker| tracker.last_updated.elapsed() <= ttl);
            // LRU eviction
            if map.len() > max_entries {
                let mut entries: Vec<(Ipv4Addr, std::time::Instant)> = map
                    .iter()
                    .map(|(ip, tracker)| (*ip, tracker.last_updated))
                    .collect();
                entries.sort_unstable_by_key(|(_, lu)| *lu);
                let to_remove = map.len() - max_entries;
                for (ip, _) in entries.into_iter().take(to_remove) {
                    map.remove(&ip);
                }
            }
            // Req 15.3: update EWMA tracker-size gauge after prune sweep
            metrics::set_tracker_size(TrackerKind::Ewma, map.len() as u64);
        }

        // --- holt_winters_tracker ---
        if let Ok(mut map) = self.holt_winters_tracker.write() {
            // TTL pass
            map.retain(|_, hw| hw.last_updated.elapsed() <= ttl);
            // LRU eviction
            if map.len() > max_entries {
                let mut entries: Vec<(Ipv4Addr, std::time::Instant)> =
                    map.iter().map(|(ip, hw)| (*ip, hw.last_updated)).collect();
                entries.sort_unstable_by_key(|(_, lu)| *lu);
                let to_remove = map.len() - max_entries;
                for (ip, _) in entries.into_iter().take(to_remove) {
                    map.remove(&ip);
                }
            }
            // Req 15.3: update Holt-Winters tracker-size gauge after prune sweep
            metrics::set_tracker_size(TrackerKind::HoltWinters, map.len() as u64);
        }
    }

    /// Get recent anomalies for API query.
    ///
    /// NOTE: Since task 5.3 (`recent_anomalies` is now a fingerprint -> last-seen map for
    /// engine-level dedup), this method can no longer reconstruct full `DetectedAnomaly`
    /// structs from the map. It returns an empty Vec to preserve the existing call-site
    /// contract (main.rs calls `get_recent_anomalies(100)` and serialises the result).
    /// The canonical source of persisted anomalies is the AI_Pipeline database via RabbitMQ
    /// consumer (single authoritative ingestion path, Req 11.1).
    #[allow(dead_code)]
    pub fn get_recent_anomalies(&self, _limit: usize) -> Vec<DetectedAnomaly> {
        Vec::new()
    }

    /// Get anomaly statistics.
    ///
    /// NOTE: Since task 5.3 the backing store is a fingerprint -> last-seen map and no
    /// longer holds typed `DetectedAnomaly` values. Returns an empty map to preserve
    /// the existing signature; callers that needed per-type counts should use the
    /// Prometheus metrics added in task 7.
    #[allow(dead_code)]
    pub fn get_stats(&self) -> HashMap<String, usize> {
        HashMap::new()
    }
}

impl Default for FlowAnomalyDetector {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::Ipv4Addr;

    fn create_test_flow(bytes: u64, dst_port: u16, protocol: u8) -> ParsedFlow {
        ParsedFlow {
            src_ip: Ipv4Addr::new(192, 168, 1, 100),
            dst_ip: Ipv4Addr::new(8, 8, 8, 8),
            src_port: 12345,
            dst_port,
            protocol,
            bytes,
            packets: (bytes / 1500) as u32,
            tcp_flags: 0,
            timestamp: 0,
            exporter: Ipv4Addr::new(10, 0, 0, 1),
            nas_id: None,
        }
    }

    #[test]
    fn test_volume_anomaly_detection() {
        let detector = FlowAnomalyDetector::new();
        let flow = create_test_flow(500_000_000, 443, 6); // 500 MB

        let anomalies = detector.check_flow(&flow);
        assert!(!anomalies.is_empty());
        assert_eq!(anomalies[0].anomaly_type, AnomalyType::VolumeAnomaly);
    }

    #[test]
    fn test_adaptive_ewma_detection() {
        let detector = FlowAnomalyDetector::new();

        // 1. Train with "Normal" Traffic (10MB flows)
        for _ in 0..50 {
            let flow = create_test_flow(10_000_000, 443, 6);
            detector.check_flow(&flow);
        }

        // 2. Inject Spike (150MB flow - should trigger Z-score)
        let spike_flow = create_test_flow(150_000_000, 443, 6);
        let anomalies = detector.check_flow(&spike_flow);

        // Should detect Volume AND RateBurst
        let burst_detected = anomalies
            .iter()
            .any(|a| a.anomaly_type == AnomalyType::RateBurstAnomaly);
        assert!(
            burst_detected,
            "EWMA should detect 150MB spike after 10MB baseline"
        );
    }

    #[test]
    fn test_seasonal_anomaly_detection() {
        // [CONFIG] Lower threshold for easier testing
        let thresholds = AnomalyThresholds {
            seasonal_deviation_threshold: 2.0,
            ..Default::default()
        };

        let detector = FlowAnomalyDetector::with_thresholds(thresholds);
        let now_hour = chrono::Utc::now().hour() as u8;

        // 1. Train Seasonality: High traffic (50MB) at current hour
        // Need >= 24 samples to pass learning phase
        for _ in 0..30 {
            let flow = create_test_flow(50_000_000, 443, 6);

            // Manually update internal state to bypass 'check_flow' logic
            // which might rely on system time for logic other than update
            if let Ok(mut tracker_map) = detector.holt_winters_tracker.write() {
                // [2026-06-06] Codex
                // CHANGE  : Insert with Ipv4Addr to match the new tracker
                //           key type introduced for the hot-path optimization.
                // REASON  : The test directly touches the internal tracker
                //           map and must agree with the production key type.
                // IMPACT  : No behavioural change to the test contract.
                // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
                let tracker = tracker_map
                    .entry(flow.src_ip)
                    .or_insert(HoltWinters::new(24));
                tracker.update(50_000_000.0, now_hour as usize);
            }
        }

        // 2. Test: Sudden Drop to 1MB (should be anomaly vs 50MB expected)
        // Wait... 1MB vs 50MB is 50x deviation? No, (1-50)/50 = 0.98. Ratio is deviation/baseline.
        // Deviation = |1 - 50| = 49. Base = 50. Ratio = 0.98.
        // 0.98 < 2.0. This won't trigger with ratio > 2.0.

        // Use Spike instead: expected 10MB, actual 500MB.
        // Deviation = 490. Base = 10. Ratio = 49.0 > 2.0.

        // Re-train: Low traffic (2MB)
        {
            if let Ok(mut tracker_map) = detector.holt_winters_tracker.write() {
                tracker_map.clear(); // Reset
            }
        }

        // Train 2MB for 30 cycles
        for _ in 0..30 {
            let flow = create_test_flow(2_000_000, 443, 6);
            if let Ok(mut tracker_map) = detector.holt_winters_tracker.write() {
                // [2026-06-06] Codex
                // CHANGE  : Insert with Ipv4Addr to match the new tracker
                //           key type introduced for the hot-path optimization.
                // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
                let tracker = tracker_map
                    .entry(flow.src_ip)
                    .or_insert(HoltWinters::new(24));
                tracker.update(2_000_000.0, now_hour as usize);
            }
        }

        // 3. Inject Spike: 200MB (Ratio: ~100x)
        let spike_flow = create_test_flow(200_000_000, 443, 6);
        let anomalies = detector.check_flow(&spike_flow);

        let seasonal_detected = anomalies
            .iter()
            .any(|a| a.anomaly_type == AnomalyType::SeasonalAnomaly);

        assert!(
            seasonal_detected,
            "Holt-Winters should detect 200MB spike after 2MB seasonal baseline"
        );
    }

    #[test]
    fn test_normal_traffic_no_anomaly() {
        let detector = FlowAnomalyDetector::new();
        let flow = create_test_flow(1_000_000, 443, 6); // 1 MB HTTPS

        let anomalies = detector.check_flow(&flow);
        assert!(anomalies.is_empty());
    }

    #[test]
    fn test_port_anomaly_detection() {
        let detector = FlowAnomalyDetector::new();
        // High port (22222) with large traffic (15MB)
        let flow = create_test_flow(15_000_000, 22222, 6);

        let anomalies = detector.check_flow(&flow);
        let port_anomaly = anomalies
            .iter()
            .find(|a| a.anomaly_type == AnomalyType::PortAnomaly);

        assert!(
            port_anomaly.is_some(),
            "Should detect large traffic on high port"
        );
        assert_eq!(port_anomaly.unwrap().dst_port, 22222);
    }

    #[test]
    fn test_protocol_anomaly_detection() {
        let detector = FlowAnomalyDetector::new();
        // GRE Protocol (47)
        let flow = create_test_flow(1_000, 443, 47);

        let anomalies = detector.check_flow(&flow);
        let proto_anomaly = anomalies
            .iter()
            .find(|a| a.anomaly_type == AnomalyType::ProtocolAnomaly);

        assert!(
            proto_anomaly.is_some(),
            "Should detect suspicious protocol (GRE)"
        );
        assert_eq!(proto_anomaly.unwrap().protocol, 47);
    }

    #[test]
    fn test_scan_pattern_detection() {
        // Use a custom low threshold so this test runs quickly (>100 flows triggers)
        let thresholds = AnomalyThresholds {
            scan_flow_threshold: 100,
            scan_safe_ports: vec![80, 443, 53, 8000, 8080, 8443],
            ..Default::default()
        };
        let detector = FlowAnomalyDetector::with_thresholds(thresholds);

        // Send 102 flows to non-safe ports; the 101st flow exceeds the threshold of 100.
        // Collect all anomalies across all flows to find the scan detection.
        let mut all_scan_anomalies: Vec<DetectedAnomaly> = Vec::new();
        for i in 0..102u16 {
            let flow = create_test_flow(100, 1000 + i, 6); // port 1000+ is not a safe port
            let anomalies = detector.check_flow(&flow);
            for a in anomalies {
                if a.anomaly_type == AnomalyType::ScanPattern {
                    all_scan_anomalies.push(a);
                }
            }
        }

        assert!(
            !all_scan_anomalies.is_empty(),
            "Should detect scan pattern after exceeding scan_flow_threshold"
        );
        assert!(
            all_scan_anomalies[0].description.contains("connections"),
            "Description should mention connections count"
        );
    }
}

/// Property 9: Config fallback resolution
///
/// For any environment value for a threshold setting, the resolved threshold
/// equals the parsed value when the input is valid, and equals the documented
/// default when the input is missing or invalid.
///
/// **Validates: Requirements 8.3**
#[cfg(test)]
mod property_tests_config_fallback {
    use super::*;
    use proptest::prelude::*;
    use std::sync::Mutex;

    /// Serialise all env-var tests to prevent cross-test interference.
    /// Env vars are process-global; parallel tests that set different values
    /// for the same key would race without this guard.
    static ENV_MUTEX: Mutex<()> = Mutex::new(());

    // ── helpers ───────────────────────────────────────────────────────────────

    /// Remove a list of env vars.
    /// SAFETY: tests hold `ENV_MUTEX`, serialising all env mutations so there
    /// is no concurrent access to the environment from other test threads.
    fn remove_env_vars(keys: &[&str]) {
        for k in keys {
            // SAFETY: guarded by ENV_MUTEX across all tests in this module.
            unsafe { std::env::remove_var(k) };
        }
    }

    // ── Property 9 — usize fields ────────────────────────────────────────────

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// Valid ANOMALY_SCAN_FLOW_THRESHOLD → from_env() returns the parsed value.
        #[test]
        fn prop9_scan_flow_threshold_valid(v in 1usize..=1_000_000usize) {
            let _guard = ENV_MUTEX.lock().unwrap();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_SCAN_FLOW_THRESHOLD", v.to_string()) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_SCAN_FLOW_THRESHOLD") };
            prop_assert_eq!(t.scan_flow_threshold, v);
        }

        /// Valid ANOMALY_TRACKER_MAX_ENTRIES → from_env() returns the parsed value.
        #[test]
        fn prop9_tracker_max_entries_valid(v in 1usize..=500_000usize) {
            let _guard = ENV_MUTEX.lock().unwrap();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_TRACKER_MAX_ENTRIES", v.to_string()) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_TRACKER_MAX_ENTRIES") };
            prop_assert_eq!(t.tracker_max_entries, v);
        }
    }

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// Valid ANOMALY_SCAN_WINDOW_SECS → from_env() returns Duration::from_secs(v).
        #[test]
        fn prop9_scan_window_valid(v in 1u64..=86400u64) {
            let _guard = ENV_MUTEX.lock().unwrap();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_SCAN_WINDOW_SECS", v.to_string()) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_SCAN_WINDOW_SECS") };
            prop_assert_eq!(t.scan_window, Duration::from_secs(v));
        }

        /// Valid ANOMALY_SCAN_COOLDOWN_SECS → from_env() returns Duration::from_secs(v).
        #[test]
        fn prop9_scan_cooldown_valid(v in 1u64..=86400u64) {
            let _guard = ENV_MUTEX.lock().unwrap();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_SCAN_COOLDOWN_SECS", v.to_string()) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_SCAN_COOLDOWN_SECS") };
            prop_assert_eq!(t.scan_cooldown, Duration::from_secs(v));
        }

        /// Valid ANOMALY_TRACKER_TTL_SECS → from_env() returns Duration::from_secs(v).
        #[test]
        fn prop9_tracker_ttl_valid(v in 1u64..=86400u64) {
            let _guard = ENV_MUTEX.lock().unwrap();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_TRACKER_TTL_SECS", v.to_string()) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_TRACKER_TTL_SECS") };
            prop_assert_eq!(t.tracker_ttl, Duration::from_secs(v));
        }

        /// Valid ANOMALY_DEDUP_WINDOW_SECS → from_env() returns Duration::from_secs(v).
        #[test]
        fn prop9_dedup_window_valid(v in 1u64..=86400u64) {
            let _guard = ENV_MUTEX.lock().unwrap();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_DEDUP_WINDOW_SECS", v.to_string()) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_DEDUP_WINDOW_SECS") };
            prop_assert_eq!(t.dedup_window, Duration::from_secs(v));
        }
    }

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// Valid ANOMALY_RATE_BURST_MIN_BYTES → from_env() returns the parsed value.
        #[test]
        fn prop9_rate_burst_min_bytes_valid(v in 1u64..=100_000_000_000u64) {
            let _guard = ENV_MUTEX.lock().unwrap();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_RATE_BURST_MIN_BYTES", v.to_string()) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_RATE_BURST_MIN_BYTES") };
            prop_assert_eq!(t.rate_burst_min_bytes, v);
        }

        /// Valid ANOMALY_SEASONAL_MIN_BYTES → from_env() returns the parsed value.
        #[test]
        fn prop9_seasonal_min_bytes_valid(v in 1u64..=100_000_000_000u64) {
            let _guard = ENV_MUTEX.lock().unwrap();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_SEASONAL_MIN_BYTES", v.to_string()) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_SEASONAL_MIN_BYTES") };
            prop_assert_eq!(t.seasonal_min_bytes, v);
        }

        /// Valid ANOMALY_PRUNE_INTERVAL_FLOWS → from_env() returns the parsed value.
        #[test]
        fn prop9_prune_interval_flows_valid(v in 1u64..=1_000_000u64) {
            let _guard = ENV_MUTEX.lock().unwrap();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_PRUNE_INTERVAL_FLOWS", v.to_string()) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_PRUNE_INTERVAL_FLOWS") };
            prop_assert_eq!(t.prune_interval_flows, v);
        }
    }

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// Valid ANOMALY_SEVERITY_SCALE_BASE → from_env() returns the parsed value.
        /// Uses a representable f64 range that round-trips through Display/FromStr.
        #[test]
        fn prop9_severity_scale_base_valid(v in 0.01f64..=100.0f64) {
            let _guard = ENV_MUTEX.lock().unwrap();
            // Serialize via the same Display path that from_env reads back via parse::<f64>()
            let s = v.to_string();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_SEVERITY_SCALE_BASE", &s) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_SEVERITY_SCALE_BASE") };
            // Compare via the re-parsed value to avoid float representation mismatches
            let expected: f64 = s.parse().unwrap();
            prop_assert!((t.severity_scale_base - expected).abs() < f64::EPSILON * 1000.0,
                "severity_scale_base mismatch: got {}, expected {}", t.severity_scale_base, expected);
        }

        /// Valid ANOMALY_SEVERITY_SCALE_STEP → from_env() returns the parsed value.
        #[test]
        fn prop9_severity_scale_step_valid(v in 1.01f64..=100.0f64) {
            let _guard = ENV_MUTEX.lock().unwrap();
            let s = v.to_string();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_SEVERITY_SCALE_STEP", &s) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_SEVERITY_SCALE_STEP") };
            let expected: f64 = s.parse().unwrap();
            prop_assert!((t.severity_scale_step - expected).abs() < f64::EPSILON * 1000.0,
                "severity_scale_step mismatch: got {}, expected {}", t.severity_scale_step, expected);
        }
    }

    // ── Property 9 — missing env var → documented default ────────────────────

    #[test]
    fn prop9_missing_env_vars_return_defaults() {
        let _guard = ENV_MUTEX.lock().unwrap();
        remove_env_vars(&[
            "ANOMALY_SCAN_FLOW_THRESHOLD",
            "ANOMALY_SCAN_WINDOW_SECS",
            "ANOMALY_SCAN_COOLDOWN_SECS",
            "ANOMALY_RATE_BURST_MIN_BYTES",
            "ANOMALY_SEASONAL_MIN_BYTES",
            "ANOMALY_TRACKER_TTL_SECS",
            "ANOMALY_TRACKER_MAX_ENTRIES",
            "ANOMALY_PRUNE_INTERVAL_FLOWS",
            "ANOMALY_SEVERITY_SCALE_BASE",
            "ANOMALY_SEVERITY_SCALE_STEP",
            "ANOMALY_DEDUP_WINDOW_SECS",
        ]);

        let t = AnomalyThresholds::from_env();

        assert_eq!(t.scan_flow_threshold, 10_000);
        assert_eq!(t.scan_window, Duration::from_secs(300));
        assert_eq!(t.scan_cooldown, Duration::from_secs(600));
        assert_eq!(t.rate_burst_min_bytes, 10_000_000);
        assert_eq!(t.seasonal_min_bytes, 5_000_000);
        assert_eq!(t.tracker_ttl, Duration::from_secs(3600));
        assert_eq!(t.tracker_max_entries, 50_000);
        assert_eq!(t.prune_interval_flows, 10_000);
        assert_eq!(t.severity_scale_base, 1.0);
        assert_eq!(t.severity_scale_step, 2.0);
        assert_eq!(t.dedup_window, Duration::from_secs(300));
    }

    // ── Property 9 — invalid env var → documented default ────────────────────

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// Any non-numeric string for ANOMALY_SCAN_FLOW_THRESHOLD → default 10_000.
        #[test]
        fn prop9_invalid_scan_flow_threshold_returns_default(
            bad in "[a-zA-Z!@#][a-zA-Z0-9 _\\-]{0,30}"
        ) {
            let _guard = ENV_MUTEX.lock().unwrap();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_SCAN_FLOW_THRESHOLD", &bad) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_SCAN_FLOW_THRESHOLD") };
            prop_assert_eq!(t.scan_flow_threshold, 10_000,
                "Expected default 10_000 for invalid input {:?}", bad);
        }

        /// Any non-numeric string for ANOMALY_SCAN_WINDOW_SECS → default 300s.
        #[test]
        fn prop9_invalid_scan_window_returns_default(
            bad in "[a-zA-Z!@#][a-zA-Z0-9 _\\-]{0,30}"
        ) {
            let _guard = ENV_MUTEX.lock().unwrap();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_SCAN_WINDOW_SECS", &bad) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_SCAN_WINDOW_SECS") };
            prop_assert_eq!(t.scan_window, Duration::from_secs(300),
                "Expected default 300s for invalid input {:?}", bad);
        }

        /// Any non-numeric string for ANOMALY_SCAN_COOLDOWN_SECS → default 600s.
        #[test]
        fn prop9_invalid_scan_cooldown_returns_default(
            bad in "[a-zA-Z!@#][a-zA-Z0-9 _\\-]{0,30}"
        ) {
            let _guard = ENV_MUTEX.lock().unwrap();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_SCAN_COOLDOWN_SECS", &bad) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_SCAN_COOLDOWN_SECS") };
            prop_assert_eq!(t.scan_cooldown, Duration::from_secs(600),
                "Expected default 600s for invalid input {:?}", bad);
        }

        /// Any non-numeric string for ANOMALY_RATE_BURST_MIN_BYTES → default 10_000_000.
        #[test]
        fn prop9_invalid_rate_burst_min_bytes_returns_default(
            bad in "[a-zA-Z!@#][a-zA-Z0-9 _\\-]{0,30}"
        ) {
            let _guard = ENV_MUTEX.lock().unwrap();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_RATE_BURST_MIN_BYTES", &bad) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_RATE_BURST_MIN_BYTES") };
            prop_assert_eq!(t.rate_burst_min_bytes, 10_000_000,
                "Expected default 10_000_000 for invalid input {:?}", bad);
        }

        /// Any non-numeric string for ANOMALY_SEASONAL_MIN_BYTES → default 5_000_000.
        #[test]
        fn prop9_invalid_seasonal_min_bytes_returns_default(
            bad in "[a-zA-Z!@#][a-zA-Z0-9 _\\-]{0,30}"
        ) {
            let _guard = ENV_MUTEX.lock().unwrap();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_SEASONAL_MIN_BYTES", &bad) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_SEASONAL_MIN_BYTES") };
            prop_assert_eq!(t.seasonal_min_bytes, 5_000_000,
                "Expected default 5_000_000 for invalid input {:?}", bad);
        }

        /// Any non-numeric string for ANOMALY_TRACKER_TTL_SECS → default 3600s.
        #[test]
        fn prop9_invalid_tracker_ttl_returns_default(
            bad in "[a-zA-Z!@#][a-zA-Z0-9 _\\-]{0,30}"
        ) {
            let _guard = ENV_MUTEX.lock().unwrap();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_TRACKER_TTL_SECS", &bad) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_TRACKER_TTL_SECS") };
            prop_assert_eq!(t.tracker_ttl, Duration::from_secs(3600),
                "Expected default 3600s for invalid input {:?}", bad);
        }

        /// Any non-numeric string for ANOMALY_TRACKER_MAX_ENTRIES → default 50_000.
        #[test]
        fn prop9_invalid_tracker_max_entries_returns_default(
            bad in "[a-zA-Z!@#][a-zA-Z0-9 _\\-]{0,30}"
        ) {
            let _guard = ENV_MUTEX.lock().unwrap();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_TRACKER_MAX_ENTRIES", &bad) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_TRACKER_MAX_ENTRIES") };
            prop_assert_eq!(t.tracker_max_entries, 50_000,
                "Expected default 50_000 for invalid input {:?}", bad);
        }

        /// Any non-numeric string for ANOMALY_PRUNE_INTERVAL_FLOWS → default 10_000.
        #[test]
        fn prop9_invalid_prune_interval_flows_returns_default(
            bad in "[a-zA-Z!@#][a-zA-Z0-9 _\\-]{0,30}"
        ) {
            let _guard = ENV_MUTEX.lock().unwrap();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_PRUNE_INTERVAL_FLOWS", &bad) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_PRUNE_INTERVAL_FLOWS") };
            prop_assert_eq!(t.prune_interval_flows, 10_000,
                "Expected default 10_000 for invalid input {:?}", bad);
        }

        /// Any non-numeric string for ANOMALY_SEVERITY_SCALE_BASE → default 1.0.
        #[test]
        fn prop9_invalid_severity_scale_base_returns_default(
            bad in "[a-zA-Z!@#][a-zA-Z0-9 _\\-]{0,30}"
        ) {
            let _guard = ENV_MUTEX.lock().unwrap();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_SEVERITY_SCALE_BASE", &bad) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_SEVERITY_SCALE_BASE") };
            prop_assert_eq!(t.severity_scale_base, 1.0,
                "Expected default 1.0 for invalid input {:?}", bad);
        }

        /// Any non-numeric string for ANOMALY_SEVERITY_SCALE_STEP → default 2.0.
        #[test]
        fn prop9_invalid_severity_scale_step_returns_default(
            bad in "[a-zA-Z!@#][a-zA-Z0-9 _\\-]{0,30}"
        ) {
            let _guard = ENV_MUTEX.lock().unwrap();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_SEVERITY_SCALE_STEP", &bad) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_SEVERITY_SCALE_STEP") };
            prop_assert_eq!(t.severity_scale_step, 2.0,
                "Expected default 2.0 for invalid input {:?}", bad);
        }

        /// Any non-numeric string for ANOMALY_DEDUP_WINDOW_SECS → default 300s.
        #[test]
        fn prop9_invalid_dedup_window_returns_default(
            bad in "[a-zA-Z!@#][a-zA-Z0-9 _\\-]{0,30}"
        ) {
            let _guard = ENV_MUTEX.lock().unwrap();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var("ANOMALY_DEDUP_WINDOW_SECS", &bad) };
            let t = AnomalyThresholds::from_env();
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var("ANOMALY_DEDUP_WINDOW_SECS") };
            prop_assert_eq!(t.dedup_window, Duration::from_secs(300),
                "Expected default 300s for invalid input {:?}", bad);
        }
    }

    // ── Property 9 — empty string → documented default ───────────────────────

    #[test]
    fn prop9_empty_string_env_vars_return_defaults() {
        let _guard = ENV_MUTEX.lock().unwrap();
        let keys = [
            "ANOMALY_SCAN_FLOW_THRESHOLD",
            "ANOMALY_SCAN_WINDOW_SECS",
            "ANOMALY_SCAN_COOLDOWN_SECS",
            "ANOMALY_RATE_BURST_MIN_BYTES",
            "ANOMALY_SEASONAL_MIN_BYTES",
            "ANOMALY_TRACKER_TTL_SECS",
            "ANOMALY_TRACKER_MAX_ENTRIES",
            "ANOMALY_PRUNE_INTERVAL_FLOWS",
            "ANOMALY_SEVERITY_SCALE_BASE",
            "ANOMALY_SEVERITY_SCALE_STEP",
            "ANOMALY_DEDUP_WINDOW_SECS",
        ];
        for k in keys {
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::set_var(k, "") };
        }

        let t = AnomalyThresholds::from_env();

        for k in keys {
            // SAFETY: guarded by ENV_MUTEX; no concurrent env mutation.
            unsafe { std::env::remove_var(k) };
        }

        assert_eq!(t.scan_flow_threshold, 10_000);
        assert_eq!(t.scan_window, Duration::from_secs(300));
        assert_eq!(t.scan_cooldown, Duration::from_secs(600));
        assert_eq!(t.rate_burst_min_bytes, 10_000_000);
        assert_eq!(t.seasonal_min_bytes, 5_000_000);
        assert_eq!(t.tracker_ttl, Duration::from_secs(3600));
        assert_eq!(t.tracker_max_entries, 50_000);
        assert_eq!(t.prune_interval_flows, 10_000);
        assert_eq!(t.severity_scale_base, 1.0);
        assert_eq!(t.severity_scale_step, 2.0);
        assert_eq!(t.dedup_window, Duration::from_secs(300));
    }
}

/// Property 1: Scan threshold calibration
///
/// For any source IP and any non-safe-port flow count `n` within the scan window,
/// the Anomaly_Engine raises a `ScanPattern` anomaly if and only if
/// `n > scan_flow_threshold` (default 10000); counts in the calibration band
/// `[2001, scan_flow_threshold]` raise none.
///
/// **Validates: Requirements 1.1, 1.2, 1.3, 16.1**
#[cfg(test)]
mod property_tests_scan_threshold {
    use super::*;
    use proptest::prelude::*;

    // ── helpers ───────────────────────────────────────────────────────────────

    /// Build a non-safe-port flow from the given source IP with a small byte
    /// count so that no VolumeAnomaly or other detector fires.
    /// Port 9999 is not in the default safe-port set [80,443,53,8000,8080,8443].
    fn make_scan_flow(src_ip: Ipv4Addr, dst_port: u16) -> ParsedFlow {
        ParsedFlow {
            src_ip,
            dst_ip: Ipv4Addr::new(10, 0, 0, 1),
            src_port: 12345,
            dst_port,
            protocol: 6, // TCP
            bytes: 100,  // tiny — well below all noise floors
            packets: 1,
            tcp_flags: 0,
            timestamp: 0,
            exporter: Ipv4Addr::new(10, 0, 0, 254),
            nas_id: None,
        }
    }

    /// Send exactly `count` non-safe-port flows to `detector` from `src_ip`
    /// and return `true` if any of them produced a `ScanPattern` anomaly.
    fn inject_flows_and_detect(
        detector: &FlowAnomalyDetector,
        src_ip: Ipv4Addr,
        count: usize,
    ) -> bool {
        // Use port 9999 for every flow — it is guaranteed to not be in the
        // default safe-port set [80, 443, 53, 8000, 8080, 8443].
        // This ensures every injected flow increments the scan counter.
        for _ in 0..count {
            let flow = make_scan_flow(src_ip, 9999);
            let anomalies = detector.check_flow(&flow);
            if anomalies
                .iter()
                .any(|a| a.anomaly_type == AnomalyType::ScanPattern)
            {
                return true;
            }
        }
        false
    }

    /// Build a `FlowAnomalyDetector` with the given `scan_flow_threshold`.
    /// The scan window is set to 1 hour so all flows land in the same window.
    /// `scan_cooldown` is 0 so there is no cooldown suppression during the test.
    fn detector_with_threshold(threshold: usize) -> FlowAnomalyDetector {
        FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            scan_flow_threshold: threshold,
            // Wide window so the counting window never resets during the test.
            scan_window: Duration::from_secs(3600),
            // No cooldown — we want to observe the first trigger clearly.
            scan_cooldown: Duration::from_secs(0),
            // Default safe ports; test flows use non-safe ports.
            scan_safe_ports: vec![80, 443, 53, 8000, 8080, 8443],
            ..AnomalyThresholds::default()
        })
    }

    // ── Scenario 1 (Req 1.1): counts at or below threshold → no ScanPattern ──
    //
    // We use a threshold range of [10, 200] so each property test case iterates
    // quickly while still covering a wide range of configurable thresholds.
    // The Req 1.3 requirement ("read from config") is implicit — the threshold is
    // supplied via `AnomalyThresholds.scan_flow_threshold`, not hardcoded.

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any threshold T in [10, 200] and any count n in [1, T],
        /// injecting exactly n non-safe-port flows SHALL NOT raise a ScanPattern.
        ///
        /// This proves Req 1.1: the calibration band (up to and including the
        /// threshold) never triggers a ScanPattern.
        ///
        /// **Validates: Requirements 1.1, 1.3**
        #[test]
        fn prop1_any_n_at_or_below_threshold_no_scan_pattern(
            (threshold, n) in (10usize..=200usize)
                .prop_flat_map(|t| (Just(t), 1usize..=t)),
        ) {
            let src_ip = Ipv4Addr::new(10, 1, 0, 1);
            let detector = detector_with_threshold(threshold);
            let raised = inject_flows_and_detect(&detector, src_ip, n);
            prop_assert!(
                !raised,
                "threshold={}, n={}: {} non-safe-port flows must NOT raise ScanPattern \
                 (n <= threshold)",
                threshold, n, n,
            );
        }
    }

    // ── Scenario 2 (Req 1.2, 16.1): counts > threshold → ScanPattern raised ──

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any threshold T in [10, 200] and any extra count in [1, 50],
        /// injecting n = T + extra non-safe-port flows SHALL raise a ScanPattern.
        ///
        /// **Validates: Requirements 1.2, 1.3, 16.1**
        #[test]
        fn prop1_count_above_threshold_raises_scan_pattern(
            (threshold, extra) in (10usize..=200usize)
                .prop_flat_map(|t| (Just(t), 1usize..=50usize)),
        ) {
            let n = threshold + extra; // n > threshold, guaranteed
            let src_ip = Ipv4Addr::new(10, 2, 0, 1);
            let detector = detector_with_threshold(threshold);
            let raised = inject_flows_and_detect(&detector, src_ip, n);
            prop_assert!(
                raised,
                "threshold={}, n={}: {} non-safe-port flows MUST raise ScanPattern \
                 (n > threshold)",
                threshold, n, n,
            );
        }
    }

    // ── Scenario 3 (Req 1.3): threshold governs detection — changing config
    //   changes behavior for the same input ───────────────────────────────────

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any two thresholds t_lo < t_hi and a count n with t_lo < n <= t_hi,
        /// the detector configured with t_lo raises a ScanPattern while the one
        /// configured with t_hi does not — proving the threshold is read from the
        /// config object (Req 1.3).
        ///
        /// **Validates: Requirement 1.3**
        #[test]
        fn prop1_threshold_from_config_governs_detection(
            t_lo in 10usize..=99usize,
            gap in 1usize..=50usize,
            extra in 1usize..=10usize,
        ) {
            let t_hi = t_lo + gap + extra; // t_hi > t_lo
            let n = t_lo + extra;          // n is in (t_lo, t_hi] when extra <= gap
            prop_assume!(n > t_lo && n <= t_hi);

            let src_ip = Ipv4Addr::new(10, 3, 0, 1);

            // Detector with low threshold: n > t_lo → MUST raise ScanPattern
            let det_lo = detector_with_threshold(t_lo);
            let raised_lo = inject_flows_and_detect(&det_lo, src_ip, n);
            prop_assert!(
                raised_lo,
                "t_lo={}, n={}: detector with low threshold must raise ScanPattern",
                t_lo, n,
            );

            // Detector with high threshold: n <= t_hi → must NOT raise ScanPattern
            let det_hi = detector_with_threshold(t_hi);
            let raised_hi = inject_flows_and_detect(&det_hi, src_ip, n);
            prop_assert!(
                !raised_hi,
                "t_hi={}, n={}: detector with high threshold must NOT raise ScanPattern",
                t_hi, n,
            );
        }
    }

    // ── Deterministic regression tests for the default 10 000 threshold ───────

    /// Req 1.1: exactly 10 000 non-safe-port flows (== default threshold)
    /// must NOT raise a ScanPattern.
    ///
    /// **Validates: Requirement 1.1**
    #[test]
    fn prop1_exactly_default_threshold_no_scan_pattern() {
        let src_ip = Ipv4Addr::new(10, 4, 0, 1);
        let detector = FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            scan_flow_threshold: 10_000,
            scan_window: Duration::from_secs(3600),
            scan_cooldown: Duration::from_secs(0),
            scan_safe_ports: vec![80, 443, 53, 8000, 8080, 8443],
            ..AnomalyThresholds::default()
        });
        // Inject exactly 10_000 flows — must NOT trigger (count == threshold, not >)
        let raised = inject_flows_and_detect(&detector, src_ip, 10_000);
        assert!(
            !raised,
            "10_000 non-safe-port flows (== default threshold) must NOT raise ScanPattern"
        );
    }

    /// Req 1.2 / 16.1: 10 001 non-safe-port flows (one above the default threshold)
    /// MUST raise a ScanPattern.
    ///
    /// **Validates: Requirements 1.2, 16.1**
    #[test]
    fn prop1_one_above_default_threshold_raises_scan_pattern() {
        let src_ip = Ipv4Addr::new(10, 4, 0, 2);
        let detector = FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            scan_flow_threshold: 10_000,
            scan_window: Duration::from_secs(3600),
            scan_cooldown: Duration::from_secs(0),
            scan_safe_ports: vec![80, 443, 53, 8000, 8080, 8443],
            ..AnomalyThresholds::default()
        });
        // Inject 10_001 flows — must trigger (count > threshold)
        let raised = inject_flows_and_detect(&detector, src_ip, 10_001);
        assert!(
            raised,
            "10_001 non-safe-port flows (> default threshold 10_000) MUST raise ScanPattern"
        );
    }

    /// Req 1.1 (calibration band lower bound): 2001 non-safe-port flows must
    /// NOT raise a ScanPattern with the default threshold of 10 000.
    ///
    /// **Validates: Requirement 1.1**
    #[test]
    fn prop1_calibration_band_lower_bound_no_scan_pattern() {
        let src_ip = Ipv4Addr::new(10, 4, 0, 3);
        let detector = FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            scan_flow_threshold: 10_000,
            scan_window: Duration::from_secs(3600),
            scan_cooldown: Duration::from_secs(0),
            scan_safe_ports: vec![80, 443, 53, 8000, 8080, 8443],
            ..AnomalyThresholds::default()
        });
        // 2001 is the lower bound of the calibration band per Req 1.1
        let raised = inject_flows_and_detect(&detector, src_ip, 2001);
        assert!(
            !raised,
            "2001 non-safe-port flows (calibration band lower bound) must NOT raise ScanPattern"
        );
    }

    /// Req 1.1 (calibration band midpoint): 5000 non-safe-port flows must
    /// NOT raise a ScanPattern with the default threshold of 10 000.
    ///
    /// **Validates: Requirement 1.1**
    #[test]
    fn prop1_calibration_band_midpoint_no_scan_pattern() {
        let src_ip = Ipv4Addr::new(10, 4, 0, 4);
        let detector = FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            scan_flow_threshold: 10_000,
            scan_window: Duration::from_secs(3600),
            scan_cooldown: Duration::from_secs(0),
            scan_safe_ports: vec![80, 443, 53, 8000, 8080, 8443],
            ..AnomalyThresholds::default()
        });
        let raised = inject_flows_and_detect(&detector, src_ip, 5_000);
        assert!(
            !raised,
            "5000 non-safe-port flows (calibration band mid-point) must NOT raise ScanPattern"
        );
    }
}

/// Property 3: Safe-port exclusion from scan count.
///
/// For any configured safe-port set and any mix of flows, only flows to
/// non-safe destination ports contribute to the scan count; a source sending
/// any number of flows exclusively to safe ports never raises a `ScanPattern`.
///
/// **Validates: Requirements 3.1, 3.2, 3.3**
#[cfg(test)]
mod property_tests_safe_port_exclusion {
    use super::*;
    use crate::metrics::GLOBAL_TEST_SERIALIZER;
    use proptest::prelude::*;

    // ── helpers ───────────────────────────────────────────────────────────────

    fn make_flow(src_ip: Ipv4Addr, dst_port: u16) -> ParsedFlow {
        ParsedFlow {
            src_ip,
            dst_ip: Ipv4Addr::new(10, 0, 0, 1),
            src_port: 12345,
            dst_port,
            protocol: 6, // TCP
            bytes: 100,  // tiny — well below all noise floors
            packets: 1,
            tcp_flags: 0,
            timestamp: 0,
            exporter: Ipv4Addr::new(10, 0, 0, 254),
            nas_id: None,
        }
    }

    /// Build a detector whose safe-port set is `safe_ports`, scan threshold is
    /// `threshold`, scan window is 1 hour (so no window resets during test),
    /// and cooldown is 0 (so a trigger is observable without suppression delay).
    fn detector_with_safe_ports(safe_ports: Vec<u16>, threshold: usize) -> FlowAnomalyDetector {
        FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            scan_flow_threshold: threshold,
            scan_window: Duration::from_secs(3600),
            scan_cooldown: Duration::from_secs(0),
            scan_safe_ports: safe_ports,
            ..AnomalyThresholds::default()
        })
    }

    /// Send `count` flows to `dst_port` from `src_ip` and return true if any
    /// produced a ScanPattern anomaly.
    fn inject_and_detect(
        detector: &FlowAnomalyDetector,
        src_ip: Ipv4Addr,
        dst_port: u16,
        count: usize,
    ) -> bool {
        for _ in 0..count {
            let flow = make_flow(src_ip, dst_port);
            if detector
                .check_flow(&flow)
                .iter()
                .any(|a| a.anomaly_type == AnomalyType::ScanPattern)
            {
                return true;
            }
        }
        false
    }

    // ── Strategy: generate a small non-empty safe-port set ────────────────────
    //
    // We use a fixed-size vector of distinct ports in [1024, 60000] so we have
    // a realistic "arbitrary safe-port set" without colliding with privileged
    // ports or the default set.  Two separate ports are generated so we can
    // verify both safe and non-safe ports against the same configured set.

    fn arb_safe_ports() -> impl Strategy<Value = Vec<u16>> {
        // Generate 2–6 distinct ports in the range [1024, 60000].
        // proptest's `prop::collection::vec` with a fixed-range strategy
        // gives us a compact, non-empty set.
        prop::collection::vec(1024u16..=60000u16, 2..=6)
    }

    // ── Scenario 1 (Req 3.1): flows to safe ports never trigger ScanPattern ──
    //
    // For any configured safe-port set, a source that sends more flows than the
    // threshold to a port that IS in the safe-port set MUST NEVER raise a
    // ScanPattern, regardless of how many flows are sent.

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any safe-port set S and any flow count `n` (up to threshold + 50),
        /// sending all `n` flows to a port in S SHALL NOT raise a ScanPattern.
        ///
        /// This proves Req 3.1: safe-port flows are never counted.
        ///
        /// **Validates: Requirements 3.1, 3.3**
        #[test]
        fn prop3_flows_to_safe_port_never_raise_scan_pattern(
            mut safe_ports in arb_safe_ports(),
            // threshold in a small range for test speed
            threshold in 10usize..=50usize,
            // extra flows above the threshold — safe-port flows still must not trigger
            extra in 1usize..=100usize,
        ) {
            // Serialise with counter-measuring tests: sending safe-port flows increments
            // ANOMALY_SUPPRESSIONS_SAFEPORT, which is measured by prop18a.
            let _guard = GLOBAL_TEST_SERIALIZER.lock().unwrap_or_else(|e| e.into_inner());

            // Deduplicate, preserving order.
            safe_ports.dedup();
            prop_assume!(!safe_ports.is_empty());

            // Use the first port in the configured set as our "safe" destination.
            let safe_dst_port = safe_ports[0];

            let src_ip = Ipv4Addr::new(10, 5, 0, 1);
            let detector = detector_with_safe_ports(safe_ports, threshold);

            // Send threshold + extra flows — well above the scan threshold —
            // all to a safe port.  NONE should raise a ScanPattern.
            let count = threshold + extra;
            let raised = inject_and_detect(&detector, src_ip, safe_dst_port, count);

            prop_assert!(
                !raised,
                "threshold={}, count={}, safe_dst_port={}: all flows to safe port \
                 MUST NOT raise ScanPattern (Req 3.1)",
                threshold, count, safe_dst_port,
            );
        }
    }

    // ── Scenario 2 (Req 3.2): flows to non-safe ports DO count ───────────────
    //
    // For any configured safe-port set, a source sending flows to a port NOT in
    // the set MUST trigger a ScanPattern once the count exceeds the threshold.

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any safe-port set S and a non-safe destination port, sending
        /// threshold + 1 flows to the non-safe port SHALL raise a ScanPattern.
        ///
        /// This proves Req 3.2: non-safe-port flows are counted toward the threshold.
        ///
        /// **Validates: Requirements 3.2, 3.3**
        #[test]
        fn prop3_flows_to_non_safe_port_count_toward_threshold(
            mut safe_ports in arb_safe_ports(),
            threshold in 10usize..=50usize,
        ) {
            // Deduplicate the safe-port set.
            safe_ports.dedup();
            prop_assume!(!safe_ports.is_empty());

            // Pick a non-safe destination port: one that is guaranteed to be
            // absent from `safe_ports`.  We scan up from 60001 until we find one
            // not in the set; the safe-port set is small (≤6 ports from [1024,60000])
            // so 60001–60010 will reliably contain at least one absent value.
            let non_safe_port = (60001u16..=60010u16)
                .find(|p| !safe_ports.contains(p))
                .expect("must find a non-safe port in 60001..60010");

            let src_ip = Ipv4Addr::new(10, 6, 0, 1);
            let detector = detector_with_safe_ports(safe_ports, threshold);

            // Send threshold + 1 flows to the non-safe port — MUST trigger.
            let count = threshold + 1;
            let raised = inject_and_detect(&detector, src_ip, non_safe_port, count);

            prop_assert!(
                raised,
                "threshold={}, count={}, non_safe_port={}: flows to non-safe port \
                 MUST raise ScanPattern when count > threshold (Req 3.2)",
                threshold, count, non_safe_port,
            );
        }
    }

    // ── Scenario 3 (Req 3.1 + 3.2 combined): mixed flows ────────────────────
    //
    // When a source sends flows to BOTH safe and non-safe ports, only the
    // non-safe-port flows contribute to the scan count.  If the count of
    // non-safe-port flows stays at or below the threshold, no ScanPattern
    // fires even if the total flow count (safe + non-safe) far exceeds the
    // threshold.

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any safe-port set S, a source that sends `safe_count` flows to a
        /// safe port and `non_safe_count` flows to a non-safe port, where
        /// `non_safe_count < threshold` (strictly below, so the count never
        /// exceeds the threshold), SHALL NOT raise a ScanPattern even when
        /// `safe_count + non_safe_count >> threshold`.
        ///
        /// **Validates: Requirements 3.1, 3.2, 3.3**
        #[test]
        fn prop3_only_non_safe_port_flows_count_toward_threshold(
            mut safe_ports in arb_safe_ports(),
            threshold in 10usize..=50usize,
            // safe-port flow count: up to 5× the threshold
            safe_count_multiplier in 2usize..=5usize,
            // non-safe-port flows: strictly below the threshold (no trigger)
            non_safe_count_offset in 1usize..=9usize,
        ) {
            // Serialise with counter-measuring tests: sending safe-port flows increments
            // ANOMALY_SUPPRESSIONS_SAFEPORT, which is measured by prop18a.
            let _guard = GLOBAL_TEST_SERIALIZER.lock().unwrap_or_else(|e| e.into_inner());

            safe_ports.dedup();
            prop_assume!(!safe_ports.is_empty());

            let safe_dst_port = safe_ports[0];

            // Non-safe port guaranteed to not be in the safe set.
            let non_safe_port = (60001u16..=60010u16)
                .find(|p| !safe_ports.contains(p))
                .expect("must find a non-safe port in 60001..60010");

            // non_safe_count < threshold — strictly below, never triggers alone.
            let non_safe_count = threshold.saturating_sub(non_safe_count_offset);
            prop_assume!(non_safe_count < threshold);
            let safe_count = threshold * safe_count_multiplier; // total >> threshold

            let src_ip = Ipv4Addr::new(10, 7, 0, 1);
            let detector = detector_with_safe_ports(safe_ports, threshold);

            // Send all safe-port flows first, then all non-safe-port flows.
            // This makes the count unambiguous: exactly non_safe_count non-safe flows.
            let mut raised = false;

            for _ in 0..safe_count {
                let flow = make_flow(src_ip, safe_dst_port);
                if detector
                    .check_flow(&flow)
                    .iter()
                    .any(|a| a.anomaly_type == AnomalyType::ScanPattern)
                {
                    raised = true;
                    break;
                }
            }

            if !raised {
                for _ in 0..non_safe_count {
                    let flow = make_flow(src_ip, non_safe_port);
                    if detector
                        .check_flow(&flow)
                        .iter()
                        .any(|a| a.anomaly_type == AnomalyType::ScanPattern)
                    {
                        raised = true;
                        break;
                    }
                }
            }

            prop_assert!(
                !raised,
                "threshold={}, non_safe_count={}, safe_count={}: mixed flows where \
                 non-safe count < threshold MUST NOT raise ScanPattern (Req 3.1/3.2)",
                threshold, non_safe_count, safe_count,
            );
        }
    }

    // ── Scenario 4 (Req 3.3): safe-port set is read from config ──────────────
    //
    // Changing the safe-port set in the config changes which ports are excluded.
    // A port that is safe in config A but non-safe in config B will trigger
    // in config B (after exceeding the threshold) but not in config A.

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any port P, if P is in the safe set for detector_a but NOT in the
        /// safe set for detector_b, then threshold+1 flows to P:
        ///   - MUST NOT raise ScanPattern under detector_a
        ///   - MUST raise ScanPattern under detector_b
        ///
        /// This proves the safe-port set is read from the config (Req 3.3).
        ///
        /// **Validates: Requirement 3.3**
        #[test]
        fn prop3_safe_port_set_from_config_governs_exclusion(
            threshold in 10usize..=50usize,
        ) {
            // A known port that we'll put in one config but not the other.
            // We use port 9999 which is not in the default set.
            let test_port: u16 = 9999;

            // detector_a: test_port IS in the safe set → flows to it are excluded
            let safe_ports_a = vec![test_port, 80, 443];
            let det_a = detector_with_safe_ports(safe_ports_a, threshold);

            // detector_b: test_port is NOT in the safe set → flows to it count
            let safe_ports_b = vec![80, 443]; // 9999 absent
            let det_b = detector_with_safe_ports(safe_ports_b, threshold);

            let src_ip_a = Ipv4Addr::new(10, 8, 0, 1);
            let src_ip_b = Ipv4Addr::new(10, 8, 0, 2);

            let count = threshold + 1; // above threshold

            // Under detector_a: test_port is safe → no ScanPattern
            let raised_a = inject_and_detect(&det_a, src_ip_a, test_port, count);
            prop_assert!(
                !raised_a,
                "threshold={}, count={}: port {} is safe in config_a, \
                 MUST NOT raise ScanPattern (Req 3.3)",
                threshold, count, test_port,
            );

            // Under detector_b: test_port is non-safe → ScanPattern raised
            let raised_b = inject_and_detect(&det_b, src_ip_b, test_port, count);
            prop_assert!(
                raised_b,
                "threshold={}, count={}: port {} is non-safe in config_b, \
                 MUST raise ScanPattern (Req 3.3)",
                threshold, count, test_port,
            );
        }
    }

    // ── Deterministic regression tests ────────────────────────────────────────

    /// Req 3.1 regression: sending 100 000 flows to default safe ports
    /// (80, 443, 53, 8000, 8080, 8443) MUST NOT raise a ScanPattern.
    ///
    /// **Validates: Requirement 3.1**
    #[test]
    fn prop3_default_safe_ports_massive_traffic_no_scan() {
        let _guard = GLOBAL_TEST_SERIALIZER
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        let default_safe = vec![80u16, 443, 53, 8000, 8080, 8443];
        let src_ip = Ipv4Addr::new(10, 9, 0, 1);
        let detector = detector_with_safe_ports(default_safe.clone(), 10_000);
        for port in &default_safe {
            let raised = inject_and_detect(&detector, src_ip, *port, 100_000);
            assert!(
                !raised,
                "100_000 flows to default safe port {} MUST NOT raise ScanPattern",
                port
            );
        }
    }

    /// Req 3.2 regression: exactly threshold + 1 flows to a non-safe port
    /// with the default safe-port set MUST raise a ScanPattern.
    ///
    /// **Validates: Requirement 3.2**
    #[test]
    fn prop3_non_safe_port_triggers_at_default_threshold() {
        let src_ip = Ipv4Addr::new(10, 9, 0, 2);
        let detector = detector_with_safe_ports(vec![80, 443, 53, 8000, 8080, 8443], 10_000);
        // Port 9999 is not in the default safe set.
        let raised = inject_and_detect(&detector, src_ip, 9999, 10_001);
        assert!(
            raised,
            "10_001 flows to non-safe port 9999 MUST raise ScanPattern (default threshold 10_000)"
        );
    }
}

/// Property 2: Scan per-source cooldown.
///
/// For any source IP that has triggered a `ScanPattern`, the engine emits at
/// most one `ScanPattern` for that IP within any single `scan_cooldown` window,
/// and emits a new `ScanPattern` once the cooldown elapses and the threshold is
/// exceeded again.
///
/// **Validates: Requirements 2.1, 2.2, 2.3, 2.4**
#[cfg(test)]
mod property_tests_scan_cooldown {
    use super::*;
    use proptest::prelude::*;
    use std::thread;

    // ── helpers ───────────────────────────────────────────────────────────────

    /// Build a minimal non-safe-port flow for `src_ip`.
    /// Port 9999 is not in the default safe-port set.
    fn make_flow(src_ip: Ipv4Addr) -> ParsedFlow {
        ParsedFlow {
            src_ip,
            dst_ip: Ipv4Addr::new(10, 0, 0, 1),
            src_port: 12345,
            dst_port: 9999, // not in the safe-port set
            protocol: 6,    // TCP
            bytes: 100,     // well below all noise floors
            packets: 1,
            tcp_flags: 0,
            timestamp: 0,
            exporter: Ipv4Addr::new(10, 0, 0, 254),
            nas_id: None,
        }
    }

    /// Build a detector with:
    ///   - `threshold`: scan_flow_threshold (determines when a ScanPattern fires)
    ///   - `scan_cooldown`: duration of per-source suppression after first fire
    ///   - Wide scan_window (1 h) so the counting window never resets mid-test
    ///     unless we explicitly test post-window behaviour.
    fn detector_with_cooldown(threshold: usize, cooldown: Duration) -> FlowAnomalyDetector {
        FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            scan_flow_threshold: threshold,
            scan_window: Duration::from_secs(3600), // wide — never resets during test
            scan_cooldown: cooldown,
            scan_safe_ports: vec![80, 443, 53, 8000, 8080, 8443],
            ..AnomalyThresholds::default()
        })
    }

    /// Inject exactly `count` flows from `src_ip` and return the number of
    /// `ScanPattern` anomalies produced.
    fn count_scan_patterns(
        detector: &FlowAnomalyDetector,
        src_ip: Ipv4Addr,
        count: usize,
    ) -> usize {
        let mut hits = 0usize;
        for _ in 0..count {
            let anomalies = detector.check_flow(&make_flow(src_ip));
            hits += anomalies
                .iter()
                .filter(|a| a.anomaly_type == AnomalyType::ScanPattern)
                .count();
        }
        hits
    }

    // ── Scenario 1 (Req 2.1, 2.2): at most one ScanPattern per cooldown window ─
    //
    // Strategy: use a long cooldown (1 hour) so it never expires during the test.
    // Inject threshold + extra flows (extra in [1, 50]).
    // Exactly one ScanPattern should be emitted on the (threshold+1)-th flow;
    // all subsequent flows are suppressed.

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any threshold T in [10, 200] and any extra in [1, 50],
        /// injecting T + extra flows with a long-lived cooldown emits
        /// exactly one ScanPattern (the first trigger).
        ///
        /// Subsequent flows above the threshold are suppressed while the
        /// cooldown is active (Req 2.1, 2.2).
        ///
        /// **Validates: Requirements 2.1, 2.2**
        #[test]
        fn prop2_at_most_one_scan_pattern_within_cooldown_window(
            (threshold, extra) in (10usize..=200usize)
                .prop_flat_map(|t| (Just(t), 1usize..=50usize)),
        ) {
            let src_ip = Ipv4Addr::new(10, 20, 0, 1);
            // 1-hour cooldown — never expires during the test.
            let detector = detector_with_cooldown(threshold, Duration::from_secs(3600));

            let total_flows = threshold + extra; // guaranteed > threshold
            let hits = count_scan_patterns(&detector, src_ip, total_flows);

            prop_assert_eq!(
                hits,
                1,
                "threshold={}, extra={}: expected exactly 1 ScanPattern within cooldown, \
                 got {} (Req 2.1, 2.2)",
                threshold, extra, hits,
            );
        }
    }

    // ── Scenario 2 (Req 2.1, 2.2): distinct source IPs have independent cooldowns ─
    //
    // Two source IPs each exceed the threshold; each should emit exactly one
    // ScanPattern regardless of the other.  This confirms the per-source
    // granularity of the cooldown (Req 2.1: "for that source IP").

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any threshold T in [10, 100] and any two distinct source IPs
        /// (varied via the last two octets), each IP exceeding the threshold
        /// should produce exactly one ScanPattern, independently.
        ///
        /// **Validates: Requirements 2.1, 2.2**
        #[test]
        fn prop2_per_source_cooldown_isolation(
            (threshold, a, b) in (10usize..=100usize)
                .prop_flat_map(|t| (Just(t), 1u8..=200u8, 1u8..=200u8)),
        ) {
            // Ensure the two source IPs are distinct.
            prop_assume!(a != b);

            let src_a = Ipv4Addr::new(10, 21, 0, a);
            let src_b = Ipv4Addr::new(10, 21, 1, b);
            // Long cooldown so neither IP's cooldown expires during the test.
            let detector = detector_with_cooldown(threshold, Duration::from_secs(3600));

            let flows = threshold + 10; // guaranteed > threshold

            // Interleave flows from both sources so they share the same detector state.
            let mut hits_a = 0usize;
            let mut hits_b = 0usize;
            for _ in 0..flows {
                let r_a = detector.check_flow(&make_flow(src_a));
                hits_a += r_a.iter().filter(|x| x.anomaly_type == AnomalyType::ScanPattern).count();

                let mut flow_b = make_flow(src_b);
                flow_b.src_ip = src_b;
                let r_b = detector.check_flow(&flow_b);
                hits_b += r_b.iter().filter(|x| x.anomaly_type == AnomalyType::ScanPattern).count();
            }

            prop_assert_eq!(
                hits_a,
                1,
                "src_a={}: expected exactly 1 ScanPattern, got {} (Req 2.1 per-source cooldown)",
                src_a, hits_a,
            );
            prop_assert_eq!(
                hits_b,
                1,
                "src_b={}: expected exactly 1 ScanPattern, got {} (Req 2.1 per-source cooldown)",
                src_b, hits_b,
            );
        }
    }

    // ── Scenario 3 (Req 2.3): new ScanPattern after cooldown elapses ──────────
    //
    // Strategy:
    //   - Use a wide scan_window (1 hour) so all flows land in the same window.
    //   - Use a tiny scan_cooldown (1 µs) so it expires after a 1 ms sleep.
    // Phase 1 — inject exactly threshold + 1 flows (one extra only).
    //   The (threshold+1)-th flow fires and sets cooldown_until = now + 1µs.
    //   No further flows in phase 1, so the 1µs window cannot expire mid-phase.
    // Sleep 1 ms (>> 1 µs) so the cooldown expires.
    // Phase 2 — inject one more flow.
    //   count is already > threshold (from phase 1) and cooldown has expired,
    //   so this flow fires a new ScanPattern immediately (Req 2.3).

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any threshold T in [10, 50]:
        ///  - Phase 1: T + 1 flows → exactly 1 ScanPattern (first trigger).
        ///  - After 1 ms sleep (1 µs cooldown expires), 1 additional flow fires
        ///    a second ScanPattern because count is still above threshold and the
        ///    cooldown has elapsed.
        ///
        /// **Validates: Requirements 2.3, 2.4**
        #[test]
        fn prop2_new_scan_pattern_after_cooldown_elapses(
            threshold in 10usize..=50usize,
        ) {
            let src_ip = Ipv4Addr::new(10, 22, 0, 1);
            // Wide scan_window so the counting window never resets during the test.
            // 1 µs cooldown — expires after the 1 ms sleep but not during the tight
            // loop in phase 1 (threshold + 1 flows run in µs, not ms).
            let detector = FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
                scan_flow_threshold: threshold,
                scan_window: Duration::from_secs(3600),      // wide — never resets
                scan_cooldown: Duration::from_micros(1),     // expires after 1 ms sleep
                scan_safe_ports: vec![80, 443, 53, 8000, 8080, 8443],
                dedup_window: Duration::from_micros(1),      // tiny: phase-2 is not dedup-suppressed
                ..AnomalyThresholds::default()
            });

            // Phase 1: inject exactly threshold + 1 flows.
            // The (threshold+1)-th flow triggers and sets cooldown_until = now + 1µs.
            // No further flows so cooldown cannot expire mid-phase.
            let hits1 = count_scan_patterns(&detector, src_ip, threshold + 1);
            prop_assert_eq!(
                hits1,
                1,
                "threshold={}: phase-1 ({} flows) must emit exactly 1 ScanPattern",
                threshold, threshold + 1,
            );

            // Let the 1 µs cooldown expire.
            thread::sleep(Duration::from_millis(1));

            // Phase 2: one additional flow.
            // count is already > threshold and cooldown has expired → new ScanPattern.
            let hits2 = count_scan_patterns(&detector, src_ip, 1);
            prop_assert_eq!(
                hits2,
                1,
                "threshold={}: phase-2 (1 flow after cooldown expiry) must emit 1 new ScanPattern \
                 (count is still > threshold, Req 2.3)",
                threshold,
            );
        }
    }

    // ── Scenario 4 (Req 2.4): cooldown duration is read from config ───────────
    //
    // Two detectors with different cooldown durations and the same wide
    // scan_window.  After a 1 ms sleep, the short-cooldown (1 µs) detector's
    // cooldown has expired (new ScanPattern fires on next flow) while the
    // long-cooldown (1 hour) detector's cooldown has NOT expired (flow suppressed).

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any threshold T in [10, 30]:
        ///  - Both detectors fire once in phase 1 (T + 1 flows each).
        ///  - After a 1 ms sleep, the short-cooldown (1 µs) detector fires again
        ///    on a single flow; the long-cooldown (1 hour) detector suppresses it.
        /// This proves the cooldown duration is read from config (Req 2.4).
        ///
        /// **Validates: Requirement 2.4**
        #[test]
        fn prop2_cooldown_duration_from_config(
            threshold in 10usize..=30usize,
        ) {
            let src_short = Ipv4Addr::new(10, 23, 0, 1);
            let src_long  = Ipv4Addr::new(10, 23, 0, 2);

            // Short-cooldown detector: 1 µs cooldown, wide window.
            let det_short = FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
                scan_flow_threshold: threshold,
                scan_window: Duration::from_secs(3600),
                scan_cooldown: Duration::from_micros(1),  // expires after 1 ms sleep
                scan_safe_ports: vec![80, 443, 53, 8000, 8080, 8443],
                dedup_window: Duration::from_micros(1),   // tiny: phase-2 not dedup-suppressed
                ..AnomalyThresholds::default()
            });
            // Long-cooldown detector: 1-hour cooldown, wide window.
            let det_long = FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
                scan_flow_threshold: threshold,
                scan_window: Duration::from_secs(3600),
                scan_cooldown: Duration::from_secs(3600),
                scan_safe_ports: vec![80, 443, 53, 8000, 8080, 8443],
                ..AnomalyThresholds::default()
            });

            let burst = threshold + 1; // exactly one extra — triggers once cleanly

            // Phase 1: both detectors fire exactly once.
            let h1_short = count_scan_patterns(&det_short, src_short, burst);
            let h1_long  = count_scan_patterns(&det_long,  src_long,  burst);
            prop_assert_eq!(h1_short, 1, "short-cooldown det: phase-1 must emit 1 ScanPattern");
            prop_assert_eq!(h1_long,  1, "long-cooldown det:  phase-1 must emit 1 ScanPattern");

            // Let the 1 µs cooldown expire; the 1-hour cooldown does NOT expire.
            thread::sleep(Duration::from_millis(1));

            // Phase 2: one additional flow for each detector.
            // Short-cooldown: cooldown has expired, count is still > threshold → fires.
            let h2_short = count_scan_patterns(&det_short, src_short, 1);
            prop_assert_eq!(
                h2_short, 1,
                "short-cooldown det: phase-2 must emit 1 new ScanPattern (cooldown expired, Req 2.3)",
            );

            // Long-cooldown: still within cooldown → flow is suppressed.
            let h2_long = count_scan_patterns(&det_long, src_long, 1);
            prop_assert_eq!(
                h2_long, 0,
                "long-cooldown det: phase-2 must emit 0 ScanPatterns (still in cooldown, Req 2.2)",
            );
        }
    }

    // ── Deterministic regression tests ────────────────────────────────────────

    /// Req 2.1 / 2.2 regression: with the default 10-minute cooldown,
    /// 15 000 consecutive non-safe-port flows from the same source
    /// produce exactly one ScanPattern.
    ///
    /// **Validates: Requirements 2.1, 2.2**
    #[test]
    fn prop2_default_cooldown_suppresses_all_subsequent_flows() {
        let src_ip = Ipv4Addr::new(10, 24, 0, 1);
        // Default 600 s cooldown; wide window so no window reset occurs.
        let detector = FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            scan_flow_threshold: 10_000,
            scan_window: Duration::from_secs(3600),
            scan_cooldown: Duration::from_secs(600), // default per Req 2.4
            scan_safe_ports: vec![80, 443, 53, 8000, 8080, 8443],
            ..AnomalyThresholds::default()
        });

        // 5 000 extra flows on top of the 10 001 trigger — all should be suppressed.
        let hits = count_scan_patterns(&detector, src_ip, 15_001);
        assert_eq!(
            hits, 1,
            "15 001 flows with 10-minute cooldown must produce exactly 1 ScanPattern (Req 2.1, 2.2)"
        );
    }

    /// Req 2.3 regression: after a 1 µs cooldown expires, one additional flow
    /// (when count is already above threshold from phase 1) fires a new ScanPattern.
    ///
    /// **Validates: Requirement 2.3**
    #[test]
    fn prop2_new_anomaly_fires_after_cooldown_expiry() {
        let src_ip = Ipv4Addr::new(10, 24, 0, 2);
        // Wide scan_window so counting window never resets; tiny 1 µs cooldown.
        let detector = FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            scan_flow_threshold: 10,
            scan_window: Duration::from_secs(3600),
            scan_cooldown: Duration::from_micros(1),
            scan_safe_ports: vec![80, 443, 53, 8000, 8080, 8443],
            dedup_window: Duration::from_micros(1), // tiny: phase-2 not dedup-suppressed
            ..AnomalyThresholds::default()
        });

        // Phase 1: inject exactly threshold + 1 flows (11 > threshold 10).
        // The 11th flow triggers and sets cooldown_until = now + 1µs.
        let h1 = count_scan_patterns(&detector, src_ip, 11);
        assert_eq!(h1, 1, "phase-1: must emit exactly 1 ScanPattern");

        // Let the 1 µs cooldown expire.
        thread::sleep(Duration::from_millis(1));

        // Phase 2: one additional flow — count is already > threshold, cooldown expired,
        // so this single flow fires a fresh ScanPattern (Req 2.3).
        let h2 = count_scan_patterns(&detector, src_ip, 1);
        assert_eq!(
            h2, 1,
            "phase-2 (after cooldown expiry): must emit exactly 1 new ScanPattern (Req 2.3)"
        );
    }
}

/// Property 4: Rate-burst noise-floor boundary.
///
/// For any flow that deviates beyond the Z-Score threshold, the engine raises a
/// `RateBurstAnomaly` if and only if the flow size is strictly greater than
/// `rate_burst_min_bytes` (default 10 MB); a flow of exactly the floor raises none.
///
/// **Validates: Requirements 4.1, 4.2, 4.3, 16.3**
#[cfg(test)]
mod property_tests_rate_burst_noise_floor {
    use super::*;
    use proptest::prelude::*;

    // ── helpers ───────────────────────────────────────────────────────────────

    /// Build a non-safe-port flow from the fixed source IP `10.40.0.1` with the
    /// given byte count.  Port 9001 is intentionally absent from all safe-port
    /// sets used in this module.
    fn make_flow(src_ip: Ipv4Addr, bytes: u64) -> ParsedFlow {
        ParsedFlow {
            src_ip,
            dst_ip: Ipv4Addr::new(10, 0, 0, 1),
            src_port: 12345,
            dst_port: 9001, // not in any safe-port set used here
            protocol: 6,    // TCP
            bytes,
            packets: ((bytes / 1500) as u32).max(1),
            tcp_flags: 0,
            timestamp: 0,
            exporter: Ipv4Addr::new(10, 0, 0, 254),
            nas_id: None,
        }
    }

    /// Build a detector whose `rate_burst_min_bytes` is `floor` and whose
    /// `z_score_threshold` is lowered to `2.0` so that a clear baseline +
    /// large burst reliably crosses the Z-Score gate without needing
    /// thousands of training flows.
    ///
    /// VolumeAnomaly is disabled by setting `max_flow_bytes` very high so
    /// the test result only reflects `RateBurstAnomaly`.
    fn detector_with_floor(floor: u64) -> FlowAnomalyDetector {
        FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            rate_burst_min_bytes: floor,
            z_score_threshold: 2.0,
            // Set max_flow_bytes very high so VolumeAnomaly never fires,
            // keeping RateBurstAnomaly as the only potential output.
            max_flow_bytes: u64::MAX / 2,
            ..AnomalyThresholds::default()
        })
    }

    /// Warm the EWMA tracker for `src_ip` with `n_warmup` flows of `baseline_bytes`
    /// each, building a tight baseline so a subsequent burst reliably deviates.
    fn warm_ewma(
        detector: &FlowAnomalyDetector,
        src_ip: Ipv4Addr,
        baseline_bytes: u64,
        n_warmup: usize,
    ) {
        for _ in 0..n_warmup {
            let flow = make_flow(src_ip, baseline_bytes);
            detector.check_flow(&flow);
        }
    }

    /// Warm EWMA and then inject a single burst flow of `burst_bytes`.
    /// Returns `true` if any `RateBurstAnomaly` was produced by that burst flow.
    fn warmed_burst_raises_rate_burst(
        detector: &FlowAnomalyDetector,
        src_ip: Ipv4Addr,
        baseline_bytes: u64,
        burst_bytes: u64,
    ) -> bool {
        warm_ewma(detector, src_ip, baseline_bytes, 50);
        let burst_flow = make_flow(src_ip, burst_bytes);
        detector
            .check_flow(&burst_flow)
            .iter()
            .any(|a| a.anomaly_type == AnomalyType::RateBurstAnomaly)
    }

    // ── Scenario 1 (Req 4.1): bytes ≤ floor → no RateBurstAnomaly ────────────
    //
    // For any `floor` in [1 MB, 50 MB] and any `bytes` in [1, floor], a burst
    // that exceeds the Z-Score threshold but is at or below the noise floor
    // MUST NOT produce a RateBurstAnomaly.
    //
    // We warm with 100-byte flows (very small baseline) so that ANY flow of size
    // ≥ 1 MB will reliably cross the Z-Score gate — but the noise-floor guard
    // must still suppress it.

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any floor F in [1 MB, 50 MB] and any burst size `bytes` in [1, F],
        /// a Z-Score-crossing flow of size `bytes` SHALL NOT raise a RateBurstAnomaly
        /// because `bytes` ≤ F (Req 4.1).
        ///
        /// The exact-floor case (bytes == F) is explicitly covered here (Req 4.2).
        ///
        /// **Validates: Requirements 4.1, 4.2**
        #[test]
        fn prop4_bytes_at_or_below_floor_no_rate_burst_anomaly(
            // Generate (floor, bytes) as a pair: floor in [1 MB, 50 MB],
            // bytes in [1, floor] — includes the exact-floor case (Req 4.2).
            (floor, bytes) in (1_000_000u64..=50_000_000u64)
                .prop_flat_map(|f| (Just(f), 1u64..=f)),
        ) {
            let src_ip = Ipv4Addr::new(10, 40, 0, 1);
            let detector = detector_with_floor(floor);

            // Warm with 100-byte flows so ANY multi-MB burst exceeds the Z-Score.
            let raised = warmed_burst_raises_rate_burst(&detector, src_ip, 100, bytes);

            prop_assert!(
                !raised,
                "floor={}, bytes={}: bytes ≤ floor MUST NOT raise RateBurstAnomaly (Req 4.1, 4.2)",
                floor, bytes,
            );
        }
    }

    // ── Scenario 2 (Req 4.2): bytes strictly > floor → RateBurstAnomaly ──────
    //
    // For any `floor` in [1 MB, 10 MB] and any `extra` in [1, 5 MB], a flow of
    // size `floor + extra` (strictly greater) that also crosses the Z-Score gate
    // MUST produce a RateBurstAnomaly.

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any floor F in [1 MB, 10 MB] and extra in [1, 5_000_000],
        /// a burst of size F + extra MUST raise a RateBurstAnomaly (Req 4.2).
        ///
        /// **Validates: Requirements 4.2, 16.3**
        #[test]
        fn prop4_bytes_strictly_above_floor_raises_rate_burst_anomaly(
            floor in 1_000_000u64..=10_000_000u64,
            extra in 1u64..=5_000_000u64,
        ) {
            let bytes = floor + extra; // strictly > floor
            let src_ip = Ipv4Addr::new(10, 40, 0, 2);
            let detector = detector_with_floor(floor);

            // Warm with 100-byte flows so the burst is way above the EWMA mean
            // and will reliably cross the Z-Score gate.
            let raised = warmed_burst_raises_rate_burst(&detector, src_ip, 100, bytes);

            prop_assert!(
                raised,
                "floor={}, bytes={} (extra={}): bytes strictly > floor AND Z-Score exceeded \
                 MUST raise RateBurstAnomaly (Req 4.2, 16.3)",
                floor, bytes, extra,
            );
        }
    }

    // ── Scenario 3 (Req 4.3): floor is read from config ──────────────────────
    //
    // Changing `rate_burst_min_bytes` in the config changes the boundary.
    // For two floors f_lo < f_hi and a byte count `bytes` with f_lo < bytes ≤ f_hi,
    // a detector with f_lo fires a RateBurstAnomaly while one with f_hi does not.

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For two floors f_lo < f_hi and a burst size `bytes` with f_lo < bytes ≤ f_hi,
        /// the detector configured with f_lo fires a RateBurstAnomaly (bytes > f_lo)
        /// while the detector configured with f_hi does NOT (bytes ≤ f_hi).
        ///
        /// This proves the noise floor is read from the config object (Req 4.3).
        ///
        /// **Validates: Requirement 4.3**
        #[test]
        fn prop4_floor_from_config_governs_boundary(
            f_lo in 500_000u64..=4_000_000u64,
            gap  in 1_000_000u64..=4_000_000u64,
            extra in 1u64..=500_000u64,
        ) {
            // f_hi is strictly above f_lo
            let f_hi = f_lo + gap;
            // bytes is in the range (f_lo, f_hi] — strictly above f_lo, at or below f_hi
            let bytes = f_lo + extra;
            prop_assume!(bytes <= f_hi);
            prop_assume!(bytes > f_lo);

            // src IPs must differ so their EWMA states don't interfere.
            let src_lo = Ipv4Addr::new(10, 41, 0, 1);
            let src_hi = Ipv4Addr::new(10, 41, 0, 2);

            let det_lo = detector_with_floor(f_lo);
            let det_hi = detector_with_floor(f_hi);

            // Detector with low floor: bytes > f_lo → MUST raise RateBurstAnomaly
            let raised_lo = warmed_burst_raises_rate_burst(&det_lo, src_lo, 100, bytes);
            prop_assert!(
                raised_lo,
                "f_lo={}, bytes={}: bytes > f_lo, MUST raise RateBurstAnomaly (Req 4.3)",
                f_lo, bytes,
            );

            // Detector with high floor: bytes ≤ f_hi → MUST NOT raise RateBurstAnomaly
            let raised_hi = warmed_burst_raises_rate_burst(&det_hi, src_hi, 100, bytes);
            prop_assert!(
                !raised_hi,
                "f_hi={}, bytes={}: bytes ≤ f_hi, MUST NOT raise RateBurstAnomaly (Req 4.3)",
                f_hi, bytes,
            );
        }
    }

    // ── Deterministic regression tests ────────────────────────────────────────

    /// Req 4.2 regression: exactly 10 MB (the default floor) MUST NOT raise a
    /// RateBurstAnomaly, even when the Z-Score gate is crossed.
    ///
    /// **Validates: Requirements 4.1, 4.2**
    #[test]
    fn prop4_exactly_default_floor_no_rate_burst_anomaly() {
        let src_ip = Ipv4Addr::new(10, 42, 0, 1);
        let detector = detector_with_floor(10_000_000);
        // Warm with 100-byte baseline — any 10 MB flow vastly exceeds the EWMA mean.
        let raised = warmed_burst_raises_rate_burst(&detector, src_ip, 100, 10_000_000);
        assert!(
            !raised,
            "exactly 10 MB (== default floor) MUST NOT raise RateBurstAnomaly (Req 4.2)"
        );
    }

    /// Req 4.2 regression: exactly one byte above the default 10 MB floor MUST
    /// raise a RateBurstAnomaly when the Z-Score gate is crossed.
    ///
    /// **Validates: Requirement 4.2, 16.3**
    #[test]
    fn prop4_one_byte_above_default_floor_raises_rate_burst_anomaly() {
        let src_ip = Ipv4Addr::new(10, 42, 0, 2);
        let detector = detector_with_floor(10_000_000);
        let raised = warmed_burst_raises_rate_burst(&detector, src_ip, 100, 10_000_001);
        assert!(
            raised,
            "10_000_001 bytes (one above default 10 MB floor) MUST raise RateBurstAnomaly (Req 4.2, 16.3)"
        );
    }

    /// Req 16.3 regression: a genuine 150 MB burst after a 10 MB baseline MUST
    /// raise a RateBurstAnomaly (preserving test_adaptive_ewma_detection behaviour).
    ///
    /// **Validates: Requirement 16.3**
    #[test]
    fn prop4_genuine_150mb_burst_raises_rate_burst_anomaly() {
        let src_ip = Ipv4Addr::new(10, 42, 0, 3);
        // Use the default floor (10 MB) and the default z_score_threshold (3.0)
        // to match the existing regression test.
        let detector = FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            rate_burst_min_bytes: 10_000_000,
            z_score_threshold: 3.0,
            max_flow_bytes: u64::MAX / 2,
            ..AnomalyThresholds::default()
        });
        // Warm with 10 MB baseline flows (same as test_adaptive_ewma_detection).
        warm_ewma(&detector, src_ip, 10_000_000, 50);
        // 150 MB spike — vastly exceeds the Z-Score and is well above the floor.
        let raised = warmed_burst_raises_rate_burst(&detector, src_ip, 10_000_000, 150_000_000);
        assert!(
            raised,
            "150 MB burst after 10 MB baseline MUST raise RateBurstAnomaly (Req 16.3)"
        );
    }
}

/// Property 5: Seasonal minimum-size boundary.
///
/// For any flow that deviates beyond the seasonal deviation threshold after the
/// learning phase, the engine raises a `SeasonalAnomaly` if and only if the flow
/// size is strictly greater than `seasonal_min_bytes` (default 5 MB).
///
/// **Validates: Requirements 5.1, 5.2, 5.3, 16.4**
#[cfg(test)]
mod property_tests_seasonal_min_size {
    use super::*;
    use proptest::prelude::*;

    // ── helpers ───────────────────────────────────────────────────────────────

    /// Build a non-safe-port flow with the given source IP and byte count.
    /// Port 9002 is absent from all safe-port sets used in this module.
    fn make_flow(src_ip: Ipv4Addr, bytes: u64) -> ParsedFlow {
        ParsedFlow {
            src_ip,
            dst_ip: Ipv4Addr::new(172, 16, 0, 1),
            src_port: 54321,
            dst_port: 9002, // not in any safe-port set
            protocol: 6,    // TCP
            bytes,
            packets: ((bytes / 1500) as u32).max(1),
            tcp_flags: 0,
            timestamp: 0,
            exporter: Ipv4Addr::new(10, 0, 0, 254),
            nas_id: None,
        }
    }

    /// Build a detector whose `seasonal_min_bytes` is `floor` and whose
    /// `seasonal_deviation_threshold` is lowered to `1.0` so that a clear
    /// baseline (small) + large spike reliably crosses the deviation gate
    /// without needing an enormous training corpus.
    ///
    /// `max_flow_bytes` is set to `u64::MAX / 2` so `VolumeAnomaly` never
    /// fires, keeping `SeasonalAnomaly` as the only potential output.
    fn detector_with_floor(floor: u64) -> FlowAnomalyDetector {
        FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            seasonal_min_bytes: floor,
            seasonal_deviation_threshold: 1.0,
            // Prevent VolumeAnomaly from interfering with the assertion.
            max_flow_bytes: u64::MAX / 2,
            ..AnomalyThresholds::default()
        })
    }

    /// Prime the Holt-Winters tracker for `src_ip` with `n_warmup` training
    /// samples of `baseline_bytes` each, distributed across the 24-hour period.
    ///
    /// The model must accumulate `sample_count >= 24` before it exits the
    /// learning phase and can emit `SeasonalAnomaly`.  We write directly into
    /// the tracker map to ensure we reach exactly the minimum count needed
    /// without relying on system-clock hour slots.
    fn warm_seasonal(
        detector: &FlowAnomalyDetector,
        src_ip: Ipv4Addr,
        baseline_bytes: u64,
        n_warmup: usize,
    ) {
        if let Ok(mut map) = detector.holt_winters_tracker.write() {
            let tracker = map.entry(src_ip).or_insert_with(|| HoltWinters::new(24));
            for i in 0..n_warmup {
                tracker.update(baseline_bytes as f64, i % 24);
            }
        }
    }

    /// Prime the tracker, then inject a single spike flow of `spike_bytes` via
    /// `check_flow`.  Returns `true` if any `SeasonalAnomaly` was produced.
    fn warmed_spike_raises_seasonal(
        detector: &FlowAnomalyDetector,
        src_ip: Ipv4Addr,
        baseline_bytes: u64,
        spike_bytes: u64,
    ) -> bool {
        // 30 warmup samples exceeds the 24-sample learning-phase threshold.
        warm_seasonal(detector, src_ip, baseline_bytes, 30);
        let spike_flow = make_flow(src_ip, spike_bytes);
        detector
            .check_flow(&spike_flow)
            .iter()
            .any(|a| a.anomaly_type == AnomalyType::SeasonalAnomaly)
    }

    // ── Scenario 1 (Req 5.1, 5.3): bytes ≤ floor → no SeasonalAnomaly ────────
    //
    // For any `floor` in [500 KB, 20 MB] and any `bytes` in [1, floor], a
    // spike that is at or below the noise floor MUST NOT produce a SeasonalAnomaly,
    // even when the deviation ratio would otherwise cross the gate.
    //
    // We prime with 100-byte flows so ANY multi-MB spike is a massive deviation.

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any floor F in [500 KB, 20 MB] and any spike size `bytes` in [1, F],
        /// a deviation-crossing spike of size `bytes` SHALL NOT raise a SeasonalAnomaly
        /// because `bytes` ≤ F (Req 5.1, 5.3).
        ///
        /// The exact-floor case (bytes == F) is explicitly covered here (Req 5.2).
        ///
        /// **Validates: Requirements 5.1, 5.2, 5.3**
        #[test]
        fn prop5_bytes_at_or_below_floor_no_seasonal_anomaly(
            // (floor, bytes): floor in [500 KB, 20 MB], bytes in [1, floor]
            // — includes the exact-floor boundary (Req 5.2).
            (floor, bytes) in (500_000u64..=20_000_000u64)
                .prop_flat_map(|f| (Just(f), 1u64..=f)),
        ) {
            let src_ip = Ipv4Addr::new(10, 50, 0, 1);
            let detector = detector_with_floor(floor);

            // Warm with 100-byte baseline so ANY multi-KB spike crosses the deviation gate.
            let raised = warmed_spike_raises_seasonal(&detector, src_ip, 100, bytes);

            prop_assert!(
                !raised,
                "floor={}, bytes={}: bytes ≤ floor MUST NOT raise SeasonalAnomaly (Req 5.1, 5.2, 5.3)",
                floor, bytes,
            );
        }
    }

    // ── Scenario 2 (Req 5.1, 5.2): bytes strictly > floor → SeasonalAnomaly ──
    //
    // For any `floor` in [500 KB, 5 MB] and any `extra` in [1, 5 MB], a spike
    // of `floor + extra` (strictly greater) that also crosses the deviation gate
    // MUST produce a SeasonalAnomaly.

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any floor F in [500 KB, 5 MB] and extra in [1, 5_000_000],
        /// a spike of size F + extra MUST raise a SeasonalAnomaly (Req 5.1, 5.2).
        ///
        /// **Validates: Requirements 5.1, 5.2, 16.4**
        #[test]
        fn prop5_bytes_strictly_above_floor_raises_seasonal_anomaly(
            floor in 500_000u64..=5_000_000u64,
            extra in 1u64..=5_000_000u64,
        ) {
            let bytes = floor + extra; // strictly > floor
            let src_ip = Ipv4Addr::new(10, 50, 0, 2);
            let detector = detector_with_floor(floor);

            // Warm with 100-byte baseline so the spike is a massive seasonal deviation.
            let raised = warmed_spike_raises_seasonal(&detector, src_ip, 100, bytes);

            prop_assert!(
                raised,
                "floor={}, bytes={} (extra={}): bytes strictly > floor AND deviation exceeded \
                 MUST raise SeasonalAnomaly (Req 5.1, 5.2, 16.4)",
                floor, bytes, extra,
            );
        }
    }

    // ── Scenario 3 (Req 5.3): floor is read from config (configurable) ────────
    //
    // Changing `seasonal_min_bytes` in the config changes the boundary.
    // For two floors f_lo < f_hi and a spike size `bytes` with f_lo < bytes ≤ f_hi,
    // the detector with f_lo fires while the one with f_hi does not.

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For two floors f_lo < f_hi and a spike `bytes` with f_lo < bytes ≤ f_hi,
        /// the detector with f_lo fires a SeasonalAnomaly (bytes > f_lo)
        /// while the detector with f_hi does NOT (bytes ≤ f_hi).
        ///
        /// Proves the floor is read from `AnomalyThresholds.seasonal_min_bytes` (Req 5.3, 16.4).
        ///
        /// **Validates: Requirements 5.3, 16.4**
        #[test]
        fn prop5_floor_from_config_governs_boundary(
            f_lo  in 200_000u64..=2_000_000u64,
            gap   in 500_000u64..=3_000_000u64,
            extra in 1u64..=200_000u64,
        ) {
            // f_hi is strictly above f_lo
            let f_hi = f_lo + gap;
            // bytes is in (f_lo, f_hi] — strictly above f_lo, at or below f_hi
            let bytes = f_lo + extra;
            prop_assume!(bytes <= f_hi);
            prop_assume!(bytes > f_lo);

            // Different src IPs so their Holt-Winters states are independent.
            let src_lo = Ipv4Addr::new(10, 51, 0, 1);
            let src_hi = Ipv4Addr::new(10, 51, 0, 2);

            let det_lo = detector_with_floor(f_lo);
            let det_hi = detector_with_floor(f_hi);

            // Detector with low floor: bytes > f_lo → MUST raise SeasonalAnomaly
            let raised_lo = warmed_spike_raises_seasonal(&det_lo, src_lo, 100, bytes);
            prop_assert!(
                raised_lo,
                "f_lo={}, bytes={}: bytes > f_lo, MUST raise SeasonalAnomaly (Req 5.3)",
                f_lo, bytes,
            );

            // Detector with high floor: bytes ≤ f_hi → MUST NOT raise SeasonalAnomaly
            let raised_hi = warmed_spike_raises_seasonal(&det_hi, src_hi, 100, bytes);
            prop_assert!(
                !raised_hi,
                "f_hi={}, bytes={}: bytes ≤ f_hi, MUST NOT raise SeasonalAnomaly (Req 5.3)",
                f_hi, bytes,
            );
        }
    }

    // ── Deterministic regression tests ────────────────────────────────────────

    /// Req 5.2 regression: exactly 5 MB (the default floor) MUST NOT raise a
    /// SeasonalAnomaly, even when the deviation gate is crossed.
    ///
    /// **Validates: Requirements 5.1, 5.2**
    #[test]
    fn prop5_exactly_default_floor_no_seasonal_anomaly() {
        let src_ip = Ipv4Addr::new(10, 52, 0, 1);
        let detector = detector_with_floor(5_000_000);
        // Warm with 100-byte baseline — a 5 MB flow will massively exceed deviation.
        let raised = warmed_spike_raises_seasonal(&detector, src_ip, 100, 5_000_000);
        assert!(
            !raised,
            "exactly 5 MB (== default floor) MUST NOT raise SeasonalAnomaly (Req 5.2)"
        );
    }

    /// Req 5.2 regression: exactly one byte above the default 5 MB floor MUST
    /// raise a SeasonalAnomaly when the deviation gate is crossed.
    ///
    /// **Validates: Requirements 5.1, 5.2, 16.4**
    #[test]
    fn prop5_one_byte_above_default_floor_raises_seasonal_anomaly() {
        let src_ip = Ipv4Addr::new(10, 52, 0, 2);
        let detector = detector_with_floor(5_000_000);
        let raised = warmed_spike_raises_seasonal(&detector, src_ip, 100, 5_000_001);
        assert!(
            raised,
            "5_000_001 bytes (one above default 5 MB floor) MUST raise SeasonalAnomaly (Req 5.2, 16.4)"
        );
    }

    /// Req 16.4 regression: a genuine 200 MB spike after a 2 MB baseline MUST
    /// raise a SeasonalAnomaly (preserving test_seasonal_anomaly_detection behaviour).
    ///
    /// **Validates: Requirement 16.4**
    #[test]
    fn prop5_genuine_200mb_spike_raises_seasonal_anomaly() {
        let src_ip = Ipv4Addr::new(10, 52, 0, 3);
        // Use the default floor (5 MB) and a lowered deviation threshold (2.0)
        // to match the existing regression test in test_seasonal_anomaly_detection.
        let detector = FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            seasonal_min_bytes: 5_000_000,
            seasonal_deviation_threshold: 2.0,
            max_flow_bytes: u64::MAX / 2,
            ..AnomalyThresholds::default()
        });
        // Warm with 2 MB baseline flows (same as test_seasonal_anomaly_detection).
        warm_seasonal(&detector, src_ip, 2_000_000, 30);
        // 200 MB spike — vastly exceeds both the deviation gate and the floor.
        let raised = warmed_spike_raises_seasonal(&detector, src_ip, 2_000_000, 200_000_000);
        assert!(
            raised,
            "200 MB spike after 2 MB baseline MUST raise SeasonalAnomaly (Req 16.4)"
        );
    }
}

/// Property 10: Magnitude-scaled, clamped severity
///
/// For any triggering measurement strictly above its threshold, the assigned
/// severity is an integer within `[1, 5]`, and is monotonic non-decreasing in
/// the deviation magnitude; when the deviation magnitude is exactly zero (i.e.,
/// `measured <= threshold`), the function returns `None` — for any configured
/// severity-scale parameters.
///
/// **Validates: Requirements 9.1, 9.2, 9.3**
#[cfg(test)]
mod property_tests_scaled_severity {
    use super::*;
    use proptest::prelude::*;

    // ── helpers ───────────────────────────────────────────────────────────────

    /// Build a `FlowAnomalyDetector` wired with custom severity scale parameters.
    /// All other thresholds are left at their defaults.
    fn detector_with_severity_params(base: f64, step: f64) -> FlowAnomalyDetector {
        let thresholds = AnomalyThresholds {
            severity_scale_base: base,
            severity_scale_step: step,
            ..AnomalyThresholds::default()
        };
        FlowAnomalyDetector::with_thresholds(thresholds)
    }

    /// Call `scaled_severity` through the detector (the method is private, so
    /// we test it via the detector struct directly using the same strategy as
    /// the rest of the test suite).
    fn call_scaled_severity(
        detector: &FlowAnomalyDetector,
        measured: f64,
        threshold: f64,
    ) -> Option<u8> {
        detector.scaled_severity(measured, threshold)
    }

    // ── Property 10a: no severity when measured <= threshold (Req 9.2) ────────

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// When `measured <= threshold`, `scaled_severity` returns `None`.
        /// This covers both exact equality (zero deviation) and below-threshold inputs.
        #[test]
        fn prop10_no_severity_at_or_below_threshold(
            // threshold in a realistic range; measured is at most equal to threshold
            threshold in 1.0f64..=1_000_000_000.0f64,
            // measured is in [0.0, threshold]
            fraction in 0.0f64..=1.0f64,
            // severity scale params: base in (0, 10], step > 1
            base in 0.01f64..=10.0f64,
            step in 1.01f64..=10.0f64,
        ) {
            let measured = threshold * fraction;
            let detector = detector_with_severity_params(base, step);
            let result = call_scaled_severity(&detector, measured, threshold);
            prop_assert!(
                result.is_none(),
                "Expected None when measured ({}) <= threshold ({}), got {:?}",
                measured, threshold, result
            );
        }
    }

    // ── Property 10b: severity in [1, 5] when measured > threshold (Req 9.2, 9.3) ──

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// When `measured > threshold`, `scaled_severity` returns `Some(s)` where
        /// `s` is in `[1, 5]` inclusive — for any valid severity scale parameters.
        #[test]
        fn prop10_severity_in_range_when_above_threshold(
            // threshold strictly positive to avoid degenerate divisions
            threshold in f64::EPSILON..=1_000_000_000.0f64,
            // measured is strictly greater: threshold * (1 + positive_excess)
            excess_fraction in f64::EPSILON..=1_000_000.0f64,
            // severity scale params
            base in 0.01f64..=10.0f64,
            step in 1.01f64..=10.0f64,
        ) {
            let measured = threshold * (1.0 + excess_fraction);
            // Guard: ensure measured is actually > threshold (floating point safety)
            prop_assume!(measured > threshold);
            let detector = detector_with_severity_params(base, step);
            let result = call_scaled_severity(&detector, measured, threshold);
            prop_assert!(
                result.is_some(),
                "Expected Some(_) when measured ({}) > threshold ({}), got None",
                measured, threshold
            );
            let s = result.unwrap();
            prop_assert!(
                (1..=5).contains(&s),
                "Severity {} is out of [1, 5] range for measured={}, threshold={}",
                s, measured, threshold
            );
        }
    }

    // ── Property 10c: monotonicity — larger deviation ≥ smaller deviation severity ──

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For a fixed threshold and scale params, if `measured_hi > measured_lo > threshold`,
        /// then `severity(measured_hi) >= severity(measured_lo)`.
        /// Severity is monotonic non-decreasing in the deviation magnitude.
        #[test]
        fn prop10_monotonicity_larger_deviation_severity_geq_smaller(
            threshold in f64::EPSILON..=1_000_000.0f64,
            // lo is some fraction above threshold (small deviation)
            lo_excess in f64::EPSILON..=10.0f64,
            // hi is a larger excess on top of lo
            hi_extra in f64::EPSILON..=1_000_000.0f64,
            base in 0.01f64..=10.0f64,
            step in 1.01f64..=10.0f64,
        ) {
            let measured_lo = threshold * (1.0 + lo_excess);
            let measured_hi = measured_lo + hi_extra;

            // Both must be strictly above threshold for the property to apply
            prop_assume!(measured_lo > threshold);
            prop_assume!(measured_hi > measured_lo);

            let detector = detector_with_severity_params(base, step);
            let sev_lo = call_scaled_severity(&detector, measured_lo, threshold);
            let sev_hi = call_scaled_severity(&detector, measured_hi, threshold);

            prop_assert!(sev_lo.is_some(), "Expected Some for measured_lo={}", measured_lo);
            prop_assert!(sev_hi.is_some(), "Expected Some for measured_hi={}", measured_hi);

            prop_assert!(
                sev_hi.unwrap() >= sev_lo.unwrap(),
                "Monotonicity violated: severity({}) = {} < severity({}) = {} (threshold={}, base={}, step={})",
                measured_hi, sev_hi.unwrap(), measured_lo, sev_lo.unwrap(), threshold, base, step
            );
        }
    }

    // ── Property 10d: exact threshold returns None (Req 9.2 boundary) ────────

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// `measured == threshold` exactly (zero deviation) → `None`.
        #[test]
        fn prop10_exact_threshold_returns_none(
            threshold in f64::EPSILON..=1_000_000_000.0f64,
            base in 0.01f64..=10.0f64,
            step in 1.01f64..=10.0f64,
        ) {
            let detector = detector_with_severity_params(base, step);
            let result = call_scaled_severity(&detector, threshold, threshold);
            prop_assert!(
                result.is_none(),
                "Expected None when measured == threshold ({}), got {:?}",
                threshold, result
            );
        }
    }
}

/// Property 11: Fingerprint determinism
///
/// For any anomaly, computing its fingerprint twice yields identical results, and
/// two anomalies that differ in any distinguishing attribute (type, src IP, dst IP,
/// dst port, protocol, or time bucket) yield different fingerprints.
///
/// **Validates: Requirements 10.1**
#[cfg(test)]
mod property_tests_fingerprint_determinism {
    use super::*;
    use proptest::prelude::*;

    // ── generators ────────────────────────────────────────────────────────────

    /// Generate a valid IPv4 address string (e.g., "192.168.1.1").
    fn arb_ip() -> impl Strategy<Value = String> {
        (0u8..=255u8, 0u8..=255u8, 0u8..=255u8, 0u8..=255u8)
            .prop_map(|(a, b, c, d)| format!("{}.{}.{}.{}", a, b, c, d))
    }

    /// Generate one of the six anomaly type strings used by the engine.
    fn arb_anomaly_type() -> impl Strategy<Value = &'static str> {
        prop_oneof![
            Just("VolumeAnomaly"),
            Just("PortAnomaly"),
            Just("ProtocolAnomaly"),
            Just("RateBurstAnomaly"),
            Just("SeasonalAnomaly"),
            Just("ScanPattern"),
        ]
    }

    // ── Property 11a: idempotence — same inputs → same fingerprint ────────────

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// Computing `fingerprint_for` twice with identical inputs yields identical
        /// results.  This is the core determinism requirement (Req 10.1).
        #[test]
        fn prop11_same_inputs_same_fingerprint(
            anomaly_type in arb_anomaly_type(),
            src_ip in arb_ip(),
            dst_ip in arb_ip(),
            dst_port in any::<u16>(),
            protocol in any::<u8>(),
            time_bucket in any::<u64>(),
        ) {
            let fp1 = DetectedAnomaly::fingerprint_for(
                anomaly_type, &src_ip, &dst_ip, dst_port, protocol, time_bucket,
            );
            let fp2 = DetectedAnomaly::fingerprint_for(
                anomaly_type, &src_ip, &dst_ip, dst_port, protocol, time_bucket,
            );
            prop_assert_eq!(
                fp1, fp2,
                "fingerprint_for must be deterministic: same inputs must produce the same fingerprint"
            );
        }
    }

    // ── Property 11b: differing anomaly_type → different fingerprint ──────────

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// Two anomalies that are identical except for the anomaly type yield
        /// different fingerprints.
        #[test]
        fn prop11_different_anomaly_type_different_fingerprint(
            src_ip in arb_ip(),
            dst_ip in arb_ip(),
            dst_port in any::<u16>(),
            protocol in any::<u8>(),
            time_bucket in any::<u64>(),
        ) {
            // Use two distinct type strings that are always different
            let type_a = "ScanPattern";
            let type_b = "VolumeAnomaly";

            let fp_a = DetectedAnomaly::fingerprint_for(
                type_a, &src_ip, &dst_ip, dst_port, protocol, time_bucket,
            );
            let fp_b = DetectedAnomaly::fingerprint_for(
                type_b, &src_ip, &dst_ip, dst_port, protocol, time_bucket,
            );
            prop_assert_ne!(
                fp_a, fp_b,
                "Anomalies differing only in anomaly_type must produce different fingerprints \
                 (type_a={}, type_b={}, src={}, dst={}, port={}, proto={}, bucket={})",
                type_a, type_b, src_ip, dst_ip, dst_port, protocol, time_bucket
            );
        }
    }

    // ── Property 11c: differing src_ip → different fingerprint ───────────────

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// Two anomalies that are identical except for the source IP yield
        /// different fingerprints.
        #[test]
        fn prop11_different_src_ip_different_fingerprint(
            anomaly_type in arb_anomaly_type(),
            // Generate two distinct IPs by constructing them from distinct octets
            a1 in 0u8..=254u8,
            b in 0u8..=255u8,
            c in 0u8..=255u8,
            d in 0u8..=255u8,
            dst_ip in arb_ip(),
            dst_port in any::<u16>(),
            protocol in any::<u8>(),
            time_bucket in any::<u64>(),
        ) {
            let src_ip_a = format!("{}.{}.{}.{}", a1, b, c, d);
            let src_ip_b = format!("{}.{}.{}.{}", a1 + 1, b, c, d); // guaranteed different

            let fp_a = DetectedAnomaly::fingerprint_for(
                anomaly_type, &src_ip_a, &dst_ip, dst_port, protocol, time_bucket,
            );
            let fp_b = DetectedAnomaly::fingerprint_for(
                anomaly_type, &src_ip_b, &dst_ip, dst_port, protocol, time_bucket,
            );
            prop_assert_ne!(
                fp_a, fp_b,
                "Anomalies differing only in src_ip must produce different fingerprints \
                 (src_a={}, src_b={})",
                src_ip_a, src_ip_b
            );
        }
    }

    // ── Property 11d: differing dst_ip → different fingerprint ───────────────

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// Two anomalies that are identical except for the destination IP yield
        /// different fingerprints.
        #[test]
        fn prop11_different_dst_ip_different_fingerprint(
            anomaly_type in arb_anomaly_type(),
            src_ip in arb_ip(),
            a1 in 0u8..=254u8,
            b in 0u8..=255u8,
            c in 0u8..=255u8,
            d in 0u8..=255u8,
            dst_port in any::<u16>(),
            protocol in any::<u8>(),
            time_bucket in any::<u64>(),
        ) {
            let dst_ip_a = format!("{}.{}.{}.{}", a1, b, c, d);
            let dst_ip_b = format!("{}.{}.{}.{}", a1 + 1, b, c, d); // guaranteed different

            let fp_a = DetectedAnomaly::fingerprint_for(
                anomaly_type, &src_ip, &dst_ip_a, dst_port, protocol, time_bucket,
            );
            let fp_b = DetectedAnomaly::fingerprint_for(
                anomaly_type, &src_ip, &dst_ip_b, dst_port, protocol, time_bucket,
            );
            prop_assert_ne!(
                fp_a, fp_b,
                "Anomalies differing only in dst_ip must produce different fingerprints \
                 (dst_a={}, dst_b={})",
                dst_ip_a, dst_ip_b
            );
        }
    }

    // ── Property 11e: differing dst_port → different fingerprint ─────────────

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// Two anomalies that are identical except for the destination port yield
        /// different fingerprints.
        #[test]
        fn prop11_different_dst_port_different_fingerprint(
            anomaly_type in arb_anomaly_type(),
            src_ip in arb_ip(),
            dst_ip in arb_ip(),
            // Ensure ports are distinct: port_a in [0, 65534], port_b = port_a + 1
            port_a in 0u16..=65534u16,
            protocol in any::<u8>(),
            time_bucket in any::<u64>(),
        ) {
            let port_b = port_a + 1;

            let fp_a = DetectedAnomaly::fingerprint_for(
                anomaly_type, &src_ip, &dst_ip, port_a, protocol, time_bucket,
            );
            let fp_b = DetectedAnomaly::fingerprint_for(
                anomaly_type, &src_ip, &dst_ip, port_b, protocol, time_bucket,
            );
            prop_assert_ne!(
                fp_a, fp_b,
                "Anomalies differing only in dst_port must produce different fingerprints \
                 (port_a={}, port_b={})",
                port_a, port_b
            );
        }
    }

    // ── Property 11f: differing protocol → different fingerprint ─────────────

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// Two anomalies that are identical except for the protocol byte yield
        /// different fingerprints.
        #[test]
        fn prop11_different_protocol_different_fingerprint(
            anomaly_type in arb_anomaly_type(),
            src_ip in arb_ip(),
            dst_ip in arb_ip(),
            dst_port in any::<u16>(),
            // proto_a in [0, 254], proto_b = proto_a + 1 (guaranteed distinct)
            proto_a in 0u8..=254u8,
            time_bucket in any::<u64>(),
        ) {
            let proto_b = proto_a + 1;

            let fp_a = DetectedAnomaly::fingerprint_for(
                anomaly_type, &src_ip, &dst_ip, dst_port, proto_a, time_bucket,
            );
            let fp_b = DetectedAnomaly::fingerprint_for(
                anomaly_type, &src_ip, &dst_ip, dst_port, proto_b, time_bucket,
            );
            prop_assert_ne!(
                fp_a, fp_b,
                "Anomalies differing only in protocol must produce different fingerprints \
                 (proto_a={}, proto_b={})",
                proto_a, proto_b
            );
        }
    }

    // ── Property 11g: differing time_bucket → different fingerprint ───────────

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// Two anomalies that are identical except for the time bucket yield
        /// different fingerprints.
        #[test]
        fn prop11_different_time_bucket_different_fingerprint(
            anomaly_type in arb_anomaly_type(),
            src_ip in arb_ip(),
            dst_ip in arb_ip(),
            dst_port in any::<u16>(),
            protocol in any::<u8>(),
            // bucket_a in [0, u64::MAX - 1], bucket_b = bucket_a + 1 (guaranteed distinct)
            bucket_a in 0u64..=u64::MAX - 1,
        ) {
            let bucket_b = bucket_a + 1;

            let fp_a = DetectedAnomaly::fingerprint_for(
                anomaly_type, &src_ip, &dst_ip, dst_port, protocol, bucket_a,
            );
            let fp_b = DetectedAnomaly::fingerprint_for(
                anomaly_type, &src_ip, &dst_ip, dst_port, protocol, bucket_b,
            );
            prop_assert_ne!(
                fp_a, fp_b,
                "Anomalies differing only in time_bucket must produce different fingerprints \
                 (bucket_a={}, bucket_b={})",
                bucket_a, bucket_b
            );
        }
    }
}

/// Property 12: Engine dedup suppression
///
/// For any two anomalies sharing a fingerprint emitted within the `dedup_window`,
/// the engine emits the first and suppresses the second.
///
/// **Validates: Requirements 10.2**
#[cfg(test)]
mod property_tests_engine_dedup_suppression {
    use super::*;
    use crate::metrics::GLOBAL_TEST_SERIALIZER;
    use proptest::prelude::*;

    // ── helpers ───────────────────────────────────────────────────────────────

    /// Build a `ParsedFlow` that will produce a `VolumeAnomaly` for any
    /// `max_flow_bytes` threshold.  `VolumeAnomaly` is stateless (no per-IP
    /// tracker), which makes it the cleanest vehicle for dedup testing: two
    /// identical flows always produce the same fingerprint, and the only
    /// mechanism that could suppress the second emission is the dedup window.
    ///
    /// We set `bytes` to `max_flow_bytes + 1` so it always clears the volume
    /// threshold regardless of the exact configured value.
    fn make_volume_flow(
        src_ip: Ipv4Addr,
        dst_ip: Ipv4Addr,
        dst_port: u16,
        protocol: u8,
        max_flow_bytes: u64,
    ) -> ParsedFlow {
        ParsedFlow {
            src_ip,
            dst_ip,
            src_port: 12345,
            dst_port,
            protocol,
            packets: 100,
            bytes: max_flow_bytes + 1, // always exceeds the volume threshold
            tcp_flags: 0,
            timestamp: 0,
            exporter: Ipv4Addr::new(10, 0, 0, 254),
            nas_id: None,
        }
    }

    /// Build a detector with a long dedup window so both flows land inside it.
    /// `max_flow_bytes` is set low so the test flow reliably triggers a
    /// `VolumeAnomaly` without needing multi-GB byte values.
    /// All noise floors are set higher than our flow bytes so only the volume
    /// detector fires (rate-burst and seasonal are not triggered).
    fn detector_with_long_dedup(
        dedup_window_secs: u64,
        max_flow_bytes: u64,
    ) -> FlowAnomalyDetector {
        FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            // Volume threshold: the test flow must exceed this value.
            max_flow_bytes,
            // Large scan threshold so scan detector never fires for our 1-flow test.
            scan_flow_threshold: 1_000_000,
            // Set scan window wide.
            scan_window: Duration::from_secs(3600),
            // Disable rate-burst and seasonal noise floor checks for our flow.
            // Our flow bytes are max_flow_bytes+1 which may be small, so we set
            // noise floors very high to avoid interfering detectors.
            rate_burst_min_bytes: u64::MAX / 2,
            seasonal_min_bytes: u64::MAX / 2,
            // Long dedup window — both flows must fall inside it.
            dedup_window: Duration::from_secs(dedup_window_secs),
            ..AnomalyThresholds::default()
        })
    }

    /// Build a detector for the "outside dedup window" boundary test.
    /// Uses a long dedup window for internal consistency; the "outside window"
    /// scenario is modelled by using two **separate** detector instances each
    /// with a fresh, empty dedup map — the second instance has no record of
    /// the fingerprint, which is equivalent to the window having expired.
    fn detector_for_fresh_map(max_flow_bytes: u64) -> FlowAnomalyDetector {
        FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            max_flow_bytes,
            scan_flow_threshold: 1_000_000,
            scan_window: Duration::from_secs(3600),
            rate_burst_min_bytes: u64::MAX / 2,
            seasonal_min_bytes: u64::MAX / 2,
            dedup_window: Duration::from_secs(3600),
            ..AnomalyThresholds::default()
        })
    }

    /// Return `true` if the given anomaly list contains at least one `VolumeAnomaly`.
    fn has_volume_anomaly(anomalies: &[DetectedAnomaly]) -> bool {
        anomalies
            .iter()
            .any(|a| a.anomaly_type == AnomalyType::VolumeAnomaly)
    }

    // ── Property 12a: same flow twice → first emitted, second suppressed ──────

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any flow that triggers a VolumeAnomaly, submitting the identical
        /// flow a second time within the dedup_window must result in the first
        /// being emitted and the second being suppressed (Req 10.2).
        ///
        /// **Validates: Requirements 10.2**
        #[test]
        fn prop12_same_flow_second_is_suppressed(
            // Source and destination IPs as independent octets.
            src_a in 1u8..=254u8,
            src_b in 0u8..=255u8,
            dst_a in 1u8..=254u8,
            dst_b in 0u8..=255u8,
            // Destination port and protocol vary across cases.
            dst_port in any::<u16>(),
            protocol in any::<u8>(),
            // Volume threshold in [1, 10_000] bytes; flow bytes = threshold + 1.
            max_flow_bytes in 1u64..=10_000u64,
        ) {
            // Serialise with counter-measuring tests: prop12 emits VolumeAnomaly
            // which would interfere with prop17_volume's delta measurement.
            let _guard = GLOBAL_TEST_SERIALIZER.lock().unwrap_or_else(|e| e.into_inner());

            let src_ip = Ipv4Addr::new(src_a, src_b, 0, 1);
            let dst_ip = Ipv4Addr::new(dst_a, dst_b, 0, 2);

            // Detector with a 1-hour dedup window — both flows land inside it.
            let detector = detector_with_long_dedup(3600, max_flow_bytes);

            let flow = make_volume_flow(src_ip, dst_ip, dst_port, protocol, max_flow_bytes);

            // First submission: must emit a VolumeAnomaly.
            let first = detector.check_flow(&flow);
            prop_assert!(
                has_volume_anomaly(&first),
                "First flow submission must emit a VolumeAnomaly \
                 (src={}, dst={}, port={}, proto={}, bytes={}+1 > max={})",
                src_ip, dst_ip, dst_port, protocol, max_flow_bytes, max_flow_bytes
            );

            // Second submission (identical flow, same detector, within dedup_window):
            // the fingerprint was recorded by the first emission; must be suppressed.
            let second = detector.check_flow(&flow);
            prop_assert!(
                !has_volume_anomaly(&second),
                "Second identical flow within dedup_window must be SUPPRESSED \
                 (src={}, dst={}, port={}, proto={}, bytes={}+1)",
                src_ip, dst_ip, dst_port, protocol, max_flow_bytes
            );
        }
    }

    // ── Property 12b: different fingerprints → both emitted ───────────────────

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// Two flows that differ in at least one distinguishing attribute (and
        /// therefore produce different fingerprints) must BOTH be emitted, even
        /// when submitted in immediate succession on the same detector instance.
        ///
        /// Here we guarantee a different fingerprint by using two distinct src IPs
        /// (different first octet, same structure).
        ///
        /// **Validates: Requirements 10.2**
        #[test]
        fn prop12_different_fingerprints_both_emitted(
            // Use two distinct first octets to guarantee different src IPs.
            src_a1 in 1u8..=127u8,
            src_b in 0u8..=255u8,
            dst_a in 1u8..=254u8,
            dst_b in 0u8..=255u8,
            dst_port in any::<u16>(),
            protocol in any::<u8>(),
            max_flow_bytes in 1u64..=10_000u64,
        ) {
            // Serialise with counter-measuring tests.
            let _guard = GLOBAL_TEST_SERIALIZER.lock().unwrap_or_else(|e| e.into_inner());

            let src_ip_1 = Ipv4Addr::new(src_a1, src_b, 0, 1);
            // Second src IP: first octet is src_a1 + 128 (always different and valid).
            let src_ip_2 = Ipv4Addr::new(src_a1 + 128, src_b, 0, 1);

            let dst_ip = Ipv4Addr::new(dst_a, dst_b, 0, 2);

            let detector = detector_with_long_dedup(3600, max_flow_bytes);

            // Flow A: from src_ip_1 — different fingerprint from flow B.
            let flow_a = make_volume_flow(src_ip_1, dst_ip, dst_port, protocol, max_flow_bytes);
            // Flow B: from src_ip_2 — different fingerprint from flow A.
            let flow_b = make_volume_flow(src_ip_2, dst_ip, dst_port, protocol, max_flow_bytes);

            let result_a = detector.check_flow(&flow_a);
            let result_b = detector.check_flow(&flow_b);

            prop_assert!(
                has_volume_anomaly(&result_a),
                "Flow A (src={}) must be emitted — distinct fingerprint",
                src_ip_1
            );
            prop_assert!(
                has_volume_anomaly(&result_b),
                "Flow B (src={}) must also be emitted — distinct fingerprint from A (src={})",
                src_ip_2, src_ip_1
            );
        }
    }

    // ── Property 12c: outside the dedup window → re-emitted ──────────────────

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// When the same flow is submitted to two separate detector instances
        /// (each with a fresh, empty dedup map), the second instance must emit the
        /// anomaly — modelling the boundary where the dedup window has expired and
        /// the fingerprint is no longer cached.
        ///
        /// Rationale: we cannot sleep in a property test, so the "outside window"
        /// boundary is represented by a fresh detector whose dedup map has no
        /// record of the fingerprint (equivalent to the window having elapsed).
        ///
        /// **Validates: Requirements 10.2**
        #[test]
        fn prop12_outside_dedup_window_re_emitted(
            src_a in 1u8..=254u8,
            src_b in 0u8..=255u8,
            dst_a in 1u8..=254u8,
            dst_b in 0u8..=255u8,
            dst_port in any::<u16>(),
            protocol in any::<u8>(),
            max_flow_bytes in 1u64..=10_000u64,
        ) {
            // Serialise with counter-measuring tests.
            let _guard = GLOBAL_TEST_SERIALIZER.lock().unwrap_or_else(|e| e.into_inner());

            let src_ip = Ipv4Addr::new(src_a, src_b, 0, 1);
            let dst_ip = Ipv4Addr::new(dst_a, dst_b, 0, 2);

            // First detector: emits the anomaly and records the fingerprint.
            let detector_first = detector_for_fresh_map(max_flow_bytes);
            let flow = make_volume_flow(src_ip, dst_ip, dst_port, protocol, max_flow_bytes);
            let first = detector_first.check_flow(&flow);
            prop_assert!(
                has_volume_anomaly(&first),
                "First detector must emit the VolumeAnomaly (src={}, dst={}, port={})",
                src_ip, dst_ip, dst_port
            );

            // Second detector: fresh dedup map (simulates expired/outside window).
            // Must re-emit the anomaly because the fingerprint is unknown.
            let detector_second = detector_for_fresh_map(max_flow_bytes);
            let second = detector_second.check_flow(&flow);
            prop_assert!(
                has_volume_anomaly(&second),
                "Second detector (fresh dedup map / outside window) must RE-EMIT the anomaly \
                 (src={}, dst={}, port={})",
                src_ip, dst_ip, dst_port
            );
        }
    }
}

/// Property 17: Detection counters match emissions
///
/// For any flow that produces N emissions of a given anomaly type, the
/// `ANOMALY_DETECTIONS[ANOMALY_TYPE_*]` counter in `metrics.rs` increases
/// by exactly N.
///
/// **Validates: Requirements 15.1**
#[cfg(test)]
mod property_tests_detection_counters {
    use super::*;
    use crate::metrics::{
        ANOMALY_DETECTIONS, ANOMALY_TYPE_RATE_BURST, ANOMALY_TYPE_SCAN, ANOMALY_TYPE_VOLUME,
        GLOBAL_TEST_SERIALIZER,
    };
    use proptest::prelude::*;
    use std::sync::atomic::Ordering;

    // ── helpers ───────────────────────────────────────────────────────────────

    fn make_flow(
        src_ip: Ipv4Addr,
        dst_ip: Ipv4Addr,
        dst_port: u16,
        protocol: u8,
        bytes: u64,
    ) -> ParsedFlow {
        ParsedFlow {
            src_ip,
            dst_ip,
            src_port: 12345,
            dst_port,
            protocol,
            bytes,
            packets: (bytes / 1500).max(1) as u32,
            tcp_flags: 0,
            timestamp: 0,
            exporter: Ipv4Addr::new(10, 0, 0, 1),
            nas_id: None,
        }
    }

    /// Build a minimal detector configured to emit ONLY VolumeAnomaly for a
    /// flow with `bytes > max_flow_bytes`.  All other detectors are either
    /// disabled (high noise floors) or use safe ports so the scan counter
    /// never fires on our test port 443.
    fn volume_only_detector(max_flow_bytes: u64) -> FlowAnomalyDetector {
        FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            max_flow_bytes,
            // Disable scan: safe-port 443 means no scan count increments.
            scan_flow_threshold: 1_000_000,
            scan_safe_ports: vec![80, 443, 53, 8000, 8080, 8443],
            // Disable rate-burst and seasonal noise floors for our flow bytes.
            rate_burst_min_bytes: u64::MAX / 2,
            seasonal_min_bytes: u64::MAX / 2,
            // Short dedup window so repeated flows are re-emitted (1 second).
            dedup_window: Duration::from_secs(1),
            ..AnomalyThresholds::default()
        })
    }

    /// Build a detector with a very small scan_flow_threshold to trigger
    /// ScanPattern quickly without flooding proptest with thousands of flows.
    fn scan_detector(scan_flow_threshold: usize) -> FlowAnomalyDetector {
        FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            // Volume threshold very high so volume never fires on our small flows.
            max_flow_bytes: u64::MAX / 2,
            scan_flow_threshold,
            scan_window: Duration::from_secs(300),
            scan_cooldown: Duration::from_secs(0), // no cooldown so we can fire again quickly
            // Safe-port list does NOT include port 9999 (used by test flows).
            scan_safe_ports: vec![80, 443, 53, 8000, 8080, 8443],
            rate_burst_min_bytes: u64::MAX / 2,
            seasonal_min_bytes: u64::MAX / 2,
            dedup_window: Duration::from_secs(1),
            ..AnomalyThresholds::default()
        })
    }

    /// Build a detector set up for rate-burst detection.
    /// Warm phase: feed `warm_count` flows of `warm_bytes` bytes to build a
    /// baseline, then the caller injects one large burst flow.
    fn rate_burst_detector(rate_burst_min_bytes: u64) -> FlowAnomalyDetector {
        FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            // Volume threshold very high so volume never fires on our burst flow.
            max_flow_bytes: u64::MAX / 2,
            // Scan threshold very high so scan never fires.
            scan_flow_threshold: 1_000_000,
            scan_safe_ports: vec![80, 443, 53, 8000, 8080, 8443],
            // Apply the rate-burst noise floor the test uses.
            rate_burst_min_bytes,
            // Seasonal minimum very high so seasonal never fires.
            seasonal_min_bytes: u64::MAX / 2,
            dedup_window: Duration::from_secs(1),
            z_score_threshold: 3.0,
            ..AnomalyThresholds::default()
        })
    }

    // ── Property 17a: VolumeAnomaly counter delta equals emission count ───────

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any flow that produces a VolumeAnomaly, submitting it once
        /// increments `ANOMALY_DETECTIONS[ANOMALY_TYPE_VOLUME]` by exactly 1.
        ///
        /// We use unique per-case src IPs derived from proptest parameters so
        /// there is no stateful-tracker interaction between runs.
        ///
        /// **Validates: Requirements 15.1**
        #[test]
        fn prop17_volume_counter_delta_equals_emissions(
            src_a in 1u8..=200u8,
            src_b in 1u8..=200u8,
            // Volume threshold: 1 B – 50 000 B.  Flow bytes = threshold + 1.
            max_flow_bytes in 1u64..=50_000u64,
        ) {
            // Serialise access to the global ANOMALY_DETECTIONS counter.
            let _guard = GLOBAL_TEST_SERIALIZER.lock().unwrap_or_else(|e| e.into_inner());

            let src_ip = Ipv4Addr::new(src_a, src_b, 1, 1);
            let dst_ip = Ipv4Addr::new(8, 8, 8, 8);

            let detector = volume_only_detector(max_flow_bytes);
            let flow = make_flow(src_ip, dst_ip, 443, 6, max_flow_bytes + 1);

            // Read counter BEFORE submission.
            let before = ANOMALY_DETECTIONS[ANOMALY_TYPE_VOLUME].load(Ordering::Relaxed);

            // Submit: flow.bytes > max_flow_bytes guarantees exactly one VolumeAnomaly.
            let anomalies = detector.check_flow(&flow);

            // Read counter AFTER submission.
            let after = ANOMALY_DETECTIONS[ANOMALY_TYPE_VOLUME].load(Ordering::Relaxed);
            let delta = after - before;

            // Count VolumeAnomaly emissions in the returned Vec.
            let emitted_n = anomalies
                .iter()
                .filter(|a| a.anomaly_type == AnomalyType::VolumeAnomaly)
                .count() as u64;

            prop_assert_eq!(
                delta, emitted_n,
                "ANOMALY_DETECTIONS[VOLUME] delta ({}) must equal the number of \
                 VolumeAnomaly entries in the returned Vec ({}) \
                 (src={}, max_flow_bytes={}, flow_bytes={})",
                delta, emitted_n, src_ip, max_flow_bytes, max_flow_bytes + 1
            );

            // Sanity: we configured the detector so exactly 1 emission is expected.
            prop_assert_eq!(
                emitted_n, 1,
                "Expected exactly 1 VolumeAnomaly emission (src={}, bytes={}+1)",
                src_ip, max_flow_bytes
            );
        }
    }

    // ── Property 17b: ScanPattern counter delta equals emission count ─────────

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any sequence of flows that crosses the scan_flow_threshold exactly
        /// once, `ANOMALY_DETECTIONS[ANOMALY_TYPE_SCAN]` increases by exactly 1.
        ///
        /// Strategy: use `scan_flow_threshold = 5`.  Send `threshold + 1` flows to
        /// a non-safe port from a unique src IP (derived from the proptest octets).
        /// Exactly one ScanPattern must be emitted on the crossing flow, and the
        /// counter must increase by 1.
        ///
        /// **Validates: Requirements 15.1**
        #[test]
        fn prop17_scan_counter_delta_equals_emissions(
            src_a in 1u8..=200u8,
            src_b in 1u8..=200u8,
        ) {
            // Serialise access to the ANOMALY_DETECTIONS[SCAN] counter.
            let _guard = GLOBAL_TEST_SERIALIZER.lock().unwrap_or_else(|e| e.into_inner());

            // Small threshold so we only need 6 flows to trigger.
            let threshold = 5usize;
            let detector = scan_detector(threshold);

            // Unique src IP per proptest case to avoid cooldown state interference.
            let src_ip = Ipv4Addr::new(src_a, src_b, 2, 1);
            let dst_ip = Ipv4Addr::new(8, 8, 8, 8);

            // Read counter BEFORE all submissions.
            let before = ANOMALY_DETECTIONS[ANOMALY_TYPE_SCAN].load(Ordering::Relaxed);

            // Send threshold+1 flows to non-safe port 9999.
            // The (threshold+1)-th flow will cross `count > threshold` and emit.
            let mut total_scan_emitted: u64 = 0;
            for _ in 0..=(threshold as u64) {
                let flow = make_flow(src_ip, dst_ip, 9999, 6, 100);
                let anomalies = detector.check_flow(&flow);
                total_scan_emitted += anomalies
                    .iter()
                    .filter(|a| a.anomaly_type == AnomalyType::ScanPattern)
                    .count() as u64;
            }

            // Read counter AFTER all submissions.
            let after = ANOMALY_DETECTIONS[ANOMALY_TYPE_SCAN].load(Ordering::Relaxed);
            let delta = after - before;

            prop_assert_eq!(
                delta, total_scan_emitted,
                "ANOMALY_DETECTIONS[SCAN] delta ({}) must equal emitted ScanPattern count ({}) \
                 (src={}, threshold={})",
                delta, total_scan_emitted, src_ip, threshold
            );

            // Sanity: exactly one ScanPattern should have fired.
            prop_assert_eq!(
                total_scan_emitted, 1,
                "Expected exactly 1 ScanPattern emission for threshold={} (src={})",
                threshold, src_ip
            );
        }
    }

    // ── Property 17c: RateBurstAnomaly counter delta equals emission count ────

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For a warm-then-burst sequence, `ANOMALY_DETECTIONS[ANOMALY_TYPE_RATE_BURST]`
        /// increases by exactly the number of RateBurstAnomaly entries returned.
        ///
        /// Strategy: warm with 50 flows of 1 000 bytes to establish a tight EWMA
        /// baseline, then inject one flow of `rate_burst_min_bytes + 1` bytes.
        /// The burst flow is above the noise floor and above the Z-Score threshold
        /// (by a wide margin), so exactly 1 RateBurstAnomaly is expected.
        ///
        /// Because the EWMA tracker is keyed by src IP, we use a unique IP per
        /// proptest case so cases don't share baseline state.
        ///
        /// **Validates: Requirements 15.1**
        #[test]
        fn prop17_rate_burst_counter_delta_equals_emissions(
            src_a in 1u8..=200u8,
            src_b in 1u8..=200u8,
            // Noise floor in 10 000 – 100 000 bytes range.
            rate_burst_min_bytes in 10_000u64..=100_000u64,
        ) {
            // Serialise access to the ANOMALY_DETECTIONS[RATE_BURST] counter.
            let _guard = GLOBAL_TEST_SERIALIZER.lock().unwrap_or_else(|e| e.into_inner());

            let src_ip = Ipv4Addr::new(src_a, src_b, 3, 1);
            let dst_ip = Ipv4Addr::new(8, 8, 8, 8);

            let detector = rate_burst_detector(rate_burst_min_bytes);

            // Warm phase: 50 flows of 1 000 bytes to build a low EWMA baseline.
            let warm_flow = make_flow(src_ip, dst_ip, 443, 6, 1_000);
            for _ in 0..50 {
                let _ = detector.check_flow(&warm_flow);
            }

            // Read counter BEFORE the burst flow.
            let before = ANOMALY_DETECTIONS[ANOMALY_TYPE_RATE_BURST].load(Ordering::Relaxed);

            // Burst flow: bytes well above the noise floor and EWMA baseline.
            // Using 200× the noise floor guarantees the Z-Score is far above threshold.
            let burst_bytes = rate_burst_min_bytes * 200;
            let burst_flow = make_flow(src_ip, dst_ip, 443, 6, burst_bytes);
            let anomalies = detector.check_flow(&burst_flow);

            // Read counter AFTER the burst flow.
            let after = ANOMALY_DETECTIONS[ANOMALY_TYPE_RATE_BURST].load(Ordering::Relaxed);
            let delta = after - before;

            let emitted_n = anomalies
                .iter()
                .filter(|a| a.anomaly_type == AnomalyType::RateBurstAnomaly)
                .count() as u64;

            prop_assert_eq!(
                delta, emitted_n,
                "ANOMALY_DETECTIONS[RATE_BURST] delta ({}) must equal emitted \
                 RateBurstAnomaly count ({}) \
                 (src={}, noise_floor={}, burst_bytes={})",
                delta, emitted_n, src_ip, rate_burst_min_bytes, burst_bytes
            );

            // Sanity: the burst should have fired exactly once (no dedup suppression
            // within a 1-second window on the first submission).
            prop_assert_eq!(
                emitted_n, 1,
                "Expected exactly 1 RateBurstAnomaly from burst \
                 (src={}, noise_floor={}, burst_bytes={})",
                src_ip, rate_burst_min_bytes, burst_bytes
            );
        }
    }
}

/// Property 18: Suppression counters match suppressions
///
/// For each suppression reason, the corresponding counter in `metrics.rs` increases
/// by exactly the number of suppressions that occurred.
///
/// Four suppression reasons are covered:
/// 1. **SafePort** (`ANOMALY_SUPPRESSIONS_SAFEPORT`): N flows to safe-port destinations
///    each increment the safe-port counter by 1.
/// 2. **Cooldown** (`ANOMALY_SUPPRESSIONS_COOLDOWN`): after a ScanPattern fires, each
///    subsequent flow from the same source within the cooldown window increments the
///    cooldown counter.
/// 3. **NoiseFloor** (`ANOMALY_SUPPRESSIONS_NOISEFLOOR`): flows that cross the z-score
///    threshold but are at/below `rate_burst_min_bytes` (rate-burst path), or that cross
///    the deviation threshold but are at/below `seasonal_min_bytes` (seasonal path).
/// 4. **Dedup** (`ANOMALY_SUPPRESSIONS_DEDUP`): the second identical flow (same
///    fingerprint, same detector, within dedup_window) increments the dedup counter.
///
/// **Validates: Requirements 15.2**
#[cfg(test)]
mod property_tests_suppression_counters {
    use super::*;
    use crate::metrics::{
        ANOMALY_SUPPRESSIONS_COOLDOWN, ANOMALY_SUPPRESSIONS_DEDUP, ANOMALY_SUPPRESSIONS_NOISEFLOOR,
        ANOMALY_SUPPRESSIONS_SAFEPORT, GLOBAL_TEST_SERIALIZER,
    };
    use proptest::prelude::*;
    use std::net::Ipv4Addr;
    use std::sync::atomic::Ordering;

    // ── helpers ───────────────────────────────────────────────────────────────

    /// Build a minimal `ParsedFlow` with the given fields.
    fn make_flow(
        src_ip: Ipv4Addr,
        dst_ip: Ipv4Addr,
        dst_port: u16,
        protocol: u8,
        bytes: u64,
    ) -> ParsedFlow {
        ParsedFlow {
            src_ip,
            dst_ip,
            src_port: 12345,
            dst_port,
            protocol,
            bytes,
            packets: (bytes / 1500 + 1) as u32,
            tcp_flags: 0,
            timestamp: 0,
            exporter: Ipv4Addr::new(10, 0, 0, 254),
            nas_id: None,
        }
    }

    /// Build a detector with a trivially-small scan threshold so the scan fires quickly.
    /// The prune interval is set very large so pruning never runs during the test.
    /// `dedup_window` is set very large so the dedup map never expires within a test.
    fn scan_detector(
        scan_threshold: usize,
        safe_ports: Vec<u16>,
        cooldown: Duration,
    ) -> FlowAnomalyDetector {
        FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            scan_flow_threshold: scan_threshold,
            scan_window: Duration::from_secs(3600),
            scan_cooldown: cooldown,
            scan_safe_ports: safe_ports,
            // Disable volume/rate-burst/seasonal/port/protocol detectors so they do
            // not fire and contaminate the safe-port or cooldown counter reads.
            max_flow_bytes: u64::MAX / 2,
            rate_burst_min_bytes: u64::MAX / 2,
            seasonal_min_bytes: u64::MAX / 2,
            suspicious_port_threshold: u16::MAX,
            suspicious_protocols: vec![],
            prune_interval_flows: u64::MAX,
            dedup_window: Duration::from_secs(3600),
            ..AnomalyThresholds::default()
        })
    }

    /// Build a detector tuned for rate-burst noise-floor testing.
    /// The EWMA z-score threshold is set very low (0.0001) so almost any flow
    /// deviates, and `rate_burst_min_bytes` is the floor under test.
    /// `seasonal_deviation_threshold` is set very high to prevent the seasonal
    /// path from also triggering a NoiseFloor suppression during the test flows.
    fn rate_burst_noise_floor_detector(floor: u64) -> FlowAnomalyDetector {
        FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            // Set z-score threshold very low so any flow with variance triggers.
            z_score_threshold: 0.0001,
            rate_burst_min_bytes: floor,
            // Disable other detectors.
            max_flow_bytes: u64::MAX / 2,
            scan_flow_threshold: 1_000_000,
            seasonal_min_bytes: u64::MAX / 2,
            // Set seasonal deviation threshold extremely high so the seasonal
            // path never reaches its noise-floor check during the test flows.
            // This prevents the 24th+ warm-up sample crossing the seasonal gate
            // and incrementing the NoiseFloor counter a second time.
            seasonal_deviation_threshold: f64::MAX / 2.0,
            suspicious_port_threshold: u16::MAX,
            suspicious_protocols: vec![],
            scan_safe_ports: vec![],
            prune_interval_flows: u64::MAX,
            dedup_window: Duration::from_secs(3600),
            ..AnomalyThresholds::default()
        })
    }

    /// Build a detector tuned for volume-based dedup counter testing.
    /// Volume anomaly is stateless so it reliably produces a consistent fingerprint.
    fn volume_dedup_detector(max_flow_bytes: u64) -> FlowAnomalyDetector {
        FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            max_flow_bytes,
            // Disable scan / rate-burst / seasonal / port / protocol detectors.
            scan_flow_threshold: 1_000_000,
            scan_window: Duration::from_secs(3600),
            rate_burst_min_bytes: u64::MAX / 2,
            seasonal_min_bytes: u64::MAX / 2,
            suspicious_port_threshold: u16::MAX,
            suspicious_protocols: vec![],
            scan_safe_ports: vec![],
            prune_interval_flows: u64::MAX,
            // Long dedup window so the second flow is always within it.
            dedup_window: Duration::from_secs(3600),
            ..AnomalyThresholds::default()
        })
    }

    // ── Property 18a: SafePort counter increments by N ─────────────────────────
    //
    // Sending N flows to a safe-port destination increments
    // ANOMALY_SUPPRESSIONS_SAFEPORT by exactly N.
    //
    // Design: use unique source IPs per test run (derived from generated octets)
    // to avoid cross-contamination of the scan_tracker across concurrent tests.

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any N in [1, 20], sending N flows whose `dst_port` is in the
        /// configured `scan_safe_ports` increments `ANOMALY_SUPPRESSIONS_SAFEPORT`
        /// by exactly N.
        ///
        /// **Validates: Requirements 15.2**
        #[test]
        fn prop18a_safeport_counter_increments_by_n(
            n in 1usize..=20usize,
            src_a in 1u8..=254u8,
            src_b in 0u8..=255u8,
        ) {
            // Serialise with all tests that could increment ANOMALY_SUPPRESSIONS_SAFEPORT
            // (e.g. prop3 safe-port exclusion tests, prop17 tests using port 443).
            let _guard = GLOBAL_TEST_SERIALIZER.lock().unwrap_or_else(|e| e.into_inner());

            let safe_ports = vec![443u16, 80u16, 53u16];
            let detector = scan_detector(100_000, safe_ports.clone(), Duration::from_secs(600));

            let src_ip = Ipv4Addr::new(src_a, src_b, 42, 1);
            let dst_ip = Ipv4Addr::new(8, 8, 8, 8);

            // Delta measurement — global counter is shared across all tests.
            let before = ANOMALY_SUPPRESSIONS_SAFEPORT.load(Ordering::Relaxed);

            for _ in 0..n {
                // Port 443 is in the safe_ports list.
                let flow = make_flow(src_ip, dst_ip, 443, 6, 100);
                let _ = detector.check_flow(&flow);
            }

            let after = ANOMALY_SUPPRESSIONS_SAFEPORT.load(Ordering::Relaxed);
            let delta = after - before;

            prop_assert_eq!(
                delta, n as u64,
                "Expected safe-port counter to increment by {} (N flows to port 443), got delta={}",
                n, delta
            );
        }
    }

    // ── Property 18b: Cooldown counter increments by M ─────────────────────────
    //
    // After a ScanPattern fires, each subsequent non-safe-port flow from the same
    // source within the cooldown window increments ANOMALY_SUPPRESSIONS_COOLDOWN.
    //
    // Strategy:
    //   1. Use a small scan_threshold T so the trigger fires quickly.
    //   2. Send T+1 flows → triggers the ScanPattern, sets cooldown.
    //   3. Send M more flows → each is suppressed by cooldown → delta = M.

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any T in [5, 20] and M in [1, 10]:
        /// after a ScanPattern fires at flow T+1, the next M flows from the same
        /// source increment `ANOMALY_SUPPRESSIONS_COOLDOWN` by exactly M.
        ///
        /// **Validates: Requirements 15.2**
        #[test]
        fn prop18b_cooldown_counter_increments_by_m(
            threshold in 5usize..=20usize,
            m in 1usize..=10usize,
            src_a in 1u8..=254u8,
            src_b in 0u8..=255u8,
        ) {
            // Use a 1-hour cooldown so no flow escapes suppression within this test.
            let detector = scan_detector(threshold, vec![], Duration::from_secs(3600));

            // Use a unique src_ip per test case to isolate the scan_tracker state.
            let src_ip = Ipv4Addr::new(src_a, src_b, 43, 1);
            let dst_ip = Ipv4Addr::new(10, 0, 0, 2);
            let non_safe_port = 9999u16; // not in safe_ports (empty list)

            // Phase 1: fire the ScanPattern.  T+1 flows trigger it.
            for _ in 0..=(threshold) {
                let flow = make_flow(src_ip, dst_ip, non_safe_port, 6, 100);
                let _ = detector.check_flow(&flow);
            }

            // Delta measurement starts AFTER the ScanPattern trigger phase.
            let before = ANOMALY_SUPPRESSIONS_COOLDOWN.load(Ordering::Relaxed);

            // Phase 2: M additional flows from same source — each suppressed by cooldown.
            for _ in 0..m {
                let flow = make_flow(src_ip, dst_ip, non_safe_port, 6, 100);
                let _ = detector.check_flow(&flow);
            }

            let after = ANOMALY_SUPPRESSIONS_COOLDOWN.load(Ordering::Relaxed);
            let delta = after - before;

            prop_assert_eq!(
                delta, m as u64,
                "Expected cooldown counter to increment by {} (M post-trigger flows), got delta={}",
                m, delta
            );
        }
    }

    // ── Property 18c: NoiseFloor counter increments for rate-burst path ─────────
    //
    // For the rate-burst path: flows that cross the Z-score threshold but whose
    // byte count is <= rate_burst_min_bytes increment ANOMALY_SUPPRESSIONS_NOISEFLOOR.
    //
    // Strategy: train the EWMA with a small value (1 byte) so the z-score is huge
    // for any larger flow. Then send a flow at exactly the floor so z-score triggers
    // but noise-floor gate suppresses.

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any floor F in [1_000, 10_000_000] and any N in [1, 5]:
        /// a flow of exactly F bytes that deviates beyond the z-score threshold
        /// (achieved by training with 1-byte flows) increments
        /// `ANOMALY_SUPPRESSIONS_NOISEFLOOR` by at least N.
        ///
        /// We use `at least N` rather than `exactly N` because other concurrent
        /// tests may also increment the noise-floor counter; delta is a lower bound
        /// from our N flows but could be higher if other test threads run concurrently.
        /// We enforce `delta == N` by using unique source IPs per case to isolate
        /// EWMA tracker state.
        ///
        /// **Validates: Requirements 15.2**
        #[test]
        fn prop18c_noisefloor_counter_increments_rate_burst(
            floor in 1_000u64..=10_000_000u64,
            n in 1usize..=5usize,
            src_a in 1u8..=254u8,
            src_b in 0u8..=255u8,
        ) {
            // Use a unique src_ip per case so each EWMA tracker is independent.
            let src_ip = Ipv4Addr::new(src_a, src_b, 44, 1);
            let dst_ip = Ipv4Addr::new(172, 16, 0, 1);

            let detector = rate_burst_noise_floor_detector(floor);

            // Warm the EWMA: send 20 flows of exactly 1 byte so the mean is ~1.
            // A subsequent floor-sized flow will have an astronomically high z-score.
            for _ in 0..20 {
                let flow = make_flow(src_ip, dst_ip, 9001, 6, 1);
                let _ = detector.check_flow(&flow);
            }

            // Delta measurement starts after the warm-up phase.
            let before = ANOMALY_SUPPRESSIONS_NOISEFLOOR.load(Ordering::Relaxed);

            // Send N flows of exactly `floor` bytes.
            // Z-score >> z_score_threshold (0.0001) so the z-score gate passes.
            // Bytes == floor so `value <= rate_burst_min_bytes` → noise-floor suppression.
            for _ in 0..n {
                let flow = make_flow(src_ip, dst_ip, 9001, 6, floor);
                let _ = detector.check_flow(&flow);
            }

            let after = ANOMALY_SUPPRESSIONS_NOISEFLOOR.load(Ordering::Relaxed);
            let delta = after - before;

            prop_assert_eq!(
                delta, n as u64,
                "Expected noise-floor counter to increment by {} (N flows at exactly floor={} bytes, rate-burst path), got delta={}",
                n, floor, delta
            );
        }
    }

    // ── Property 18d: Dedup counter increments by 1 on second identical flow ───
    //
    // The second flow with the same fingerprint within the dedup_window increments
    // ANOMALY_SUPPRESSIONS_DEDUP by exactly 1.
    //
    // Strategy: use VolumeAnomaly (stateless) with a long dedup_window.

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// For any flow that triggers a VolumeAnomaly, submitting the identical
        /// flow a second time within the dedup_window increments
        /// `ANOMALY_SUPPRESSIONS_DEDUP` by exactly 1.
        ///
        /// **Validates: Requirements 15.2**
        #[test]
        fn prop18d_dedup_counter_increments_on_second_flow(
            src_a in 1u8..=254u8,
            src_b in 0u8..=255u8,
            dst_a in 1u8..=254u8,
            dst_b in 0u8..=255u8,
            dst_port in 0u16..=9999u16,
            protocol in 0u8..=46u8, // avoid 47/50/51 (protocol anomaly) and stay < 50
            max_flow_bytes in 1u64..=10_000u64,
        ) {
            let src_ip = Ipv4Addr::new(src_a, src_b, 45, 1);
            let dst_ip = Ipv4Addr::new(dst_a, dst_b, 45, 2);

            let detector = volume_dedup_detector(max_flow_bytes);

            // Flow that exceeds the volume threshold.
            let flow = make_flow(src_ip, dst_ip, dst_port, protocol, max_flow_bytes + 1);

            // First submission: emitted, fingerprint recorded.
            let _ = detector.check_flow(&flow);

            // Delta measurement starts after the first (non-suppressed) emission.
            let before = ANOMALY_SUPPRESSIONS_DEDUP.load(Ordering::Relaxed);

            // Second identical submission: within dedup_window → suppressed.
            let _ = detector.check_flow(&flow);

            let after = ANOMALY_SUPPRESSIONS_DEDUP.load(Ordering::Relaxed);
            let delta = after - before;

            prop_assert_eq!(
                delta, 1u64,
                "Expected dedup counter to increment by 1 on second identical flow \
                 (src={}, dst={}, port={}, proto={}, bytes={}+1), got delta={}",
                src_ip, dst_ip, dst_port, protocol, max_flow_bytes, delta
            );
        }
    }
}

/// Property 19: Tracker-size gauges reflect actual size
///
/// After a prune sweep, the `SCAN_TRACKER_SIZE`, `EWMA_TRACKER_SIZE`, and
/// `HOLT_WINTERS_TRACKER_SIZE` gauges in `metrics.rs` each reflect the actual
/// number of entries in the corresponding tracker map.
///
/// **Validates: Requirements 15.3**
#[cfg(test)]
mod property_tests_tracker_size_gauges {
    use super::*;
    use crate::analytics::HoltWinters;
    use crate::metrics::{EWMA_TRACKER_SIZE, HOLT_WINTERS_TRACKER_SIZE, SCAN_TRACKER_SIZE};
    use proptest::prelude::*;
    use std::net::Ipv4Addr;
    use std::sync::Mutex;
    use std::sync::atomic::Ordering;

    /// Serialise all gauge-touching tests to prevent cross-test interference.
    /// The tracker-size gauges are global atomics; parallel tests running on
    /// different detectors would overwrite each other's gauge values without
    /// this guard.
    static GAUGE_MUTEX: Mutex<()> = Mutex::new(());

    // ── helpers ───────────────────────────────────────────────────────────────

    /// Build a detector whose prune_interval_flows is set to 1 so that every
    /// call to check_flow triggers a prune sweep. tracker_ttl is set to a very
    /// large value (no TTL expiry during the test), and tracker_max_entries is
    /// set to `max_entries` so we can also verify LRU eviction.
    fn detector_prune_every_flow(max_entries: usize) -> FlowAnomalyDetector {
        FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            // Prune on every single flow — ensures gauge is updated on each check_flow.
            prune_interval_flows: 1,
            // No TTL expiry during the test.
            tracker_ttl: Duration::from_secs(86400 * 365),
            tracker_max_entries: max_entries,
            // Raise the scan threshold far above what we inject so no ScanPattern fires
            // and complicates the flow count.
            scan_flow_threshold: usize::MAX,
            // No safe ports — all flows populate the scan tracker.
            scan_safe_ports: vec![],
            // Disable dedup to avoid interference.
            dedup_window: Duration::from_secs(86400 * 365),
            ..AnomalyThresholds::default()
        })
    }

    /// Insert `n` entries into the scan_tracker directly (bypassing check_flow).
    /// Each entry has a unique src_ip (10.x.y.z encoding).
    fn populate_scan_tracker(detector: &FlowAnomalyDetector, n: usize) {
        if let Ok(mut map) = detector.scan_tracker.write() {
            for i in 0..n {
                let i = i as u32;
                let ip = Ipv4Addr::new(
                    10,
                    ((i >> 16) & 0xFF) as u8,
                    ((i >> 8) & 0xFF) as u8,
                    (i & 0xFF) as u8,
                );
                map.entry(ip).or_insert(ScanState {
                    count: 1,
                    window_start: Instant::now(),
                    cooldown_until: None,
                    last_updated: Instant::now(),
                });
            }
        }
    }

    /// Insert `n` entries into the ewma_tracker directly.
    fn populate_ewma_tracker(detector: &FlowAnomalyDetector, n: usize) {
        if let Ok(mut map) = detector.ewma_tracker.write() {
            for i in 0..n {
                let i = i as u32;
                let ip = Ipv4Addr::new(
                    172,
                    ((i >> 16) & 0xFF) as u8,
                    ((i >> 8) & 0xFF) as u8,
                    (i & 0xFF) as u8,
                );
                map.entry(ip).or_insert(EwmaTracker::new(0.1));
            }
        }
    }

    /// Insert `n` entries into the holt_winters_tracker directly.
    fn populate_holt_winters_tracker(detector: &FlowAnomalyDetector, n: usize) {
        if let Ok(mut map) = detector.holt_winters_tracker.write() {
            for i in 0..n {
                let i = i as u32;
                let ip = Ipv4Addr::new(
                    192,
                    ((i >> 16) & 0xFF) as u8,
                    ((i >> 8) & 0xFF) as u8,
                    (i & 0xFF) as u8,
                );
                map.entry(ip).or_insert(HoltWinters::new(24));
            }
        }
    }

    // ── Property 19a: scan tracker gauge equals actual scan_tracker length ────

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// After injecting 1..=200 unique source IPs into the scan_tracker and then
        /// calling prune_trackers(), SCAN_TRACKER_SIZE must equal the actual
        /// scan_tracker len. The max_entries cap is set well above the injected count
        /// so no LRU eviction occurs.
        ///
        /// **Validates: Requirements 15.3**
        #[test]
        fn prop19_scan_gauge_equals_actual_len(n in 1usize..=200usize) {
            let _guard = GAUGE_MUTEX.lock().unwrap();
            let detector = detector_prune_every_flow(100_000);

            // Pre-populate tracker with n distinct IPs.
            populate_scan_tracker(&detector, n);

            // Trigger a prune sweep. No TTL expiry or LRU eviction will occur
            // because tracker_ttl is huge and max_entries >> n.
            detector.prune_trackers();

            // Read the gauge and the actual map length.
            let gauge = SCAN_TRACKER_SIZE.load(Ordering::Relaxed) as usize;
            let actual = detector.scan_tracker.read().unwrap().len();

            prop_assert_eq!(
                gauge, actual,
                "SCAN_TRACKER_SIZE gauge ({}) must equal actual scan_tracker len ({}) after prune sweep with n={} entries",
                gauge, actual, n
            );
        }
    }

    // ── Property 19b: ewma tracker gauge equals actual ewma_tracker length ────

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// After injecting 1..=200 unique source IPs into the ewma_tracker and then
        /// calling prune_trackers(), EWMA_TRACKER_SIZE must equal the actual
        /// ewma_tracker len.
        ///
        /// **Validates: Requirements 15.3**
        #[test]
        fn prop19_ewma_gauge_equals_actual_len(n in 1usize..=200usize) {
            let _guard = GAUGE_MUTEX.lock().unwrap();
            let detector = detector_prune_every_flow(100_000);

            // Pre-populate ewma tracker with n distinct IPs.
            populate_ewma_tracker(&detector, n);

            // Trigger a prune sweep.
            detector.prune_trackers();

            // Read the gauge and the actual map length.
            let gauge = EWMA_TRACKER_SIZE.load(Ordering::Relaxed) as usize;
            let actual = detector.ewma_tracker.read().unwrap().len();

            prop_assert_eq!(
                gauge, actual,
                "EWMA_TRACKER_SIZE gauge ({}) must equal actual ewma_tracker len ({}) after prune sweep with n={} entries",
                gauge, actual, n
            );
        }
    }

    // ── Property 19c: holt_winters gauge equals actual holt_winters_tracker length

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// After injecting 1..=200 unique source IPs into the holt_winters_tracker
        /// and then calling prune_trackers(), HOLT_WINTERS_TRACKER_SIZE must equal
        /// the actual holt_winters_tracker len.
        ///
        /// **Validates: Requirements 15.3**
        #[test]
        fn prop19_holt_winters_gauge_equals_actual_len(n in 1usize..=200usize) {
            let _guard = GAUGE_MUTEX.lock().unwrap();
            let detector = detector_prune_every_flow(100_000);

            // Pre-populate holt_winters tracker with n distinct IPs.
            populate_holt_winters_tracker(&detector, n);

            // Trigger a prune sweep.
            detector.prune_trackers();

            // Read the gauge and the actual map length.
            let gauge = HOLT_WINTERS_TRACKER_SIZE.load(Ordering::Relaxed) as usize;
            let actual = detector.holt_winters_tracker.read().unwrap().len();

            prop_assert_eq!(
                gauge, actual,
                "HOLT_WINTERS_TRACKER_SIZE gauge ({}) must equal actual holt_winters_tracker len ({}) after prune sweep with n={} entries",
                gauge, actual, n
            );
        }
    }

    // ── Property 19d: all three gauges correct simultaneously (combined sweep) ─

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// After populating all three trackers with distinct IPs and running a single
        /// prune_trackers() sweep, all three gauges must simultaneously equal their
        /// respective actual tracker lengths.
        ///
        /// **Validates: Requirements 15.3**
        #[test]
        fn prop19_all_three_gauges_correct_after_single_sweep(
            n_scan in 1usize..=100usize,
            n_ewma in 1usize..=100usize,
            n_hw in 1usize..=100usize,
        ) {
            let _guard = GAUGE_MUTEX.lock().unwrap();
            let detector = detector_prune_every_flow(100_000);

            // Populate all three trackers independently (different IP ranges so
            // the same Ipv4Addr keys never overlap between trackers).
            populate_scan_tracker(&detector, n_scan);
            populate_ewma_tracker(&detector, n_ewma);
            populate_holt_winters_tracker(&detector, n_hw);

            // Single prune sweep updates all three gauges.
            detector.prune_trackers();

            let gauge_scan = SCAN_TRACKER_SIZE.load(Ordering::Relaxed) as usize;
            let gauge_ewma = EWMA_TRACKER_SIZE.load(Ordering::Relaxed) as usize;
            let gauge_hw = HOLT_WINTERS_TRACKER_SIZE.load(Ordering::Relaxed) as usize;

            let actual_scan = detector.scan_tracker.read().unwrap().len();
            let actual_ewma = detector.ewma_tracker.read().unwrap().len();
            let actual_hw = detector.holt_winters_tracker.read().unwrap().len();

            prop_assert_eq!(
                gauge_scan, actual_scan,
                "SCAN_TRACKER_SIZE gauge ({}) != actual len ({}) after combined sweep (n_scan={})",
                gauge_scan, actual_scan, n_scan
            );
            prop_assert_eq!(
                gauge_ewma, actual_ewma,
                "EWMA_TRACKER_SIZE gauge ({}) != actual len ({}) after combined sweep (n_ewma={})",
                gauge_ewma, actual_ewma, n_ewma
            );
            prop_assert_eq!(
                gauge_hw, actual_hw,
                "HOLT_WINTERS_TRACKER_SIZE gauge ({}) != actual len ({}) after combined sweep (n_hw={})",
                gauge_hw, actual_hw, n_hw
            );
        }
    }

    // ── Property 19e: prune_interval_flows=1 triggers gauge update via check_flow ─

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// When prune_interval_flows=1, each call to check_flow triggers a prune sweep.
        /// After injecting n source IPs via direct map insertion and then submitting
        /// one check_flow call, the gauges must equal the actual tracker sizes.
        ///
        /// This validates the integration between maybe_prune() → prune_trackers()
        /// and the gauge-update code path inside prune_trackers().
        ///
        /// **Validates: Requirements 15.3**
        #[test]
        fn prop19_gauge_updated_via_check_flow_trigger(n in 1usize..=100usize) {
            // prune_interval_flows=1 means every check_flow call triggers maybe_prune
            // → prune_trackers() → gauge update.
            let _guard = GAUGE_MUTEX.lock().unwrap();
            let detector = detector_prune_every_flow(100_000);

            // Populate all three trackers.
            populate_scan_tracker(&detector, n);
            populate_ewma_tracker(&detector, n);
            populate_holt_winters_tracker(&detector, n);

            // Trigger prune via check_flow. Use a tiny-byte, non-safe-port flow that
            // won't add new anomalies but will advance flows_since_prune and trigger
            // the sweep.
            let trigger_flow = ParsedFlow {
                src_ip: Ipv4Addr::new(1, 2, 3, 4),
                dst_ip: Ipv4Addr::new(5, 6, 7, 8),
                src_port: 12345,
                dst_port: 9999, // non-safe port
                protocol: 6,
                bytes: 1, // tiny — well below all thresholds
                packets: 1,
                tcp_flags: 0,
                timestamp: 0,
                exporter: Ipv4Addr::new(10, 0, 0, 1),
                nas_id: None,
            };
            detector.check_flow(&trigger_flow);

            // After check_flow with prune_interval_flows=1, gauges must match actual
            // tracker lengths. (The trigger_flow adds one entry to scan_tracker for
            // 1.2.3.4, so actual scan len is n+1.)
            let gauge_scan = SCAN_TRACKER_SIZE.load(Ordering::Relaxed) as usize;
            let gauge_ewma = EWMA_TRACKER_SIZE.load(Ordering::Relaxed) as usize;
            let gauge_hw = HOLT_WINTERS_TRACKER_SIZE.load(Ordering::Relaxed) as usize;

            let actual_scan = detector.scan_tracker.read().unwrap().len();
            let actual_ewma = detector.ewma_tracker.read().unwrap().len();
            let actual_hw = detector.holt_winters_tracker.read().unwrap().len();

            prop_assert_eq!(
                gauge_scan, actual_scan,
                "After check_flow trigger: SCAN_TRACKER_SIZE ({}) != actual ({}), n={}",
                gauge_scan, actual_scan, n
            );
            prop_assert_eq!(
                gauge_ewma, actual_ewma,
                "After check_flow trigger: EWMA_TRACKER_SIZE ({}) != actual ({}), n={}",
                gauge_ewma, actual_ewma, n
            );
            prop_assert_eq!(
                gauge_hw, actual_hw,
                "After check_flow trigger: HOLT_WINTERS_TRACKER_SIZE ({}) != actual ({}), n={}",
                gauge_hw, actual_hw, n
            );
        }
    }
}

#[cfg(test)]
mod test_allowlist_poll_failure {
    use super::*;
    use std::collections::HashSet;
    use std::net::Ipv4Addr;

    /// When a poll failure occurs (refresh_allow_list is NOT called),
    /// the last-good allow-list is retained and continues to suppress the IP.
    ///
    /// Validates: Requirement 14.5
    #[test]
    fn test_poll_failure_retains_last_good_set() {
        let detector = FlowAnomalyDetector::new();
        let ip = Ipv4Addr::new(10, 100, 0, 251); // Known false-positive source

        // 1. Set initial allow-list (simulating a successful poll)
        let mut initial_set = HashSet::new();
        initial_set.insert(ip);
        detector.refresh_allow_list(initial_set);

        // Verify allow-list contains the IP
        {
            let guard = detector.allow_list.read().unwrap();
            assert!(
                guard.contains(&ip),
                "Allow-list should contain the IP after initial refresh"
            );
        }

        // 2. Simulate poll failure: simply do NOT call refresh_allow_list
        // (In production code, the caller catches the HTTP/parse error and skips the refresh)

        // 3. Verify allow-list STILL contains the IP (last-good set retained)
        {
            let guard = detector.allow_list.read().unwrap();
            assert!(
                guard.contains(&ip),
                "Allow-list must retain last-good set after poll failure (not be cleared)"
            );
        }

        // 4. Verify the IP is still suppressed (flow produces no anomalies)
        let flow = crate::models::ParsedFlow {
            src_ip: ip,
            dst_ip: Ipv4Addr::new(8, 8, 8, 8),
            src_port: 12345,
            dst_port: 80,
            protocol: 6,
            bytes: 200_000_000, // 200 MB — would normally trigger VolumeAnomaly
            packets: 100_000,
            tcp_flags: 0,
            timestamp: 0,
            exporter: Ipv4Addr::new(0, 0, 0, 0),
            nas_id: None,
        };
        let anomalies = detector.check_flow(&flow);
        assert!(
            anomalies.is_empty(),
            "IP from last-good allow-list must still be suppressed after poll failure"
        );
    }

    /// When allow-list is empty and refresh is not called, normal detection proceeds.
    ///
    /// Validates: Requirement 14.4 (empty allow-list is no-op)
    #[test]
    fn test_empty_allowlist_no_suppression() {
        let detector = FlowAnomalyDetector::new();
        let ip = Ipv4Addr::new(10, 100, 0, 252);

        // Default allow-list is empty — no refresh needed
        {
            let guard = detector.allow_list.read().unwrap();
            assert!(guard.is_empty(), "Default allow-list must be empty");
        }

        // Flow from non-allow-listed IP should produce anomalies
        let flow = crate::models::ParsedFlow {
            src_ip: ip,
            dst_ip: Ipv4Addr::new(8, 8, 8, 8),
            src_port: 54321,
            dst_port: 443,
            protocol: 6,
            bytes: 200_000_000, // 200 MB — above volume threshold
            packets: 100_000,
            tcp_flags: 0,
            timestamp: 0,
            exporter: Ipv4Addr::new(0, 0, 0, 0),
            nas_id: None,
        };
        let anomalies = detector.check_flow(&flow);
        let volume_detected = anomalies
            .iter()
            .any(|a| matches!(a.anomaly_type, crate::anomaly::AnomalyType::VolumeAnomaly));
        assert!(
            volume_detected,
            "Non-allow-listed IP must still trigger VolumeAnomaly"
        );
    }
}
