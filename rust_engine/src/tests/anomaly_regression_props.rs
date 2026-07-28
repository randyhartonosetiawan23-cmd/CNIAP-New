//! # Regression Preservation Property Tests
//!
//! Property 21: Port-anomaly preservation
//! Property 22: Protocol-anomaly preservation
//! Property 23: Kill-switch returns no anomalies
//!
//! **Validates: Requirements 16.5, 16.6, 16.8**

use crate::anomaly::{AnomalyThresholds, AnomalyType, FlowAnomalyDetector};
use crate::metrics::ENV_TEST_MUTEX;
use crate::models::ParsedFlow;
use proptest::prelude::*;
use std::net::Ipv4Addr;
use std::sync::Mutex;
use std::time::Duration;

// [DATE: 2026-07-28] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Serialize detector construction that reads process-global anomaly environment flags.
// REASON  : Property 23 mutates DISABLE_ANOMALIES; concurrent Property 21 cases could cache enabled=false and fail nondeterministically.
// IMPACT  : Rust anomaly regression tests only; production anomaly detection behavior is unchanged.
// REF     : CNIAP-0154
// Serialise all tests that read or mutate environment variables.
// Note: ENV_MUTEX (file-local) guards mutations within this file; ENV_TEST_MUTEX
// is shared with other test files and protects detector construction from
// prop23's process-global DISABLE_ANOMALIES mutation.
static ENV_MUTEX: Mutex<()> = Mutex::new(());

// -------------------------------------------------------------------------
// Shared helpers
// -------------------------------------------------------------------------

fn make_flow_full(
    src: Ipv4Addr,
    dst: Ipv4Addr,
    dst_port: u16,
    protocol: u8,
    bytes: u64,
) -> ParsedFlow {
    ParsedFlow {
        src_ip: src,
        dst_ip: dst,
        src_port: 54321,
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

// =========================================================================
// Property 21: Port-anomaly preservation
//
// For any large flow (bytes > 10_000_000) targeting a suspicious high port
// (above suspicious_port_threshold), the engine raises a PortAnomaly.
// Flows that do NOT meet the criteria (small bytes OR low port) raise no
// PortAnomaly.
//
// **Validates: Requirement 16.5**
// =========================================================================

proptest! {
    #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

    /// Property 21: Port-anomaly preservation — triggering case.
    ///
    /// For any flow where bytes > 10_000_000 and dst_port > suspicious_port_threshold
    /// (and dst_port is not in safe_ports), the engine MUST raise a PortAnomaly.
    ///
    /// **Validates: Requirement 16.5**
    #[test]
    fn prop21_port_anomaly_large_flow_high_port_triggers(
        // bytes strictly greater than the 10 MB hardcoded threshold in check_port_anomaly
        bytes in 10_000_001u64..=500_000_000u64,
        // dst_port > suspicious_port_threshold (default 10000) — use 10001..=65535
        // and skip safe_ports [80,443,22,53,8080,8443,3306,5432,6379]
        dst_port in 10001u16..=65535u16,
        // protocol: non-suspicious (TCP=6) to avoid ProtocolAnomaly interfering
        protocol in prop::sample::select(vec![6u8, 17u8]),
        src_b in 1u8..=254u8,
        dst_b in 1u8..=254u8,
    ) {
        // Exclude safe ports so we don't hit the safe-port early-return in check_port_anomaly
        let safe: &[u16] = &[80, 443, 22, 53, 8080, 8443, 3306, 5432, 6379];
        prop_assume!(!safe.contains(&dst_port));

        let _guard_global = ENV_TEST_MUTEX.lock().unwrap_or_else(|p| p.into_inner());
        let detector = FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            // Keep max_flow_bytes above test bytes range to avoid VolumeAnomaly
            // overshadowing the test — it won't, since we return Some early for both,
            // but let's keep rate_burst / seasonal noise floors above our range too.
            rate_burst_min_bytes: u64::MAX / 2,
            seasonal_min_bytes: u64::MAX / 2,
            scan_flow_threshold: usize::MAX / 2,
            ..AnomalyThresholds::default()
        });

        let flow = make_flow_full(
            Ipv4Addr::new(192, 168, src_b, 1),
            Ipv4Addr::new(10, 0, dst_b, 1),
            dst_port,
            protocol,
            bytes,
        );

        let anomalies = detector.check_flow(&flow);

        let port_anomaly_found = anomalies
            .iter()
            .any(|a| a.anomaly_type == AnomalyType::PortAnomaly);

        prop_assert!(
            port_anomaly_found,
            "Expected PortAnomaly for bytes={}, dst_port={}, protocol={}; got {:?}",
            bytes, dst_port, protocol,
            anomalies.iter().map(|a| format!("{:?}", a.anomaly_type)).collect::<Vec<_>>()
        );
    }

    /// Property 21: Port-anomaly preservation — suppression case (small bytes).
    ///
    /// Flows with bytes <= 10_000_000 MUST NOT trigger a PortAnomaly regardless of port.
    ///
    /// **Validates: Requirement 16.5**
    #[test]
    fn prop21_port_anomaly_small_flow_no_trigger(
        // bytes <= the 10 MB threshold — PortAnomaly must not fire
        bytes in 1u64..=10_000_000u64,
        dst_port in 10001u16..=65535u16,
        protocol in prop::sample::select(vec![6u8, 17u8]),
        src_b in 1u8..=254u8,
        dst_b in 1u8..=254u8,
    ) {
        let safe: &[u16] = &[80, 443, 22, 53, 8080, 8443, 3306, 5432, 6379];
        prop_assume!(!safe.contains(&dst_port));

        let _guard_global = ENV_TEST_MUTEX.lock().unwrap_or_else(|p| p.into_inner());
        let detector = FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            // Keep volume threshold above test bytes to avoid VolumeAnomaly noise
            max_flow_bytes: u64::MAX / 2,
            rate_burst_min_bytes: u64::MAX / 2,
            seasonal_min_bytes: u64::MAX / 2,
            scan_flow_threshold: usize::MAX / 2,
            ..AnomalyThresholds::default()
        });

        let flow = make_flow_full(
            Ipv4Addr::new(192, 168, src_b, 1),
            Ipv4Addr::new(10, 0, dst_b, 1),
            dst_port,
            protocol,
            bytes,
        );

        let anomalies = detector.check_flow(&flow);

        let port_anomaly_found = anomalies
            .iter()
            .any(|a| a.anomaly_type == AnomalyType::PortAnomaly);

        prop_assert!(
            !port_anomaly_found,
            "Expected NO PortAnomaly for bytes={} (≤ 10 MB), dst_port={}, got {:?}",
            bytes, dst_port,
            anomalies.iter().map(|a| format!("{:?}", a.anomaly_type)).collect::<Vec<_>>()
        );
    }
}

// =========================================================================
// Property 22: Protocol-anomaly preservation
//
// For any flow using a suspicious protocol (GRE=47, ESP=50, AH=51), the
// engine raises a ProtocolAnomaly.
// Flows using non-suspicious protocols raise no ProtocolAnomaly.
//
// **Validates: Requirement 16.6**
// =========================================================================

/// The three suspicious protocols mandated by Req 16.6
const SUSPICIOUS_PROTOCOLS: [u8; 3] = [47, 50, 51];

/// A representative set of safe (non-suspicious) protocols
const SAFE_PROTOCOLS: [u8; 4] = [6, 17, 1, 89]; // TCP, UDP, ICMP, OSPF

proptest! {
    #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

    /// Property 22: Protocol-anomaly preservation — suspicious protocol triggers.
    ///
    /// For any flow using GRE/ESP/AH, the engine MUST raise a ProtocolAnomaly.
    ///
    /// **Validates: Requirement 16.6**
    #[test]
    fn prop22_protocol_anomaly_suspicious_triggers(
        proto in prop::sample::select(SUSPICIOUS_PROTOCOLS.to_vec()),
        dst_port in 1u16..=9999u16,
        bytes in 1u64..=1_000_000u64,
        src_b in 1u8..=254u8,
        dst_b in 1u8..=254u8,
    ) {
        // Guard env-var access: prop23 (kill-switch test) sets DISABLE_ANOMALIES=true
        // while holding ENV_MUTEX. Without this guard, prop23 could set the env var
        // between this test's detector construction and its check_flow call,
        // causing the detector to have `enabled=false` and return an empty Vec.
        let _guard = ENV_MUTEX.lock().unwrap_or_else(|e| e.into_inner());

        // Use safe destination ports so PortAnomaly is not triggered
        let detector = FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            max_flow_bytes: u64::MAX / 2,
            rate_burst_min_bytes: u64::MAX / 2,
            seasonal_min_bytes: u64::MAX / 2,
            scan_flow_threshold: usize::MAX / 2,
            ..AnomalyThresholds::default()
        });

        let flow = make_flow_full(
            Ipv4Addr::new(10, src_b, 0, 1),
            Ipv4Addr::new(8, 8, dst_b, 1),
            dst_port,
            proto,
            bytes,
        );

        let anomalies = detector.check_flow(&flow);

        let proto_anomaly_found = anomalies
            .iter()
            .any(|a| a.anomaly_type == AnomalyType::ProtocolAnomaly);

        prop_assert!(
            proto_anomaly_found,
            "Expected ProtocolAnomaly for suspicious protocol={}, dst_port={}, bytes={}; got {:?}",
            proto, dst_port, bytes,
            anomalies.iter().map(|a| format!("{:?}", a.anomaly_type)).collect::<Vec<_>>()
        );
    }

    /// Property 22: Protocol-anomaly preservation — non-suspicious protocol
    /// raises no ProtocolAnomaly.
    ///
    /// **Validates: Requirement 16.6**
    #[test]
    fn prop22_protocol_anomaly_safe_no_trigger(
        proto in prop::sample::select(SAFE_PROTOCOLS.to_vec()),
        dst_port in 1u16..=9999u16,
        bytes in 1u64..=1_000_000u64,
        src_b in 1u8..=254u8,
        dst_b in 1u8..=254u8,
    ) {
        // Guard env-var access against prop23's DISABLE_ANOMALIES mutations.
        let _guard = ENV_MUTEX.lock().unwrap_or_else(|e| e.into_inner());

        let detector = FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            max_flow_bytes: u64::MAX / 2,
            rate_burst_min_bytes: u64::MAX / 2,
            seasonal_min_bytes: u64::MAX / 2,
            scan_flow_threshold: usize::MAX / 2,
            ..AnomalyThresholds::default()
        });

        let flow = make_flow_full(
            Ipv4Addr::new(10, src_b, 0, 1),
            Ipv4Addr::new(8, 8, dst_b, 1),
            dst_port,
            proto,
            bytes,
        );

        let anomalies = detector.check_flow(&flow);

        let proto_anomaly_found = anomalies
            .iter()
            .any(|a| a.anomaly_type == AnomalyType::ProtocolAnomaly);

        prop_assert!(
            !proto_anomaly_found,
            "Expected NO ProtocolAnomaly for safe protocol={}, got {:?}",
            proto,
            anomalies.iter().map(|a| format!("{:?}", a.anomaly_type)).collect::<Vec<_>>()
        );
    }
}

// =========================================================================
// Property 23: Kill-switch returns no anomalies
//
// While DISABLE_ANOMALIES=true, the engine returns an empty anomaly list
// for every flow, regardless of the flow's attributes.
//
// **Validates: Requirement 16.8**
//
// Implementation note: `FlowAnomalyDetector` reads DISABLE_ANOMALIES once at
// construction time (cached in the `enabled` bool for hot-path efficiency).
// The test therefore constructs the detector with DISABLE_ANOMALIES=true in
// the environment, then clears the variable before the property body runs.
// =========================================================================

proptest! {
    #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

    /// Property 23: Kill-switch returns no anomalies for every flow.
    ///
    /// Strategy: build a detector while DISABLE_ANOMALIES=true (so `enabled=false`
    /// is cached at construction), then exercise it with flows covering the full
    /// attribute space — large bytes, suspicious protocols, high ports, scan floods.
    ///
    /// **Validates: Requirement 16.8**
    #[test]
    fn prop23_kill_switch_returns_empty(
        bytes in 1u64..=1_000_000_000u64,
        dst_port in 1u16..=65535u16,
        protocol in 0u8..=255u8,
        src_b in 1u8..=254u8,
        dst_b in 1u8..=254u8,
    ) {
        // Guard env mutations with process-global mutexes.
        // ENV_MUTEX: serialises within this file (with prop22).
        // ENV_TEST_MUTEX: serialises with other test files (prop6, prop7, anomaly unit tests).
        let _guard_file = ENV_MUTEX.lock().unwrap_or_else(|p| p.into_inner());
        let _guard_global = ENV_TEST_MUTEX.lock().unwrap_or_else(|p| p.into_inner());

        // Set the kill-switch before constructing the detector.
        // SAFETY: guarded by ENV_MUTEX across all tests that touch env vars.
        unsafe { std::env::set_var("DISABLE_ANOMALIES", "true") };

        let detector = FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
            // Thresholds set so that if `enabled` were true, virtually every
            // flow in the generated range would fire at least one anomaly.
            max_flow_bytes: 1,           // any flow > 1 byte → VolumeAnomaly
            scan_flow_threshold: 0,      // every non-safe port → ScanPattern
            rate_burst_min_bytes: 0,     // any burst → RateBurstAnomaly
            seasonal_min_bytes: 0,       // any seasonal deviation → SeasonalAnomaly
            scan_window: Duration::from_secs(300),
            scan_cooldown: Duration::from_secs(600),
            scan_safe_ports: vec![],     // no safe ports — everything counts for scan
            ..AnomalyThresholds::default()
        });

        // Clear the env var before proceeding so the property body is clean.
        // SAFETY: guarded by ENV_MUTEX.
        unsafe { std::env::remove_var("DISABLE_ANOMALIES") };

        let flow = make_flow_full(
            Ipv4Addr::new(192, 168, src_b, 1),
            Ipv4Addr::new(10, 0, dst_b, 1),
            dst_port,
            protocol,
            bytes,
        );

        let anomalies = detector.check_flow(&flow);

        prop_assert!(
            anomalies.is_empty(),
            "Kill-switch must suppress all anomalies; got {:?} for bytes={}, dst_port={}, protocol={}",
            anomalies.iter().map(|a| format!("{:?}", a.anomaly_type)).collect::<Vec<_>>(),
            bytes, dst_port, protocol
        );
    }
}
