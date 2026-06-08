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

use crate::models::ParsedFlow;
use chrono::Timelike;
use log::warn;
use serde::Serialize;
use std::collections::HashMap;
use std::net::Ipv4Addr;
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
            }
        },
        _ => {
            warn!("anomaly config: {name} invalid/missing, using default {default}");
            default
        }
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
        }
        _ => {
            let default_str: Vec<String> = default.iter().map(|p| p.to_string()).collect();
            warn!(
                "anomaly config: {name} invalid/missing, using default {}",
                default_str.join(",")
            );
            default
        }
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
            rate_burst_min_bytes: parse_or_default(
                "ANOMALY_RATE_BURST_MIN_BYTES",
                10_000_000u64,
            ),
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
    pub description: String,
    #[serde(skip)]
    pub timestamp: Instant,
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
    // Track source IP -> (destination count, last seen)
    // [2026-06-06] Codex
    // CHANGE  : Use Ipv4Addr keys instead of String in tracker maps.
    // REASON  : flow.src_ip is already an Ipv4Addr; storing it as a String
    //           forces a per-flow format!+insert allocation and slows
    //           every tracker lookup.
    // IMPACT  : Tracker lookups use the Ipv4Addr HashEq (no allocation);
    //           DetectedAnomaly.src_ip remains String for JSON output.
    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
    scan_tracker: Arc<RwLock<HashMap<Ipv4Addr, (usize, Instant)>>>,
    // Track source IP -> EWMA Baseline
    ewma_tracker: Arc<RwLock<HashMap<Ipv4Addr, EwmaTracker>>>,
    // Track source IP -> Holt-Winters Seasonal Model
    holt_winters_tracker: Arc<RwLock<HashMap<Ipv4Addr, HoltWinters>>>,
    // Recent anomalies for deduplication
    recent_anomalies: Arc<RwLock<Vec<DetectedAnomaly>>>,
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
            scan_tracker: Arc::new(RwLock::new(HashMap::new())),
            ewma_tracker: Arc::new(RwLock::new(HashMap::new())),
            holt_winters_tracker: Arc::new(RwLock::new(HashMap::new())),
            recent_anomalies: Arc::new(RwLock::new(Vec::new())),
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
            scan_tracker: Arc::new(RwLock::new(HashMap::new())),
            ewma_tracker: Arc::new(RwLock::new(HashMap::new())),
            holt_winters_tracker: Arc::new(RwLock::new(HashMap::new())),
            recent_anomalies: Arc::new(RwLock::new(Vec::new())),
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

        // Store recent anomalies (limit to 1000)
        if !anomalies.is_empty() {
            if let Ok(mut recent) = self.recent_anomalies.write() {
                recent.extend(anomalies.clone());
                if recent.len() > 1000 {
                    recent.drain(0..500);
                }
            }
        }

        anomalies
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

            return Some(DetectedAnomaly {
                anomaly_type: AnomalyType::VolumeAnomaly,
                src_ip: flow.src_ip.to_string(),
                dst_ip: flow.dst_ip.to_string(),
                dst_port: flow.dst_port,
                protocol: flow.protocol,
                bytes: flow.bytes,
                packets: flow.packets,
                severity,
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
            return Some(DetectedAnomaly {
                anomaly_type: AnomalyType::PortAnomaly,
                src_ip: flow.src_ip.to_string(),
                dst_ip: flow.dst_ip.to_string(),
                dst_port: flow.dst_port,
                protocol: flow.protocol,
                bytes: flow.bytes,
                packets: flow.packets,
                severity: 3,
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
            return Some(DetectedAnomaly {
                anomaly_type: AnomalyType::ProtocolAnomaly,
                src_ip: flow.src_ip.to_string(),
                dst_ip: flow.dst_ip.to_string(),
                dst_port: flow.dst_port,
                protocol: flow.protocol,
                bytes: flow.bytes,
                packets: flow.packets,
                severity: 4,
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
        // [2026-06-06] Codex
        // CHANGE  : Use the Ipv4Addr directly as the tracker key.
        // REASON  : Storing a String forces a per-flow format!+insert.
        //           Ipv4Addr is Copy, so the entry API can take it by value.
        // IMPACT  : One allocation removed from the scan tracker path.
        //           The DetectedAnomaly.src_ip String is still built for
        //           JSON output.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
        if let Ok(mut tracker) = self.scan_tracker.write() {
            let entry = tracker.entry(flow.src_ip).or_insert((0, Instant::now()));

            // Reset if too old (5 minutes)
            if entry.1.elapsed() > Duration::from_secs(300) {
                *entry = (1, Instant::now());
            } else {
                entry.0 += 1;
                entry.1 = Instant::now();
            }

            // [2026-05-17] engineer@sistem.id
            // CHANGE  : Increased ScanPattern flow threshold from 50 to 2000 in 5 mins
            // REASON  : Normal active host flow count exceeded 50 easily, causing CPU spikes.
            // IMPACT  : Reduces false positive CPU load in Rust engine, RabbitMQ, and DB.
            // REF     : none
            // Flag if >2000 flows in 5 minutes
            if entry.0 > 2000 {
                return Some(DetectedAnomaly {
                    anomaly_type: AnomalyType::ScanPattern,
                    src_ip: flow.src_ip.to_string(),
                    dst_ip: flow.dst_ip.to_string(),
                    dst_port: flow.dst_port,
                    protocol: flow.protocol,
                    bytes: flow.bytes,
                    packets: flow.packets,
                    severity: 4,
                    description: format!(
                        "Possible port scan from {}: {} connections in 5 minutes",
                        flow.src_ip, entry.0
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
            if z_score > self.thresholds.z_score_threshold && value > 1_000_000.0 {
                // Min 1MB noise floor
                return Some(DetectedAnomaly {
                    anomaly_type: AnomalyType::RateBurstAnomaly,
                    src_ip: flow.src_ip.to_string(),
                    dst_ip: flow.dst_ip.to_string(),
                    dst_port: flow.dst_port,
                    protocol: flow.protocol,
                    bytes: flow.bytes,
                    packets: flow.packets,
                    severity: 3,
                    description: format!(
                        "Statistical Burst Detected! Z-Score: {:.2} (Mean: {:.2} MB)",
                        z_score,
                        tracker.mean / 1_000_000.0
                    ),
                    timestamp: Instant::now(),
                });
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
                .or_insert(HoltWinters::new(24));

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

            if deviation_ratio > self.thresholds.seasonal_deviation_threshold && value > 1_000_000.0
            {
                return Some(DetectedAnomaly {
                    anomaly_type: AnomalyType::SeasonalAnomaly,
                    src_ip: flow.src_ip.to_string(),
                    dst_ip: flow.dst_ip.to_string(),
                    dst_port: flow.dst_port,
                    protocol: flow.protocol,
                    bytes: flow.bytes,
                    packets: flow.packets,
                    severity: 3,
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
        None
    }

    /// Get recent anomalies for API query
    #[allow(dead_code)]
    pub fn get_recent_anomalies(&self, limit: usize) -> Vec<DetectedAnomaly> {
        if let Ok(recent) = self.recent_anomalies.read() {
            recent.iter().rev().take(limit).cloned().collect()
        } else {
            Vec::new()
        }
    }

    /// Get anomaly statistics
    #[allow(dead_code)]
    pub fn get_stats(&self) -> HashMap<String, usize> {
        let mut stats = HashMap::new();

        if let Ok(recent) = self.recent_anomalies.read() {
            for anomaly in recent.iter() {
                let key = format!("{:?}", anomaly.anomaly_type);
                *stats.entry(key).or_insert(0) += 1;
            }
        }

        stats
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
        let detector = FlowAnomalyDetector::new();
        // Simulate scan: Single IP hitting 51 different ports/destinations
        // The detector tracks by Source IP -> Count of unique flows (check_scan_pattern impl seems to just count packets/entries?)
        // Let's check impl: `scan_tracker` maps src_ip -> (count, timestamp).
        // Logic: `entry.0 += 1`. If `entry.0 > 50` -> Scan.

        let mut last_anomalies = Vec::new();
        for i in 0..2005 {
            let mut flow = create_test_flow(100, 80, 6);
            flow.dst_port = 1000 + (i % 10000) as u16; // Different port to simulate scan intent logic (though tracker just counts flows)
            last_anomalies = detector.check_flow(&flow);
        }

        let scan_anomaly = last_anomalies
            .iter()
            .find(|a| a.anomaly_type == AnomalyType::ScanPattern);
        assert!(
            scan_anomaly.is_some(),
            "Should detect scan pattern after 2000 connections"
        );
        assert!(
            scan_anomaly.unwrap().description.contains("connections"),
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
            std::env::set_var("ANOMALY_SCAN_FLOW_THRESHOLD", v.to_string());
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_SCAN_FLOW_THRESHOLD");
            prop_assert_eq!(t.scan_flow_threshold, v);
        }

        /// Valid ANOMALY_TRACKER_MAX_ENTRIES → from_env() returns the parsed value.
        #[test]
        fn prop9_tracker_max_entries_valid(v in 1usize..=500_000usize) {
            let _guard = ENV_MUTEX.lock().unwrap();
            std::env::set_var("ANOMALY_TRACKER_MAX_ENTRIES", v.to_string());
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_TRACKER_MAX_ENTRIES");
            prop_assert_eq!(t.tracker_max_entries, v);
        }
    }

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// Valid ANOMALY_SCAN_WINDOW_SECS → from_env() returns Duration::from_secs(v).
        #[test]
        fn prop9_scan_window_valid(v in 1u64..=86400u64) {
            let _guard = ENV_MUTEX.lock().unwrap();
            std::env::set_var("ANOMALY_SCAN_WINDOW_SECS", v.to_string());
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_SCAN_WINDOW_SECS");
            prop_assert_eq!(t.scan_window, Duration::from_secs(v));
        }

        /// Valid ANOMALY_SCAN_COOLDOWN_SECS → from_env() returns Duration::from_secs(v).
        #[test]
        fn prop9_scan_cooldown_valid(v in 1u64..=86400u64) {
            let _guard = ENV_MUTEX.lock().unwrap();
            std::env::set_var("ANOMALY_SCAN_COOLDOWN_SECS", v.to_string());
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_SCAN_COOLDOWN_SECS");
            prop_assert_eq!(t.scan_cooldown, Duration::from_secs(v));
        }

        /// Valid ANOMALY_TRACKER_TTL_SECS → from_env() returns Duration::from_secs(v).
        #[test]
        fn prop9_tracker_ttl_valid(v in 1u64..=86400u64) {
            let _guard = ENV_MUTEX.lock().unwrap();
            std::env::set_var("ANOMALY_TRACKER_TTL_SECS", v.to_string());
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_TRACKER_TTL_SECS");
            prop_assert_eq!(t.tracker_ttl, Duration::from_secs(v));
        }

        /// Valid ANOMALY_DEDUP_WINDOW_SECS → from_env() returns Duration::from_secs(v).
        #[test]
        fn prop9_dedup_window_valid(v in 1u64..=86400u64) {
            let _guard = ENV_MUTEX.lock().unwrap();
            std::env::set_var("ANOMALY_DEDUP_WINDOW_SECS", v.to_string());
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_DEDUP_WINDOW_SECS");
            prop_assert_eq!(t.dedup_window, Duration::from_secs(v));
        }
    }

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

        /// Valid ANOMALY_RATE_BURST_MIN_BYTES → from_env() returns the parsed value.
        #[test]
        fn prop9_rate_burst_min_bytes_valid(v in 1u64..=100_000_000_000u64) {
            let _guard = ENV_MUTEX.lock().unwrap();
            std::env::set_var("ANOMALY_RATE_BURST_MIN_BYTES", v.to_string());
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_RATE_BURST_MIN_BYTES");
            prop_assert_eq!(t.rate_burst_min_bytes, v);
        }

        /// Valid ANOMALY_SEASONAL_MIN_BYTES → from_env() returns the parsed value.
        #[test]
        fn prop9_seasonal_min_bytes_valid(v in 1u64..=100_000_000_000u64) {
            let _guard = ENV_MUTEX.lock().unwrap();
            std::env::set_var("ANOMALY_SEASONAL_MIN_BYTES", v.to_string());
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_SEASONAL_MIN_BYTES");
            prop_assert_eq!(t.seasonal_min_bytes, v);
        }

        /// Valid ANOMALY_PRUNE_INTERVAL_FLOWS → from_env() returns the parsed value.
        #[test]
        fn prop9_prune_interval_flows_valid(v in 1u64..=1_000_000u64) {
            let _guard = ENV_MUTEX.lock().unwrap();
            std::env::set_var("ANOMALY_PRUNE_INTERVAL_FLOWS", v.to_string());
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_PRUNE_INTERVAL_FLOWS");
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
            std::env::set_var("ANOMALY_SEVERITY_SCALE_BASE", &s);
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_SEVERITY_SCALE_BASE");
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
            std::env::set_var("ANOMALY_SEVERITY_SCALE_STEP", &s);
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_SEVERITY_SCALE_STEP");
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
            std::env::set_var("ANOMALY_SCAN_FLOW_THRESHOLD", &bad);
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_SCAN_FLOW_THRESHOLD");
            prop_assert_eq!(t.scan_flow_threshold, 10_000,
                "Expected default 10_000 for invalid input {:?}", bad);
        }

        /// Any non-numeric string for ANOMALY_SCAN_WINDOW_SECS → default 300s.
        #[test]
        fn prop9_invalid_scan_window_returns_default(
            bad in "[a-zA-Z!@#][a-zA-Z0-9 _\\-]{0,30}"
        ) {
            let _guard = ENV_MUTEX.lock().unwrap();
            std::env::set_var("ANOMALY_SCAN_WINDOW_SECS", &bad);
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_SCAN_WINDOW_SECS");
            prop_assert_eq!(t.scan_window, Duration::from_secs(300),
                "Expected default 300s for invalid input {:?}", bad);
        }

        /// Any non-numeric string for ANOMALY_SCAN_COOLDOWN_SECS → default 600s.
        #[test]
        fn prop9_invalid_scan_cooldown_returns_default(
            bad in "[a-zA-Z!@#][a-zA-Z0-9 _\\-]{0,30}"
        ) {
            let _guard = ENV_MUTEX.lock().unwrap();
            std::env::set_var("ANOMALY_SCAN_COOLDOWN_SECS", &bad);
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_SCAN_COOLDOWN_SECS");
            prop_assert_eq!(t.scan_cooldown, Duration::from_secs(600),
                "Expected default 600s for invalid input {:?}", bad);
        }

        /// Any non-numeric string for ANOMALY_RATE_BURST_MIN_BYTES → default 10_000_000.
        #[test]
        fn prop9_invalid_rate_burst_min_bytes_returns_default(
            bad in "[a-zA-Z!@#][a-zA-Z0-9 _\\-]{0,30}"
        ) {
            let _guard = ENV_MUTEX.lock().unwrap();
            std::env::set_var("ANOMALY_RATE_BURST_MIN_BYTES", &bad);
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_RATE_BURST_MIN_BYTES");
            prop_assert_eq!(t.rate_burst_min_bytes, 10_000_000,
                "Expected default 10_000_000 for invalid input {:?}", bad);
        }

        /// Any non-numeric string for ANOMALY_SEASONAL_MIN_BYTES → default 5_000_000.
        #[test]
        fn prop9_invalid_seasonal_min_bytes_returns_default(
            bad in "[a-zA-Z!@#][a-zA-Z0-9 _\\-]{0,30}"
        ) {
            let _guard = ENV_MUTEX.lock().unwrap();
            std::env::set_var("ANOMALY_SEASONAL_MIN_BYTES", &bad);
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_SEASONAL_MIN_BYTES");
            prop_assert_eq!(t.seasonal_min_bytes, 5_000_000,
                "Expected default 5_000_000 for invalid input {:?}", bad);
        }

        /// Any non-numeric string for ANOMALY_TRACKER_TTL_SECS → default 3600s.
        #[test]
        fn prop9_invalid_tracker_ttl_returns_default(
            bad in "[a-zA-Z!@#][a-zA-Z0-9 _\\-]{0,30}"
        ) {
            let _guard = ENV_MUTEX.lock().unwrap();
            std::env::set_var("ANOMALY_TRACKER_TTL_SECS", &bad);
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_TRACKER_TTL_SECS");
            prop_assert_eq!(t.tracker_ttl, Duration::from_secs(3600),
                "Expected default 3600s for invalid input {:?}", bad);
        }

        /// Any non-numeric string for ANOMALY_TRACKER_MAX_ENTRIES → default 50_000.
        #[test]
        fn prop9_invalid_tracker_max_entries_returns_default(
            bad in "[a-zA-Z!@#][a-zA-Z0-9 _\\-]{0,30}"
        ) {
            let _guard = ENV_MUTEX.lock().unwrap();
            std::env::set_var("ANOMALY_TRACKER_MAX_ENTRIES", &bad);
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_TRACKER_MAX_ENTRIES");
            prop_assert_eq!(t.tracker_max_entries, 50_000,
                "Expected default 50_000 for invalid input {:?}", bad);
        }

        /// Any non-numeric string for ANOMALY_PRUNE_INTERVAL_FLOWS → default 10_000.
        #[test]
        fn prop9_invalid_prune_interval_flows_returns_default(
            bad in "[a-zA-Z!@#][a-zA-Z0-9 _\\-]{0,30}"
        ) {
            let _guard = ENV_MUTEX.lock().unwrap();
            std::env::set_var("ANOMALY_PRUNE_INTERVAL_FLOWS", &bad);
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_PRUNE_INTERVAL_FLOWS");
            prop_assert_eq!(t.prune_interval_flows, 10_000,
                "Expected default 10_000 for invalid input {:?}", bad);
        }

        /// Any non-numeric string for ANOMALY_SEVERITY_SCALE_BASE → default 1.0.
        #[test]
        fn prop9_invalid_severity_scale_base_returns_default(
            bad in "[a-zA-Z!@#][a-zA-Z0-9 _\\-]{0,30}"
        ) {
            let _guard = ENV_MUTEX.lock().unwrap();
            std::env::set_var("ANOMALY_SEVERITY_SCALE_BASE", &bad);
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_SEVERITY_SCALE_BASE");
            prop_assert_eq!(t.severity_scale_base, 1.0,
                "Expected default 1.0 for invalid input {:?}", bad);
        }

        /// Any non-numeric string for ANOMALY_SEVERITY_SCALE_STEP → default 2.0.
        #[test]
        fn prop9_invalid_severity_scale_step_returns_default(
            bad in "[a-zA-Z!@#][a-zA-Z0-9 _\\-]{0,30}"
        ) {
            let _guard = ENV_MUTEX.lock().unwrap();
            std::env::set_var("ANOMALY_SEVERITY_SCALE_STEP", &bad);
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_SEVERITY_SCALE_STEP");
            prop_assert_eq!(t.severity_scale_step, 2.0,
                "Expected default 2.0 for invalid input {:?}", bad);
        }

        /// Any non-numeric string for ANOMALY_DEDUP_WINDOW_SECS → default 300s.
        #[test]
        fn prop9_invalid_dedup_window_returns_default(
            bad in "[a-zA-Z!@#][a-zA-Z0-9 _\\-]{0,30}"
        ) {
            let _guard = ENV_MUTEX.lock().unwrap();
            std::env::set_var("ANOMALY_DEDUP_WINDOW_SECS", &bad);
            let t = AnomalyThresholds::from_env();
            std::env::remove_var("ANOMALY_DEDUP_WINDOW_SECS");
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
            std::env::set_var(k, "");
        }

        let t = AnomalyThresholds::from_env();

        for k in keys {
            std::env::remove_var(k);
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
