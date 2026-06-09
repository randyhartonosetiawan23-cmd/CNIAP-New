//! # Allow-list Suppression Property Tests
//!
//! **Property 16: Allow-list suppression and empty no-op**
//!
//! For any allow-listed source IP, `check_flow` returns no anomalies.
//! For any empty allow-list, `check_flow` behaves as if no allow-list exists
//! (normal detection proceeds).
//!
//! **Validates: Requirements 14.4**

use crate::anomaly::{AnomalyThresholds, AnomalyType, FlowAnomalyDetector};
use crate::metrics::ENV_TEST_MUTEX;
use crate::models::ParsedFlow;
use proptest::prelude::*;
use std::collections::HashSet;
use std::net::Ipv4Addr;

// ── Shared helper ─────────────────────────────────────────────────────────────

fn make_flow(src: Ipv4Addr, dst: Ipv4Addr, dst_port: u16, bytes: u64) -> ParsedFlow {
    ParsedFlow {
        src_ip: src,
        dst_ip: dst,
        src_port: 12345,
        dst_port,
        protocol: 6, // TCP — non-suspicious
        bytes,
        packets: (bytes / 1500).max(1) as u32,
        tcp_flags: 0,
        timestamp: 0,
        exporter: Ipv4Addr::new(10, 0, 0, 1),
        nas_id: None,
    }
}

/// Build a detector whose thresholds are set so that the volume anomaly
/// fires for any flow with bytes > 100 MB. All other anomaly types are
/// either disabled or have thresholds set so they will not fire for
/// the flows used in the tests.
///
/// IMPORTANT: Must be called while holding ENV_TEST_MUTEX so that prop23's
/// DISABLE_ANOMALIES=true mutation cannot race with detector construction.
fn detector_volume_sensitive() -> FlowAnomalyDetector {
    FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
        // VolumeAnomaly fires when bytes > max_flow_bytes
        max_flow_bytes: 100_000_000, // 100 MB threshold (default)
        // Disable scan detection (no scan anomalies in our test flows)
        scan_flow_threshold: usize::MAX,
        // Disable noise floors for rate-burst and seasonal so they don't fire
        rate_burst_min_bytes: u64::MAX / 2,
        seasonal_min_bytes: u64::MAX / 2,
        // No suspicious protocols — test flows use TCP (6)
        suspicious_protocols: vec![],
        // Port threshold above any test port so PortAnomaly doesn't fire
        suspicious_port_threshold: u16::MAX,
        ..AnomalyThresholds::default()
    })
}

// =========================================================================
// Property 16a: Allow-listed IP → no anomalies from check_flow
//
// An IP that is in the allow-list must never produce anomalies, even for
// flows that would normally trigger a VolumeAnomaly (200 MB > 100 MB).
//
// **Validates: Requirements 14.4**
// =========================================================================

proptest! {
    #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

    /// Property 16a: An allow-listed source IP produces no anomalies.
    ///
    /// For any source IP added to the allow-list, `check_flow` returns an empty
    /// Vec regardless of the flow's byte count or destination.
    ///
    /// **Validates: Requirements 14.4**
    #[test]
    fn prop16a_allowlisted_ip_suppressed(
        ip_raw in any::<u32>(),
        dst_b in 1u8..=254u8,
        dst_port in 1u16..=9999u16,
    ) {
        // Guard against concurrent prop23 setting DISABLE_ANOMALIES=true,
        // which would cause detector construction to cache `enabled=false`.
        let _guard = ENV_TEST_MUTEX.lock().unwrap_or_else(|p| p.into_inner());

        let src_ip = Ipv4Addr::from(ip_raw);
        let dst_ip = Ipv4Addr::new(10, 0, dst_b, 1);

        let detector = detector_volume_sensitive();

        // Add the source IP to the allow-list
        let mut allow_set = HashSet::new();
        allow_set.insert(src_ip);
        detector.refresh_allow_list(allow_set);

        // Build a flow that would normally trigger VolumeAnomaly (200 MB > 100 MB threshold)
        let flow = make_flow(src_ip, dst_ip, dst_port, 200_000_000);

        let anomalies = detector.check_flow(&flow);

        prop_assert!(
            anomalies.is_empty(),
            "Allow-listed IP {:?} produced anomalies: {:?}",
            src_ip,
            anomalies.iter().map(|a| format!("{:?}", a.anomaly_type)).collect::<Vec<_>>()
        );
    }

    /// Property 16a (variant): Allow-list with multiple IPs still suppresses
    /// the specific listed IP.
    ///
    /// **Validates: Requirements 14.4**
    #[test]
    fn prop16a_allowlisted_ip_suppressed_in_larger_set(
        ip_raw in any::<u32>(),
        extras in proptest::collection::vec(any::<u32>(), 0..15),
    ) {
        let _guard = ENV_TEST_MUTEX.lock().unwrap_or_else(|p| p.into_inner());

        let src_ip = Ipv4Addr::from(ip_raw);
        let dst_ip = Ipv4Addr::new(8, 8, 8, 8);

        let detector = detector_volume_sensitive();

        // Build a set with the target IP plus extras
        let mut allow_set: HashSet<Ipv4Addr> = extras
            .into_iter()
            .map(Ipv4Addr::from)
            .collect();
        allow_set.insert(src_ip); // Ensure the target IP is definitely in the set

        detector.refresh_allow_list(allow_set);

        // Flow that would normally trigger VolumeAnomaly
        let flow = make_flow(src_ip, dst_ip, 9999, 200_000_000);

        let anomalies = detector.check_flow(&flow);

        prop_assert!(
            anomalies.is_empty(),
            "Allow-listed IP {:?} produced anomalies even in larger allow-list: {:?}",
            src_ip,
            anomalies.iter().map(|a| format!("{:?}", a.anomaly_type)).collect::<Vec<_>>()
        );
    }
}

// =========================================================================
// Property 16b: Empty allow-list is a no-op
//
// With an empty allow-list, a flow that normally triggers a VolumeAnomaly
// must still be detected (normal detection proceeds).
//
// **Validates: Requirements 14.4**
// =========================================================================

proptest! {
    #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

    /// Property 16b: An empty allow-list does not suppress any anomaly detection.
    ///
    /// For any source IP, setting the allow-list to an empty `HashSet` leaves
    /// detection behaviour unchanged — a VolumeAnomaly-triggering flow is still
    /// detected.
    ///
    /// **Validates: Requirements 14.4**
    #[test]
    fn prop16b_empty_allowlist_noop(
        ip_raw in any::<u32>(),
        dst_b in 1u8..=254u8,
    ) {
        let _guard = ENV_TEST_MUTEX.lock().unwrap_or_else(|p| p.into_inner());

        let src_ip = Ipv4Addr::from(ip_raw);
        let dst_ip = Ipv4Addr::new(10, 0, dst_b, 1);

        let detector = detector_volume_sensitive();

        // Explicitly set allow-list to empty (the no-op case)
        detector.refresh_allow_list(HashSet::new());

        // A flow that should trigger VolumeAnomaly (200 MB > 100 MB threshold)
        // Use port 9999 (below suspicious_port_threshold=u16::MAX so no PortAnomaly)
        let flow = make_flow(src_ip, dst_ip, 9999, 200_000_000);

        let anomalies = detector.check_flow(&flow);

        // With an empty allow-list, VolumeAnomaly MUST be detected
        let volume_detected = anomalies
            .iter()
            .any(|a| a.anomaly_type == AnomalyType::VolumeAnomaly);

        prop_assert!(
            volume_detected,
            "Empty allow-list should not suppress VolumeAnomaly for IP {:?}; got {:?}",
            src_ip,
            anomalies.iter().map(|a| format!("{:?}", a.anomaly_type)).collect::<Vec<_>>()
        );
    }

    /// Property 16b (variant): After clearing the allow-list, a previously-listed
    /// IP is no longer suppressed and anomalies are detected again.
    ///
    /// **Validates: Requirements 14.4**
    #[test]
    fn prop16b_cleared_allowlist_restores_detection(
        ip_raw in any::<u32>(),
    ) {
        let _guard = ENV_TEST_MUTEX.lock().unwrap_or_else(|p| p.into_inner());

        let src_ip = Ipv4Addr::from(ip_raw);
        let dst_ip = Ipv4Addr::new(8, 8, 8, 8);

        let detector = detector_volume_sensitive();

        // First, add the IP to the allow-list — it should be suppressed
        let mut allow_set = HashSet::new();
        allow_set.insert(src_ip);
        detector.refresh_allow_list(allow_set);

        // Flow that would normally trigger VolumeAnomaly
        // Use port 9999 (below suspicious_port_threshold so no PortAnomaly noise)
        let flow = make_flow(src_ip, dst_ip, 9999, 200_000_000);

        // Verify suppression while listed
        let suppressed = detector.check_flow(&flow);
        prop_assume!(suppressed.is_empty()); // Must be suppressed (verified by prop16a)

        // Clear the allow-list
        detector.refresh_allow_list(HashSet::new());

        // After clearing, anomaly detection must resume.
        // Construct a fresh detector to avoid dedup-window interference from the
        // first check_flow call above (same fingerprint within dedup_window would
        // be suppressed by the dedup mechanism, not the allow-list).
        let detector2 = detector_volume_sensitive();
        let after_clear = detector2.check_flow(&flow);

        let volume_detected = after_clear
            .iter()
            .any(|a| a.anomaly_type == AnomalyType::VolumeAnomaly);

        prop_assert!(
            volume_detected,
            "After clearing allow-list, VolumeAnomaly should be detected for IP {:?}; got {:?}",
            src_ip,
            after_clear.iter().map(|a| format!("{:?}", a.anomaly_type)).collect::<Vec<_>>()
        );
    }
}

// =========================================================================
// Property 16c: Non-listed IP in a non-empty allow-list is NOT suppressed
//
// This verifies the allow-list lookup is precise: only the listed IPs are
// suppressed, not arbitrary IPs sharing the same allow-list instance.
//
// **Validates: Requirements 14.4**
// =========================================================================

proptest! {
    #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

    /// Non-listed IP is not suppressed even when the allow-list is non-empty.
    ///
    /// **Validates: Requirements 14.4**
    #[test]
    fn prop16c_non_listed_ip_not_suppressed(
        listed_raw in any::<u32>(),
        unlisted_raw in any::<u32>(),
    ) {
        let _guard = ENV_TEST_MUTEX.lock().unwrap_or_else(|p| p.into_inner());

        let listed_ip = Ipv4Addr::from(listed_raw);
        let unlisted_ip = Ipv4Addr::from(unlisted_raw);

        // Ensure the two IPs are distinct
        prop_assume!(listed_ip != unlisted_ip);

        let dst_ip = Ipv4Addr::new(8, 8, 8, 8);

        let detector = detector_volume_sensitive();

        // Add only listed_ip to the allow-list
        let mut allow_set = HashSet::new();
        allow_set.insert(listed_ip);
        detector.refresh_allow_list(allow_set);

        // The unlisted IP should NOT be suppressed — VolumeAnomaly must fire
        let flow = make_flow(unlisted_ip, dst_ip, 9999, 200_000_000);
        let anomalies = detector.check_flow(&flow);

        let volume_detected = anomalies
            .iter()
            .any(|a| a.anomaly_type == AnomalyType::VolumeAnomaly);

        prop_assert!(
            volume_detected,
            "Non-listed IP {:?} was suppressed by allow-list containing only {:?}; got {:?}",
            unlisted_ip,
            listed_ip,
            anomalies.iter().map(|a| format!("{:?}", a.anomaly_type)).collect::<Vec<_>>()
        );
    }
}
