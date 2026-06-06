//! Runtime metrics collection for the Rust Engine.
//!
//! Provides atomic counters for monitoring flow processing performance:
//! - Packet/byte counts from NetFlow, sFlow, IPFIX collectors
//! - Cache hit/miss ratios for performance tuning
//! - Flow processing throughput metrics
//!
//! All counters use atomic operations (lock-free) for high-performance
//! multi-threaded access. Metrics are exposed via /health endpoint.
//!
//! [OWASP A09:2021] Security Logging - metrics enable anomaly detection.

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};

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
}

impl MetricsSnapshot {
    /// Format as Prometheus exposition format
    pub fn to_prometheus(&self) -> String {
        format!(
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
             cniap_snmp_poll_errors_total {}\n",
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
        )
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
        };

        let output = snapshot.to_prometheus();

        assert!(output.contains("cniap_packets_received_total 100"));
        assert!(output.contains("cniap_bytes_received_total 150000"));
        assert!(output.contains("cniap_flows_processed_total 50"));
        assert!(output.contains("# TYPE cniap_packets_received_total counter"));
    }
}
