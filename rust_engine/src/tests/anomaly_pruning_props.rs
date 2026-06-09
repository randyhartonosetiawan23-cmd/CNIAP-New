//! # Tracker Memory Pruning Property Tests
//!
//! Property 6: TTL pruning removes only stale entries.
//! Property 7: LRU eviction bounds tracker size.
//! Unit test: amortized prune cadence.
//!
//! **Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5**

use crate::anomaly::{AnomalyThresholds, FlowAnomalyDetector, ScanState};
use crate::metrics::ENV_TEST_MUTEX;
use crate::models::ParsedFlow;
use proptest::prelude::*;
use std::net::Ipv4Addr;
use std::sync::atomic::Ordering;
use std::time::{Duration, Instant};

// -------------------------------------------------------------------------
// Helpers
// -------------------------------------------------------------------------

fn make_flow(src: Ipv4Addr, dst_port: u16) -> ParsedFlow {
    ParsedFlow {
        src_ip: src,
        dst_ip: Ipv4Addr::new(8, 8, 8, 8),
        src_port: 12345,
        dst_port,
        protocol: 6,
        bytes: 1000,
        packets: 1,
        tcp_flags: 0,
        timestamp: 0,
        exporter: Ipv4Addr::new(10, 0, 0, 1),
        nas_id: None,
    }
}

fn make_stale_scan_state(age_secs: u64) -> ScanState {
    ScanState {
        count: 1,
        window_start: Instant::now() - Duration::from_secs(age_secs + 1),
        cooldown_until: None,
        last_updated: Instant::now() - Duration::from_secs(age_secs),
    }
}

fn make_detector_for_prune(
    ttl_secs: u64,
    max_entries: usize,
    prune_interval: u64,
) -> FlowAnomalyDetector {
    FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
        tracker_ttl: Duration::from_secs(ttl_secs),
        tracker_max_entries: max_entries,
        prune_interval_flows: prune_interval,
        // Disable detection so check_flow only triggers pruning logic.
        scan_flow_threshold: usize::MAX / 2,
        rate_burst_min_bytes: u64::MAX / 2,
        seasonal_min_bytes: u64::MAX / 2,
        ..AnomalyThresholds::default()
    })
}

// =========================================================================
// Property 6: TTL pruning removes only stale entries
// **Validates: Requirements 6.1, 6.5**
// =========================================================================

proptest! {
    #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

    /// Property 6: TTL pruning removes only stale entries.
    ///
    /// Strategy:
    /// - Generate N entries (1..=50), each backdated by a random age (0..=7200 s).
    /// - Set tracker_ttl to a random value in 60..=3600 s.
    /// - Populate scan_tracker with ScanState entries whose last_updated is backdated.
    /// - Trigger prune via check_flow (prune_interval_flows = 1 so always runs).
    /// - Assert: entries with age > ttl were removed; entries with age <= ttl kept.
    ///
    /// **Validates: Requirements 6.1, 6.5**
    #[test]
    fn prop6_ttl_pruning_removes_only_stale_entries(
        ages in proptest::collection::vec(0u64..=7200u64, 1..=50usize),
        ttl_secs in 60u64..=3600u64,
    ) {
        // Guard against concurrent DISABLE_ANOMALIES env mutations (prop23).
        let _guard = ENV_TEST_MUTEX.lock().unwrap_or_else(|e| e.into_inner());

        let n = ages.len();
        // prune_interval_flows = 1 so every check_flow triggers a sweep.
        let detector = make_detector_for_prune(ttl_secs, 1_000_000, 1);

        // Distinct IPs for our test entries.
        let ips: Vec<Ipv4Addr> = (0..n)
            .map(|i| {
                let b = i as u32;
                Ipv4Addr::new(
                    10,
                    ((b >> 16) & 0xff) as u8,
                    ((b >> 8) & 0xff) as u8,
                    (b & 0xff) as u8,
                )
            })
            .collect();

        // Classify entries before insertion.
        // We use strict inequalities to avoid the boundary case where
        // age == ttl_secs: at prune time, elapsed() may have advanced
        // slightly past ttl, causing marginal entries to be pruned.
        // - Stale: age strictly greater than ttl_secs (definitely pruned).
        // - Fresh: age strictly less than ttl_secs (definitely retained).
        // - Boundary (age == ttl_secs): skipped from assertions.
        let stale_ips: Vec<Ipv4Addr> = ips.iter().zip(ages.iter())
            .filter(|&(_, &age)| age > ttl_secs)
            .map(|(ip, _)| *ip)
            .collect();
        let fresh_ips: Vec<Ipv4Addr> = ips.iter().zip(ages.iter())
            .filter(|&(_, &age)| age < ttl_secs)
            .map(|(ip, _)| *ip)
            .collect();

        // Populate scan_tracker with backdated entries.
        {
            let mut map = detector.scan_tracker.write().unwrap();
            for (ip, &age) in ips.iter().zip(ages.iter()) {
                map.insert(*ip, make_stale_scan_state(age));
            }
        }

        // Trigger the prune sweep (interval = 1 → always runs on first call).
        detector.flows_since_prune.store(0, Ordering::Relaxed);
        detector.check_flow(&make_flow(Ipv4Addr::new(255, 255, 0, 1), 9999));

        // Verify.
        {
            let map = detector.scan_tracker.read().unwrap();

            for ip in &stale_ips {
                prop_assert!(
                    !map.contains_key(ip),
                    "Stale entry {} (age > {} s TTL) should have been pruned",
                    ip, ttl_secs
                );
            }

            for ip in &fresh_ips {
                prop_assert!(
                    map.contains_key(ip),
                    "Fresh entry {} (age <= {} s TTL) should NOT have been pruned",
                    ip, ttl_secs
                );
            }
        }
    }
}

// =========================================================================
// Property 7: LRU eviction bounds tracker size
// **Validates: Requirements 6.3, 6.4**
// =========================================================================

proptest! {
    #![proptest_config(ProptestConfig { cases: 100, ..ProptestConfig::default() })]

    /// Property 7: LRU eviction bounds tracker size.
    ///
    /// Strategy:
    /// - Generate N entries (10..=200) with distinct last_updated offsets.
    /// - Set tracker_max_entries to [5, N-1] (ensures overflow condition).
    /// - Set tracker_ttl very large (86400 s) so TTL pass removes nothing.
    /// - Populate scan_tracker, then trigger prune.
    /// - Assert: tracker.len() (of original entries) <= tracker_max_entries.
    /// - Assert: retained entries are the most-recently-updated ones.
    ///
    /// **Validates: Requirements 6.3, 6.4**
    #[test]
    fn prop7_lru_eviction_bounds_tracker_size(
        ages_raw in proptest::collection::vec(0u64..=3600u64, 10..=200usize),
        max_entries_param in 5usize..=199usize,
    ) {
        // Guard against concurrent DISABLE_ANOMALIES env mutations (prop23).
        // If DISABLE_ANOMALIES=true when the detector is constructed, check_flow
        // returns early without pruning, leaving all entries in the tracker.
        let _guard = ENV_TEST_MUTEX.lock().unwrap_or_else(|e| e.into_inner());

        let n = ages_raw.len();
        // Ensure max_entries < n to guarantee LRU fires.
        let max_entries = (max_entries_param % (n - 1)).max(1).min(n - 1);

        // Very large TTL — entries won't be removed by TTL.
        let detector = make_detector_for_prune(86400, max_entries, 1);

        // Distinct IPs.
        let ips: Vec<Ipv4Addr> = (0..n)
            .map(|i| {
                let b = i as u32;
                Ipv4Addr::new(
                    172,
                    16,
                    ((b >> 8) & 0xff) as u8,
                    (b & 0xff) as u8,
                )
            })
            .collect();

        // Populate scan_tracker with entries backdated by their ages.
        {
            let mut map = detector.scan_tracker.write().unwrap();
            for (ip, &age) in ips.iter().zip(ages_raw.iter()) {
                map.insert(*ip, make_stale_scan_state(age));
            }
        }

        // Compute cutoff age: the max_entries-th smallest age in the input.
        // Entries with age strictly greater than this cutoff MUST be evicted.
        // Entries with age <= cutoff MAY be retained (tie-breaking may vary when
        // multiple entries share the same age).
        let mut sorted_ages = ages_raw.clone();
        sorted_ages.sort_unstable();
        let cutoff_age = sorted_ages[max_entries - 1];

        // Trigger the prune sweep.
        detector.flows_since_prune.store(0, Ordering::Relaxed);
        detector.check_flow(&make_flow(Ipv4Addr::new(192, 0, 2, 1), 9997));

        {
            let map = detector.scan_tracker.read().unwrap();

            // Count only original entries (exclude any inserted by the trigger flow).
            let retained_original: std::collections::HashSet<Ipv4Addr> = map
                .keys()
                .filter(|ip| ips.contains(ip))
                .copied()
                .collect();

            // PRIMARY assertion: size bound holds.
            prop_assert!(
                retained_original.len() <= max_entries,
                "After LRU eviction, {} original entries remain; expected <= {}",
                retained_original.len(), max_entries
            );

            // QUALITY assertion: no retained entry has age strictly greater than
            // the cutoff. This correctly handles ties (equal ages): among equal-
            // aged entries, any subset may be retained, but entries with age above
            // the cutoff must always be evicted.
            for ip in &retained_original {
                let idx = ips.iter().position(|x| x == ip).unwrap();
                let ip_age = ages_raw[idx];
                prop_assert!(
                    ip_age <= cutoff_age,
                    "Retained IP {} has age {} which exceeds cutoff age {} \
                     (max_entries={}, n={}); it should have been evicted",
                    ip, ip_age, cutoff_age, max_entries, n
                );
            }
        }
    }
}

// =========================================================================
// Unit tests: amortized prune cadence
// **Validates: Requirement 6.2**
// =========================================================================

/// Pruning runs only after prune_interval_flows flows, never per-flow.
///
/// Strategy (observable-counter approach):
/// 1. After N-1 calls to check_flow, flows_since_prune == N-1 (no prune yet,
///    stale entry still present).
/// 2. After the N-th call, flows_since_prune == 0 (reset, prune ran, stale
///    entry removed).
///
/// **Validates: Requirement 6.2**
#[test]
fn unit_test_amortized_prune_cadence() {
    let _guard = ENV_TEST_MUTEX.lock().unwrap_or_else(|e| e.into_inner());
    let interval: u64 = 5;

    // TTL = 1 ms so any pre-inserted entry is stale within milliseconds.
    // Build detector fresh with Duration::from_millis(1).
    let detector = FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
        tracker_ttl: Duration::from_millis(1),
        tracker_max_entries: 1_000_000,
        prune_interval_flows: interval,
        scan_flow_threshold: usize::MAX / 2,
        rate_burst_min_bytes: u64::MAX / 2,
        seasonal_min_bytes: u64::MAX / 2,
        ..AnomalyThresholds::default()
    });

    detector.flows_since_prune.store(0, Ordering::Relaxed);

    // Insert a stale entry (backdated by 10 s, well past 1 ms TTL).
    let stale_ip = Ipv4Addr::new(10, 200, 0, 1);
    {
        let mut map = detector.scan_tracker.write().unwrap();
        map.insert(stale_ip, make_stale_scan_state(10));
    }

    // First (interval - 1) calls: counter increments, prune does NOT run.
    for call_index in 1u64..interval {
        let src = Ipv4Addr::new(192, 168, call_index as u8, 1);
        detector.check_flow(&make_flow(src, 9999));

        let counter = detector.flows_since_prune.load(Ordering::Relaxed);
        assert_eq!(
            counter, call_index,
            "After {} flows: counter should be {} (prune not yet triggered), got {}",
            call_index, call_index, counter
        );

        // Stale entry must still be present.
        let map = detector.scan_tracker.read().unwrap();
        assert!(
            map.contains_key(&stale_ip),
            "Stale entry should remain after {} flows (prune not triggered yet)",
            call_index
        );
    }

    // Let the entry age past the 1 ms TTL before the sweep fires.
    std::thread::sleep(Duration::from_millis(5));

    // N-th call: prune fires, counter resets to 0, stale entry removed.
    let src = Ipv4Addr::new(192, 168, interval as u8, 1);
    detector.check_flow(&make_flow(src, 9999));

    let counter = detector.flows_since_prune.load(Ordering::Relaxed);
    assert_eq!(
        counter, 0,
        "After {} flows: counter should reset to 0 (prune triggered), got {}",
        interval, counter
    );

    {
        let map = detector.scan_tracker.read().unwrap();
        assert!(
            !map.contains_key(&stale_ip),
            "Stale entry should be removed after prune triggered at interval {}",
            interval
        );
    }
}

/// Multiple prune cycles are idempotent — the counter resets at each multiple
/// of prune_interval_flows.
///
/// **Validates: Requirement 6.2**
#[test]
fn unit_test_amortized_prune_cycle_repeats() {
    let _guard = ENV_TEST_MUTEX.lock().unwrap_or_else(|e| e.into_inner());
    let interval: u64 = 3;
    let detector = FlowAnomalyDetector::with_thresholds(AnomalyThresholds {
        tracker_ttl: Duration::from_secs(3600),  // Long TTL — no entries removed by TTL.
        tracker_max_entries: 1_000_000,
        prune_interval_flows: interval,
        scan_flow_threshold: usize::MAX / 2,
        rate_burst_min_bytes: u64::MAX / 2,
        seasonal_min_bytes: u64::MAX / 2,
        ..AnomalyThresholds::default()
    });
    detector.flows_since_prune.store(0, Ordering::Relaxed);

    // Run 2*interval flows and assert counter equals call_index % interval
    // (i.e., resets at each multiple).
    for call_index in 1u64..=(2 * interval) {
        let src = Ipv4Addr::new(172, 16, call_index as u8, 1);
        detector.check_flow(&make_flow(src, 9998));

        let counter = detector.flows_since_prune.load(Ordering::Relaxed);
        let expected = call_index % interval;
        assert_eq!(
            counter, expected,
            "After {} flows (interval={}): counter should be {}, got {}",
            call_index, interval, expected, counter
        );
    }
}
