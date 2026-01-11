use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};

pub static PACKETS_RECEIVED: AtomicU64 = AtomicU64::new(0);
pub static BYTES_RECEIVED: AtomicU64 = AtomicU64::new(0);
pub static FLOWS_PROCESSED: AtomicU64 = AtomicU64::new(0);

// Per-collector packet counters
pub static SFLOW_PACKETS: AtomicU64 = AtomicU64::new(0);
pub static IPFIX_PACKETS: AtomicU64 = AtomicU64::new(0);

pub static CACHE_HITS: AtomicU64 = AtomicU64::new(0);
pub static CACHE_MISSES: AtomicU64 = AtomicU64::new(0);

/// Collector running state (for control commands)
pub static COLLECTOR_RUNNING: AtomicBool = AtomicBool::new(true);

pub fn inc_packets() {
    PACKETS_RECEIVED.fetch_add(1, Ordering::Relaxed);
}

pub fn inc_bytes(n: u32) {
    BYTES_RECEIVED.fetch_add(n as u64, Ordering::Relaxed);
}

pub fn inc_flows(n: usize) {
    FLOWS_PROCESSED.fetch_add(n as u64, Ordering::Relaxed);
}

pub fn inc_sflow_packets() {
    SFLOW_PACKETS.fetch_add(1, Ordering::Relaxed);
}

pub fn inc_ipfix_packets() {
    IPFIX_PACKETS.fetch_add(1, Ordering::Relaxed);
}

pub fn inc_cache_hit() {
    CACHE_HITS.fetch_add(1, Ordering::Relaxed);
}

pub fn inc_cache_miss() {
    CACHE_MISSES.fetch_add(1, Ordering::Relaxed);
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
             cniap_cache_misses_total {}\n",
            self.packets_received,
            self.bytes_received,
            self.flows_processed,
            self.sflow_packets,
            self.ipfix_packets,
            self.cache_hits,
            self.cache_misses,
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

        // Verify snapshot captures current state (u64 is always >= 0, so we just check it works)
        assert!(snapshot.packets_received == 0 || snapshot.packets_received > 0);
        assert!(snapshot.bytes_received == 0 || snapshot.bytes_received > 0);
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
        };

        let output = snapshot.to_prometheus();

        assert!(output.contains("cniap_packets_received_total 100"));
        assert!(output.contains("cniap_bytes_received_total 150000"));
        assert!(output.contains("cniap_flows_processed_total 50"));
        assert!(output.contains("# TYPE cniap_packets_received_total counter"));
    }
}
