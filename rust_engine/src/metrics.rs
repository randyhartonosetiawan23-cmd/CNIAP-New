//! Runtime metrics collection for the Rust Engine.
//!
//! Provides atomic counters for monitoring flow processing performance:
//! - Packet/byte counts from NetFlow, sFlow, IPFIX collectors
//! - Cache hit/miss ratios for performance tuning
//! - Flow processing throughput metrics
//! - Per-type anomaly detection counters (Req 15.1)
//! - Per-reason anomaly suppression counters (Req 15.2)
//! - Tracker-size gauges (Req 15.3)
//!
//! All counters use atomic operations (lock-free) for high-performance
//! multi-threaded access. Metrics are exposed via /health endpoint.
//!
//! [OWASP A09:2021] Security Logging - metrics enable anomaly detection.

#[cfg(test)]
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, AtomicI64, AtomicU64, Ordering};

// ── Anomaly-type index constants ─────────────────────────────────────────────
// These must match the AnomalyType enum variant order in anomaly.rs.
// AnomalyType: VolumeAnomaly=0, PortAnomaly=1, ProtocolAnomaly=2,
//              RateBurstAnomaly=3, SeasonalAnomaly=4, ScanPattern=5
pub const ANOMALY_TYPE_VOLUME: usize = 0;
pub const ANOMALY_TYPE_PORT: usize = 1;
pub const ANOMALY_TYPE_PROTOCOL: usize = 2;
pub const ANOMALY_TYPE_RATE_BURST: usize = 3;
pub const ANOMALY_TYPE_SEASONAL: usize = 4;
pub const ANOMALY_TYPE_SCAN: usize = 5;

/// Number of AnomalyType variants (for array sizing)
pub const ANOMALY_TYPE_COUNT: usize = 6;

// ── Suppression reason enum ───────────────────────────────────────────────────
/// Reason for suppressing an anomaly (used as argument to inc_anomaly_suppressed)
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum SuppressReason {
    /// Per-source cooldown window active after a recent ScanPattern fire
    Cooldown,
    /// Flow destined to a safe port — excluded from scan count
    SafePort,
    /// Flow bytes below the noise floor (rate-burst or seasonal minimum)
    NoiseFloor,
    /// Fingerprint seen within the dedup window
    Dedup,
    /// Source IP is on the operator-curated allow-list (Req 14.4)
    AllowList,
}

// ── Tracker identifier enum ───────────────────────────────────────────────────
/// Which tracker map a size gauge refers to
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum TrackerKind {
    Scan,
    Ewma,
    HoltWinters,
}

/// Total packets received across all collectors
pub static PACKETS_RECEIVED: AtomicU64 = AtomicU64::new(0);
/// Total bytes received across all collectors
pub static BYTES_RECEIVED: AtomicU64 = AtomicU64::new(0);
/// Total flows processed by the aggregator
pub static FLOWS_PROCESSED: AtomicU64 = AtomicU64::new(0);

// Per-collector packet counters
/// Packets received from sFlow collectors
pub static SFLOW_PACKETS: AtomicU64 = AtomicU64::new(0);
/// Packets received from IPFIX/NetFlow v9+ collectors
pub static IPFIX_PACKETS: AtomicU64 = AtomicU64::new(0);

/// Cache lookup hits (template/exporter cache)
pub static CACHE_HITS: AtomicU64 = AtomicU64::new(0);
/// Cache lookup misses
pub static CACHE_MISSES: AtomicU64 = AtomicU64::new(0);
/// NetFlow/IPFIX aggregate batches dropped under backpressure.
pub static FLOW_CHANNEL_DROPS: AtomicU64 = AtomicU64::new(0);
// [2026-06-06] Codex
// CHANGE  : Add ANOMALY_QUEUE_DROPS counter for bounded anomaly publisher overflow.
// REASON  : Replace per-anomaly tokio::spawn fan-out with a bounded internal worker
//           whose overflow must be observable, not silent.
// IMPACT  : /metrics output gains cniap_anomaly_queue_drops_total; no schema or REST change.
// REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
/// Anomaly batches dropped when the bounded anomaly publisher queue is full.
pub static ANOMALY_QUEUE_DROPS: AtomicU64 = AtomicU64::new(0);
/// Flow packets received from exporters that are not registered NAS devices.
pub static UNKNOWN_FLOW_EXPORTERS: AtomicU64 = AtomicU64::new(0);

// ── New observability metrics (Req 15) ────────────────────────────────────────

// Per-type detection counters (Req 15.1).
// Indexed by ANOMALY_TYPE_* constants above:
//   [0]=VolumeAnomaly [1]=PortAnomaly [2]=ProtocolAnomaly
//   [3]=RateBurstAnomaly [4]=SeasonalAnomaly [5]=ScanPattern
pub static ANOMALY_DETECTIONS: [AtomicU64; ANOMALY_TYPE_COUNT] = [
    AtomicU64::new(0),
    AtomicU64::new(0),
    AtomicU64::new(0),
    AtomicU64::new(0),
    AtomicU64::new(0),
    AtomicU64::new(0),
];

// Per-reason suppression counters (Req 15.2)
/// Anomalies suppressed because the per-source cooldown window is active
pub static ANOMALY_SUPPRESSIONS_COOLDOWN: AtomicU64 = AtomicU64::new(0);
/// Anomalies suppressed because the flow targeted a safe port
pub static ANOMALY_SUPPRESSIONS_SAFEPORT: AtomicU64 = AtomicU64::new(0);
/// Anomalies suppressed because the flow bytes were below the noise floor
pub static ANOMALY_SUPPRESSIONS_NOISEFLOOR: AtomicU64 = AtomicU64::new(0);
/// Anomalies suppressed because the fingerprint was seen within the dedup window
pub static ANOMALY_SUPPRESSIONS_DEDUP: AtomicU64 = AtomicU64::new(0);
/// Anomalies suppressed because the source IP is on the operator allow-list (Req 14.4)
pub static ANOMALY_SUPPRESSIONS_ALLOWLIST: AtomicU64 = AtomicU64::new(0);

// Tracker-size gauges (Req 15.3) — updated on each prune sweep, not per flow
/// Current entry count in scan_tracker
pub static SCAN_TRACKER_SIZE: AtomicU64 = AtomicU64::new(0);
/// Current entry count in ewma_tracker
pub static EWMA_TRACKER_SIZE: AtomicU64 = AtomicU64::new(0);
/// Current entry count in holt_winters_tracker
pub static HOLT_WINTERS_TRACKER_SIZE: AtomicU64 = AtomicU64::new(0);
/// IPFIX data sets received before their templates were cached.
pub static IPFIX_TEMPLATE_MISSES: AtomicU64 = AtomicU64::new(0);
/// IPFIX packets rejected before parsing.
pub static IPFIX_INVALID_PACKETS: AtomicU64 = AtomicU64::new(0);
/// DNS syslog records that did not match supported query formats.
pub static DNS_PARSE_ERRORS: AtomicU64 = AtomicU64::new(0);
/// DNS records dropped before the writer queue could accept them.
pub static DNS_QUEUE_DROPS: AtomicU64 = AtomicU64::new(0);
/// DNS batch writes that failed.
pub static DNS_WRITE_ERRORS: AtomicU64 = AtomicU64::new(0);
/// SNMP target polls that failed before publishing telemetry.
pub static SNMP_POLL_ERRORS: AtomicU64 = AtomicU64::new(0);

/// Unix timestamp (seconds) of the last successful flow DB write
pub static LAST_FLOW_WRITE_TIME: AtomicI64 = AtomicI64::new(0);

/// Collector running state (for control commands)
pub static COLLECTOR_RUNNING: AtomicBool = AtomicBool::new(true);

/// Increment total packet counter by 1
pub fn inc_packets() {
    PACKETS_RECEIVED.fetch_add(1, Ordering::Relaxed);
}

/// Increment total bytes counter by n bytes
pub fn inc_bytes(n: u32) {
    BYTES_RECEIVED.fetch_add(n as u64, Ordering::Relaxed);
}

/// Increment flow counter by specified amount
pub fn inc_flows(n: usize) {
    FLOWS_PROCESSED.fetch_add(n as u64, Ordering::Relaxed);
}

/// Increment sFlow packet counter
pub fn inc_sflow_packets() {
    SFLOW_PACKETS.fetch_add(1, Ordering::Relaxed);
}

/// Increment IPFIX/NetFlow packet counter
pub fn inc_ipfix_packets() {
    IPFIX_PACKETS.fetch_add(1, Ordering::Relaxed);
}

/// Increment cache hit counter
pub fn inc_cache_hit() {
    CACHE_HITS.fetch_add(1, Ordering::Relaxed);
}

/// Increment cache miss counter
pub fn inc_cache_miss() {
    CACHE_MISSES.fetch_add(1, Ordering::Relaxed);
}

pub fn inc_flow_channel_drops() {
    FLOW_CHANNEL_DROPS.fetch_add(1, Ordering::Relaxed);
}

pub fn inc_anomaly_queue_drops() {
    ANOMALY_QUEUE_DROPS.fetch_add(1, Ordering::Relaxed);
}

pub fn inc_unknown_flow_exporters() {
    UNKNOWN_FLOW_EXPORTERS.fetch_add(1, Ordering::Relaxed);
}

// ── New observability helpers (Req 15) ────────────────────────────────────────

/// Increment the per-type detection counter when an anomaly is emitted (Req 15.1).
///
/// `type_idx` should be one of the `ANOMALY_TYPE_*` constants.  Out-of-range
/// indices are silently ignored to avoid a panic on the hot path.
pub fn inc_anomaly_detected(type_idx: usize) {
    if let Some(counter) = ANOMALY_DETECTIONS.get(type_idx) {
        counter.fetch_add(1, Ordering::Relaxed);
    }
}

/// Increment the per-reason suppression counter (Req 15.2).
///
/// Call this at each suppression point instead of at emission time.
pub fn inc_anomaly_suppressed(reason: SuppressReason) {
    let counter = match reason {
        SuppressReason::Cooldown => &ANOMALY_SUPPRESSIONS_COOLDOWN,
        SuppressReason::SafePort => &ANOMALY_SUPPRESSIONS_SAFEPORT,
        SuppressReason::NoiseFloor => &ANOMALY_SUPPRESSIONS_NOISEFLOOR,
        SuppressReason::Dedup => &ANOMALY_SUPPRESSIONS_DEDUP,
        SuppressReason::AllowList => &ANOMALY_SUPPRESSIONS_ALLOWLIST,
    };
    counter.fetch_add(1, Ordering::Relaxed);
}

/// Update the tracker-size gauge for the given tracker (Req 15.3).
///
/// Call this after each prune sweep, never per flow.
pub fn set_tracker_size(tracker: TrackerKind, size: u64) {
    let gauge = match tracker {
        TrackerKind::Scan => &SCAN_TRACKER_SIZE,
        TrackerKind::Ewma => &EWMA_TRACKER_SIZE,
        TrackerKind::HoltWinters => &HOLT_WINTERS_TRACKER_SIZE,
    };
    gauge.store(size, Ordering::Relaxed);
}

pub fn inc_ipfix_template_misses() {
    IPFIX_TEMPLATE_MISSES.fetch_add(1, Ordering::Relaxed);
}

pub fn inc_ipfix_invalid_packets() {
    IPFIX_INVALID_PACKETS.fetch_add(1, Ordering::Relaxed);
}

pub fn inc_dns_parse_errors() {
    DNS_PARSE_ERRORS.fetch_add(1, Ordering::Relaxed);
}

pub fn inc_dns_queue_drops() {
    DNS_QUEUE_DROPS.fetch_add(1, Ordering::Relaxed);
}

pub fn inc_dns_write_errors() {
    DNS_WRITE_ERRORS.fetch_add(1, Ordering::Relaxed);
}

pub fn inc_snmp_poll_errors() {
    SNMP_POLL_ERRORS.fetch_add(1, Ordering::Relaxed);
}

/// Update the last flow write timestamp to now
pub fn update_last_flow_write_time() {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as i64;
    LAST_FLOW_WRITE_TIME.store(now, Ordering::Relaxed);
}

/// Get seconds since last flow write, or None if never written
pub fn seconds_since_last_flow_write() -> Option<u64> {
    let last = LAST_FLOW_WRITE_TIME.load(Ordering::Relaxed);
    if last == 0 {
        return None;
    }
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as i64;
    let diff = now - last;
    if diff < 0 { Some(0) } else { Some(diff as u64) }
}

/// Process-global environment-variable test serializer.
///
/// Acquired by any test that **reads** `DISABLE_ANOMALIES` from the environment
/// (i.e., constructs a `FlowAnomalyDetector`) AND by any test that **writes**
/// `DISABLE_ANOMALIES` (i.e., the prop23 kill-switch test).
/// Without this shared lock, prop23's `set_var("DISABLE_ANOMALIES", "true")`
/// can race with a concurrent detector construction in prop6, prop7, prop22, etc.,
/// causing those detectors to cache `enabled=false` and skip all detection/pruning.
#[cfg(test)]
#[allow(dead_code)]
pub static ENV_TEST_MUTEX: Mutex<()> = Mutex::new(());

/// Process-global test serializer.
///
/// Acquired by any test that **measures a counter delta** (e.g. prop17, prop18a,
/// prop_check_flow_does_not_increment_queue_drops) AND by any test that
/// **incidentally increments those same counters** (e.g. prop12, prop3, test_inc_anomaly_queue_drops).
/// Holding this lock guarantees that no other test is touching the global
/// atomic counters during a delta measurement, preventing spurious failures
/// when cargo runs tests in parallel (the default).
#[cfg(test)]
pub static GLOBAL_TEST_SERIALIZER: Mutex<()> = Mutex::new(());

/// Set collector running state
pub fn set_collector_running(running: bool) {
    COLLECTOR_RUNNING.store(running, Ordering::SeqCst);
}

/// Get collector running state
pub fn is_collector_running() -> bool {
    COLLECTOR_RUNNING.load(Ordering::SeqCst)
}

/// Get current metrics snapshot for Prometheus export
pub fn get_metrics_snapshot() -> MetricsSnapshot {
    MetricsSnapshot {
        packets_received: PACKETS_RECEIVED.load(Ordering::Relaxed),
        bytes_received: BYTES_RECEIVED.load(Ordering::Relaxed),
        flows_processed: FLOWS_PROCESSED.load(Ordering::Relaxed),
        sflow_packets: SFLOW_PACKETS.load(Ordering::Relaxed),
        ipfix_packets: IPFIX_PACKETS.load(Ordering::Relaxed),
        cache_hits: CACHE_HITS.load(Ordering::Relaxed),
        cache_misses: CACHE_MISSES.load(Ordering::Relaxed),
        flow_channel_drops: FLOW_CHANNEL_DROPS.load(Ordering::Relaxed),
        anomaly_queue_drops: ANOMALY_QUEUE_DROPS.load(Ordering::Relaxed),
        unknown_flow_exporters: UNKNOWN_FLOW_EXPORTERS.load(Ordering::Relaxed),
        ipfix_template_misses: IPFIX_TEMPLATE_MISSES.load(Ordering::Relaxed),
        ipfix_invalid_packets: IPFIX_INVALID_PACKETS.load(Ordering::Relaxed),
        dns_parse_errors: DNS_PARSE_ERRORS.load(Ordering::Relaxed),
        dns_queue_drops: DNS_QUEUE_DROPS.load(Ordering::Relaxed),
        dns_write_errors: DNS_WRITE_ERRORS.load(Ordering::Relaxed),
        snmp_poll_errors: SNMP_POLL_ERRORS.load(Ordering::Relaxed),
        last_flow_write_time: LAST_FLOW_WRITE_TIME.load(Ordering::Relaxed),
        // New: anomaly observability (Req 15)
        anomaly_detections: [
            ANOMALY_DETECTIONS[0].load(Ordering::Relaxed),
            ANOMALY_DETECTIONS[1].load(Ordering::Relaxed),
            ANOMALY_DETECTIONS[2].load(Ordering::Relaxed),
            ANOMALY_DETECTIONS[3].load(Ordering::Relaxed),
            ANOMALY_DETECTIONS[4].load(Ordering::Relaxed),
            ANOMALY_DETECTIONS[5].load(Ordering::Relaxed),
        ],
        anomaly_suppressions_cooldown: ANOMALY_SUPPRESSIONS_COOLDOWN.load(Ordering::Relaxed),
        anomaly_suppressions_safeport: ANOMALY_SUPPRESSIONS_SAFEPORT.load(Ordering::Relaxed),
        anomaly_suppressions_noisefloor: ANOMALY_SUPPRESSIONS_NOISEFLOOR.load(Ordering::Relaxed),
        anomaly_suppressions_dedup: ANOMALY_SUPPRESSIONS_DEDUP.load(Ordering::Relaxed),
        anomaly_suppressions_allowlist: ANOMALY_SUPPRESSIONS_ALLOWLIST.load(Ordering::Relaxed),
        scan_tracker_size: SCAN_TRACKER_SIZE.load(Ordering::Relaxed),
        ewma_tracker_size: EWMA_TRACKER_SIZE.load(Ordering::Relaxed),
        holt_winters_tracker_size: HOLT_WINTERS_TRACKER_SIZE.load(Ordering::Relaxed),
    }
}

/// Snapshot of all metrics for export
#[derive(Debug, Clone)]
pub struct MetricsSnapshot {
    pub packets_received: u64,
    pub bytes_received: u64,
    pub flows_processed: u64,
    pub sflow_packets: u64,
    pub ipfix_packets: u64,
    pub cache_hits: u64,
    pub cache_misses: u64,
    pub flow_channel_drops: u64,
    pub anomaly_queue_drops: u64,
    pub unknown_flow_exporters: u64,
    pub ipfix_template_misses: u64,
    pub ipfix_invalid_packets: u64,
    pub dns_parse_errors: u64,
    pub dns_queue_drops: u64,
    pub dns_write_errors: u64,
    pub snmp_poll_errors: u64,
    /// Unix timestamp of last successful flow write (0 = never)
    pub last_flow_write_time: i64,
    // New: anomaly observability (Req 15)
    /// Per-type detection counts; indexed by ANOMALY_TYPE_* constants
    pub anomaly_detections: [u64; ANOMALY_TYPE_COUNT],
    pub anomaly_suppressions_cooldown: u64,
    pub anomaly_suppressions_safeport: u64,
    pub anomaly_suppressions_noisefloor: u64,
    pub anomaly_suppressions_dedup: u64,
    pub anomaly_suppressions_allowlist: u64,
    pub scan_tracker_size: u64,
    pub ewma_tracker_size: u64,
    pub holt_winters_tracker_size: u64,
}

impl MetricsSnapshot {
    /// Format as Prometheus exposition format
    pub fn to_prometheus(&self) -> String {
        // AnomalyType label names (same order as ANOMALY_TYPE_* constants)
        const TYPE_LABELS: [&str; ANOMALY_TYPE_COUNT] = [
            "volume_anomaly",
            "port_anomaly",
            "protocol_anomaly",
            "rate_burst_anomaly",
            "seasonal_anomaly",
            "scan_pattern",
        ];

        let mut out = format!(
            "# HELP cniap_packets_received_total Total packets received\n\
             # TYPE cniap_packets_received_total counter\n\
             cniap_packets_received_total {}\n\
             # HELP cniap_bytes_received_total Total bytes received\n\
             # TYPE cniap_bytes_received_total counter\n\
             cniap_bytes_received_total {}\n\
             # HELP cniap_flows_processed_total Total flows processed\n\
             # TYPE cniap_flows_processed_total counter\n\
             cniap_flows_processed_total {}\n\
             # HELP cniap_sflow_packets_total sFlow packets received\n\
             # TYPE cniap_sflow_packets_total counter\n\
             cniap_sflow_packets_total {}\n\
             # HELP cniap_ipfix_packets_total IPFIX packets received\n\
             # TYPE cniap_ipfix_packets_total counter\n\
             cniap_ipfix_packets_total {}\n\
             # HELP cniap_cache_hits_total Cache hits\n\
             # TYPE cniap_cache_hits_total counter\n\
             cniap_cache_hits_total {}\n\
             # HELP cniap_cache_misses_total Cache misses\n\
             # TYPE cniap_cache_misses_total counter\n\
             cniap_cache_misses_total {}\n\
             # HELP cniap_flow_channel_drops_total Flow aggregate batches dropped by backpressure\n\
             # TYPE cniap_flow_channel_drops_total counter\n\
             cniap_flow_channel_drops_total {}\n\
             # HELP cniap_anomaly_queue_drops_total Anomaly batches dropped by bounded publisher queue\n\
             # TYPE cniap_anomaly_queue_drops_total counter\n\
             cniap_anomaly_queue_drops_total {}\n\
             # HELP cniap_unknown_flow_exporters_total Flow packets from unregistered exporters\n\
             # TYPE cniap_unknown_flow_exporters_total counter\n\
             cniap_unknown_flow_exporters_total {}\n\
             # HELP cniap_ipfix_template_misses_total IPFIX data sets without cached templates\n\
             # TYPE cniap_ipfix_template_misses_total counter\n\
             cniap_ipfix_template_misses_total {}\n\
             # HELP cniap_ipfix_invalid_packets_total IPFIX packets rejected before parsing\n\
             # TYPE cniap_ipfix_invalid_packets_total counter\n\
             cniap_ipfix_invalid_packets_total {}\n\
             # HELP cniap_dns_parse_errors_total DNS syslog records that did not parse\n\
             # TYPE cniap_dns_parse_errors_total counter\n\
             cniap_dns_parse_errors_total {}\n\
             # HELP cniap_dns_queue_drops_total DNS records dropped before persistence\n\
             # TYPE cniap_dns_queue_drops_total counter\n\
             cniap_dns_queue_drops_total {}\n\
             # HELP cniap_dns_write_errors_total DNS batch write failures\n\
             # TYPE cniap_dns_write_errors_total counter\n\
             cniap_dns_write_errors_total {}\n\
             # HELP cniap_snmp_poll_errors_total SNMP poll failures\n\
             # TYPE cniap_snmp_poll_errors_total counter\n\
             cniap_snmp_poll_errors_total {}\n\
             # HELP cniap_last_flow_write_time_seconds Unix timestamp of last flow write\n\
             # TYPE cniap_last_flow_write_time_seconds gauge\n\
             cniap_last_flow_write_time_seconds {}\n",
            self.packets_received,
            self.bytes_received,
            self.flows_processed,
            self.sflow_packets,
            self.ipfix_packets,
            self.cache_hits,
            self.cache_misses,
            self.flow_channel_drops,
            self.anomaly_queue_drops,
            self.unknown_flow_exporters,
            self.ipfix_template_misses,
            self.ipfix_invalid_packets,
            self.dns_parse_errors,
            self.dns_queue_drops,
            self.dns_write_errors,
            self.snmp_poll_errors,
            self.last_flow_write_time,
        );

        // ── New observability series (Req 15) ─────────────────────────────────

        // Per-type detection counters (Req 15.1)
        out.push_str(
            "# HELP cniap_anomaly_detections_total Anomaly detections per type\n\
             # TYPE cniap_anomaly_detections_total counter\n",
        );
        for (i, label) in TYPE_LABELS.iter().enumerate() {
            out.push_str(&format!(
                "cniap_anomaly_detections_total{{type=\"{}\"}} {}\n",
                label, self.anomaly_detections[i]
            ));
        }

        // Per-reason suppression counters (Req 15.2)
        out.push_str(
            "# HELP cniap_anomaly_suppressions_total Anomaly suppressions per reason\n\
             # TYPE cniap_anomaly_suppressions_total counter\n",
        );
        out.push_str(&format!(
            "cniap_anomaly_suppressions_total{{reason=\"cooldown\"}} {}\n\
             cniap_anomaly_suppressions_total{{reason=\"safe_port\"}} {}\n\
             cniap_anomaly_suppressions_total{{reason=\"noise_floor\"}} {}\n\
             cniap_anomaly_suppressions_total{{reason=\"dedup\"}} {}\n\
             cniap_anomaly_suppressions_total{{reason=\"allow_list\"}} {}\n",
            self.anomaly_suppressions_cooldown,
            self.anomaly_suppressions_safeport,
            self.anomaly_suppressions_noisefloor,
            self.anomaly_suppressions_dedup,
            self.anomaly_suppressions_allowlist,
        ));

        // Tracker-size gauges (Req 15.3)
        out.push_str(
            "# HELP cniap_anomaly_tracker_size Current entry count per tracker\n\
             # TYPE cniap_anomaly_tracker_size gauge\n",
        );
        out.push_str(&format!(
            "cniap_anomaly_tracker_size{{tracker=\"scan\"}} {}\n\
             cniap_anomaly_tracker_size{{tracker=\"ewma\"}} {}\n\
             cniap_anomaly_tracker_size{{tracker=\"holt_winters\"}} {}\n",
            self.scan_tracker_size, self.ewma_tracker_size, self.holt_winters_tracker_size,
        ));

        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_inc_packets() {
        let before = PACKETS_RECEIVED.load(Ordering::Relaxed);
        inc_packets();
        let after = PACKETS_RECEIVED.load(Ordering::Relaxed);
        assert_eq!(after, before + 1);
    }

    #[test]
    fn test_inc_bytes() {
        let before = BYTES_RECEIVED.load(Ordering::Relaxed);
        inc_bytes(1500);
        let after = BYTES_RECEIVED.load(Ordering::Relaxed);
        assert_eq!(after, before + 1500);
    }

    #[test]
    fn test_inc_flows() {
        let before = FLOWS_PROCESSED.load(Ordering::Relaxed);
        inc_flows(10);
        let after = FLOWS_PROCESSED.load(Ordering::Relaxed);
        assert_eq!(after, before + 10);
    }

    #[test]
    fn test_inc_sflow_packets() {
        let before = SFLOW_PACKETS.load(Ordering::Relaxed);
        inc_sflow_packets();
        let after = SFLOW_PACKETS.load(Ordering::Relaxed);
        assert_eq!(after, before + 1);
    }

    #[test]
    fn test_inc_ipfix_packets() {
        let before = IPFIX_PACKETS.load(Ordering::Relaxed);
        inc_ipfix_packets();
        let after = IPFIX_PACKETS.load(Ordering::Relaxed);
        assert_eq!(after, before + 1);
    }

    #[test]
    fn test_cache_hit_miss() {
        let hits_before = CACHE_HITS.load(Ordering::Relaxed);
        let misses_before = CACHE_MISSES.load(Ordering::Relaxed);

        inc_cache_hit();
        inc_cache_miss();

        assert_eq!(CACHE_HITS.load(Ordering::Relaxed), hits_before + 1);
        assert_eq!(CACHE_MISSES.load(Ordering::Relaxed), misses_before + 1);
    }

    #[test]
    fn test_collector_running_state() {
        set_collector_running(true);
        assert!(is_collector_running());

        set_collector_running(false);
        assert!(!is_collector_running());

        set_collector_running(true);
        assert!(is_collector_running());
    }

    #[test]
    fn test_metrics_snapshot() {
        let snapshot = get_metrics_snapshot();

        // Verify snapshot captures current state (u64 is always >= 0, so we just verify no panic)
        // The snapshot should be valid regardless of values
        let _ = snapshot.packets_received;
        let _ = snapshot.bytes_received;
    }

    #[test]
    fn test_inc_anomaly_queue_drops() {
        let _guard = GLOBAL_TEST_SERIALIZER
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        let before = ANOMALY_QUEUE_DROPS.load(Ordering::Relaxed);
        inc_anomaly_queue_drops();
        let after = ANOMALY_QUEUE_DROPS.load(Ordering::Relaxed);
        assert_eq!(after, before + 1);
    }

    #[test]
    fn test_prometheus_format() {
        let snapshot = MetricsSnapshot {
            packets_received: 100,
            bytes_received: 150000,
            flows_processed: 50,
            sflow_packets: 30,
            ipfix_packets: 20,
            cache_hits: 80,
            cache_misses: 20,
            flow_channel_drops: 0,
            anomaly_queue_drops: 0,
            unknown_flow_exporters: 0,
            ipfix_template_misses: 0,
            ipfix_invalid_packets: 0,
            dns_parse_errors: 0,
            dns_queue_drops: 0,
            dns_write_errors: 0,
            snmp_poll_errors: 0,
            last_flow_write_time: 0,
            anomaly_detections: [0; ANOMALY_TYPE_COUNT],
            anomaly_suppressions_cooldown: 0,
            anomaly_suppressions_safeport: 0,
            anomaly_suppressions_noisefloor: 0,
            anomaly_suppressions_dedup: 0,
            anomaly_suppressions_allowlist: 0,
            scan_tracker_size: 0,
            ewma_tracker_size: 0,
            holt_winters_tracker_size: 0,
        };

        let output = snapshot.to_prometheus();

        assert!(output.contains("cniap_packets_received_total 100"));
        assert!(output.contains("cniap_bytes_received_total 150000"));
        assert!(output.contains("cniap_flows_processed_total 50"));
        assert!(output.contains("# TYPE cniap_packets_received_total counter"));
    }

    /// Smoke test: `to_prometheus()` output contains all required Prometheus series
    /// (Req 15.4 — queue drops preserved; Req 15.1–15.3 — new detection/suppression/tracker
    /// series present).
    #[test]
    fn test_prometheus_new_series_presence() {
        let snapshot = MetricsSnapshot {
            packets_received: 0,
            bytes_received: 0,
            flows_processed: 0,
            sflow_packets: 0,
            ipfix_packets: 0,
            cache_hits: 0,
            cache_misses: 0,
            flow_channel_drops: 0,
            anomaly_queue_drops: 42,
            unknown_flow_exporters: 0,
            ipfix_template_misses: 0,
            ipfix_invalid_packets: 0,
            dns_parse_errors: 0,
            dns_queue_drops: 0,
            dns_write_errors: 0,
            snmp_poll_errors: 0,
            last_flow_write_time: 1234567890,
            // Non-zero so assertions on value can also be checked if needed
            anomaly_detections: [1, 2, 3, 4, 5, 6],
            anomaly_suppressions_cooldown: 10,
            anomaly_suppressions_safeport: 11,
            anomaly_suppressions_noisefloor: 12,
            anomaly_suppressions_dedup: 13,
            anomaly_suppressions_allowlist: 14,
            scan_tracker_size: 100,
            ewma_tracker_size: 200,
            holt_winters_tracker_size: 300,
        };

        let output = snapshot.to_prometheus();

        // Req 15.4 — existing queue-drops counter must be preserved
        assert!(
            output.contains("cniap_anomaly_queue_drops_total 42"),
            "missing cniap_anomaly_queue_drops_total"
        );

        // Req 15.1 — per-type detection counters
        assert!(
            output.contains(r#"cniap_anomaly_detections_total{type="volume_anomaly"}"#),
            "missing volume_anomaly detection series"
        );
        assert!(
            output.contains(r#"cniap_anomaly_detections_total{type="port_anomaly"}"#),
            "missing port_anomaly detection series"
        );
        assert!(
            output.contains(r#"cniap_anomaly_detections_total{type="protocol_anomaly"}"#),
            "missing protocol_anomaly detection series"
        );
        assert!(
            output.contains(r#"cniap_anomaly_detections_total{type="rate_burst_anomaly"}"#),
            "missing rate_burst_anomaly detection series"
        );
        assert!(
            output.contains(r#"cniap_anomaly_detections_total{type="seasonal_anomaly"}"#),
            "missing seasonal_anomaly detection series"
        );
        assert!(
            output.contains(r#"cniap_anomaly_detections_total{type="scan_pattern"}"#),
            "missing scan_pattern detection series"
        );

        // HELP/TYPE header for detections counter
        assert!(
            output.contains("# TYPE cniap_anomaly_detections_total counter"),
            "missing TYPE header for cniap_anomaly_detections_total"
        );

        // Req 15.2 — per-reason suppression counters
        assert!(
            output.contains(r#"cniap_anomaly_suppressions_total{reason="cooldown"}"#),
            "missing cooldown suppression series"
        );
        assert!(
            output.contains(r#"cniap_anomaly_suppressions_total{reason="safe_port"}"#),
            "missing safe_port suppression series"
        );
        assert!(
            output.contains(r#"cniap_anomaly_suppressions_total{reason="noise_floor"}"#),
            "missing noise_floor suppression series"
        );
        assert!(
            output.contains(r#"cniap_anomaly_suppressions_total{reason="dedup"}"#),
            "missing dedup suppression series"
        );

        // Req 15.3 — tracker-size gauges
        assert!(
            output.contains(r#"cniap_anomaly_tracker_size{tracker="scan"}"#),
            "missing scan tracker-size series"
        );
        assert!(
            output.contains(r#"cniap_anomaly_tracker_size{tracker="ewma"}"#),
            "missing ewma tracker-size series"
        );
        assert!(
            output.contains(r#"cniap_anomaly_tracker_size{tracker="holt_winters"}"#),
            "missing holt_winters tracker-size series"
        );
    }
}

/// **Validates: Requirements 15.5**
///
/// Property 20: Queue-drops increment only on actual drop.
///
/// Sub-property 1: Calling `inc_anomaly_queue_drops()` N times increments
///   `ANOMALY_QUEUE_DROPS` by exactly N.
///
/// Sub-property 2: Calling `check_flow()` on a `FlowAnomalyDetector` (even one
///   that produces anomalies) does NOT increment `ANOMALY_QUEUE_DROPS`.
///   Only the bounded mpsc channel `try_send` failure in `service.rs` should
///   increment this counter — never the detection path itself.
#[cfg(test)]
mod property_tests_queue_drops {
    use super::*;
    use crate::anomaly::{AnomalyThresholds, FlowAnomalyDetector};
    use crate::models::ParsedFlow;
    use proptest::prelude::*;
    use std::net::Ipv4Addr;
    use std::sync::Mutex;
    use std::time::Duration;

    // ── Global test serialization lock ────────────────────────────────────────
    // `ANOMALY_QUEUE_DROPS` is a process-global atomic counter shared across
    // all tests in the binary. Rust runs test functions in parallel by default,
    // so the two sub-properties below must be serialized via the global mutex
    // (exposed from metrics.rs) to prevent one test from inflating the counter
    // while the other is reading it.
    //
    // Note: TEST_LOCK (module-local) is kept for reference but all acquisition
    // now goes through GLOBAL_TEST_SERIALIZER so that test_inc_anomaly_queue_drops
    // (in the sibling `tests` module) is serialized with these property tests.
    #[allow(dead_code)]
    static TEST_LOCK: Mutex<()> = Mutex::new(());

    // ── helpers ───────────────────────────────────────────────────────────────

    /// Read the current `ANOMALY_QUEUE_DROPS` counter value with SeqCst ordering.
    fn read_queue_drops() -> u64 {
        ANOMALY_QUEUE_DROPS.load(Ordering::SeqCst)
    }

    /// Build a `ParsedFlow` that triggers a `VolumeAnomaly` (bytes well above
    /// the 100 MB default threshold) so that `check_flow` definitely produces
    /// anomalies, validating sub-property 2 against an anomaly-producing path.
    fn make_volume_triggering_flow() -> ParsedFlow {
        ParsedFlow {
            src_ip: Ipv4Addr::new(10, 1, 2, 3),
            dst_ip: Ipv4Addr::new(10, 1, 2, 4),
            src_port: 54321,
            dst_port: 443, // safe port — avoids port/scan anomaly noise
            protocol: 6,   // TCP
            // 500 MB — well above the 100 MB volume threshold
            bytes: 500_000_000,
            packets: 1000,
            tcp_flags: 0,
            timestamp: 0,
            exporter: Ipv4Addr::new(10, 0, 0, 254),
            nas_id: None,
        }
    }

    /// Build a `FlowAnomalyDetector` that has a very low scan threshold and no
    /// cooldown so it is easy to produce scan anomalies as well.
    fn detector_that_emits_anomalies() -> FlowAnomalyDetector {
        FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            // Low scan threshold: 1 flow triggers a ScanPattern on non-safe ports
            scan_flow_threshold: 1,
            scan_window: Duration::from_secs(3600),
            scan_cooldown: Duration::from_secs(0),
            scan_safe_ports: vec![80, 443, 53, 8000, 8080, 8443],
            // Keep the dedup window very short so repeated calls each emit
            dedup_window: Duration::from_secs(0),
            ..AnomalyThresholds::default()
        })
    }

    // ── Sub-property 1: explicit increment ───────────────────────────────────
    //
    // For any N in [1, 500], calling inc_anomaly_queue_drops() N times
    // increments ANOMALY_QUEUE_DROPS by exactly N.

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, .. ProptestConfig::default() })]

        /// Sub-property 1: `inc_anomaly_queue_drops()` increments the counter
        /// by exactly 1 each time it is called.  Over N calls the total
        /// increment is N — no more, no less.
        ///
        /// **Validates: Requirements 15.5**
        #[test]
        fn prop_explicit_increment_is_exact(n in 1usize..=500usize) {
            let _guard = GLOBAL_TEST_SERIALIZER.lock().unwrap_or_else(|e| e.into_inner());
            let before = read_queue_drops();

            for _ in 0..n {
                inc_anomaly_queue_drops();
            }

            let after = read_queue_drops();
            prop_assert_eq!(
                after,
                before + n as u64,
                "ANOMALY_QUEUE_DROPS should increase by exactly {} after {} calls, \
                 got before={} after={}",
                n, n, before, after
            );
        }
    }

    // ── Sub-property 2: check_flow does NOT increment ANOMALY_QUEUE_DROPS ───
    //
    // For any number of check_flow calls (even calls that produce anomalies),
    // ANOMALY_QUEUE_DROPS must remain unchanged.

    proptest! {
        #![proptest_config(ProptestConfig { cases: 100, .. ProptestConfig::default() })]

        /// Sub-property 2: `FlowAnomalyDetector::check_flow()` — even when it
        /// emits anomalies — must NOT increment `ANOMALY_QUEUE_DROPS`.
        /// Queue drops are exclusively the responsibility of the bounded mpsc
        /// `try_send` failure in `service.rs`.
        ///
        /// **Validates: Requirements 15.5**
        #[test]
        fn prop_check_flow_does_not_increment_queue_drops(
            calls in 1usize..=20usize
        ) {
            let _guard = GLOBAL_TEST_SERIALIZER.lock().unwrap_or_else(|e| e.into_inner());
            let detector = detector_that_emits_anomalies();
            let flow = make_volume_triggering_flow();

            let before = read_queue_drops();

            let mut total_anomalies = 0usize;
            for _ in 0..calls {
                let anomalies = detector.check_flow(&flow);
                total_anomalies += anomalies.len();
            }

            let after = read_queue_drops();

            // The detector must have emitted at least one anomaly across all
            // calls (proving the detection path was exercised).
            prop_assume!(total_anomalies > 0);

            prop_assert_eq!(
                after,
                before,
                "check_flow emitted {} anomalies across {} calls but must NOT \
                 change ANOMALY_QUEUE_DROPS (was {}, now {})",
                total_anomalies, calls, before, after
            );
        }
    }
}
