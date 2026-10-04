//! # Top Talkers Tracker
//!
//! Real-time tracking of top N IP addresses by traffic volume.
//! Uses a min-heap for efficient O(log N) updates.

use std::cmp::Reverse;
use std::collections::{BinaryHeap, HashMap};
use std::net::Ipv4Addr;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// A single top talker entry
#[derive(Debug, Clone, Serialize, Deserialize, Eq, PartialEq)]
pub struct TopTalker {
    pub ip: Ipv4Addr,
    pub bytes: u64,
    pub packets: u64,
    pub flows: u32,
    pub rank: usize,
}

impl Ord for TopTalker {
    fn cmp(&self, other: &Self) -> std::cmp::Ordering {
        self.bytes.cmp(&other.bytes)
    }
}

impl PartialOrd for TopTalker {
    fn partial_cmp(&self, other: &Self) -> Option<std::cmp::Ordering> {
        Some(self.cmp(other))
    }
}

/// Top Talkers Tracker
pub struct TopTalkersTracker {
    max_entries: usize,
    ip_stats: HashMap<Ipv4Addr, (u64, u64, u32)>, // bytes, packets, flows
}

impl TopTalkersTracker {
    pub fn new(max_entries: usize) -> Self {
        Self {
            max_entries,
            ip_stats: HashMap::with_capacity(max_entries * 2),
        }
    }

    /// Update stats for an IP
    pub fn update(&mut self, ip: Ipv4Addr, bytes: u64, packets: u64) {
        let entry = self.ip_stats.entry(ip).or_insert((0, 0, 0));
        entry.0 += bytes;
        entry.1 += packets;
        entry.2 += 1;
    }

    /// Get current top N talkers
    pub fn get_top(&self) -> Vec<TopTalker> {
        // Use min-heap to efficiently find top N
        let mut heap: BinaryHeap<Reverse<(u64, Ipv4Addr)>> = BinaryHeap::new();

        for (ip, (bytes, _, _)) in &self.ip_stats {
            if heap.len() < self.max_entries {
                heap.push(Reverse((*bytes, *ip)));
            } else if let Some(Reverse((min_bytes, _))) = heap.peek() {
                if bytes > min_bytes {
                    heap.pop();
                    heap.push(Reverse((*bytes, *ip)));
                }
            }
        }

        // Convert to sorted vector
        let mut result: Vec<TopTalker> = heap
            .into_sorted_vec()
            .into_iter()
            .map(|Reverse((bytes, ip))| {
                let (_, packets, flows) = self.ip_stats.get(&ip).unwrap_or(&(0, 0, 0));
                TopTalker {
                    ip,
                    bytes,
                    packets: *packets,
                    flows: *flows,
                    rank: 0,
                }
            })
            .collect();

        // Sort descending and assign ranks
        result.sort_by_key(|talker| Reverse(talker.bytes));
        for (i, talker) in result.iter_mut().enumerate() {
            talker.rank = i + 1;
        }

        result
    }

    /// Reset all stats (for new window)
    pub fn reset(&mut self) {
        // Release high-cardinality burst allocations at the window boundary.
        // clear() removes entries but retains the peak HashMap capacity indefinitely.
        self.ip_stats = HashMap::with_capacity(self.max_entries * 2);
    }

    /// Get total unique IPs tracked
    pub fn unique_ips(&self) -> usize {
        self.ip_stats.len()
    }
}

/// Message for publishing top talkers
// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Serialize top-talker timestamps as RFC3339-compatible UTC
//               values for the FastAPI Pydantic contract.
// REASON      : The previous integer timestamp was incompatible with the
//               backend `datetime` field and the browser response contract.
// RISK        : Consumers relying on the previously unused isolated struct may
//               need to accept the additive active message path.
// MITIGATION  : Keep all existing top-talker fields and use chrono serde support
//               already enabled by the Rust engine.
// TESTING     : Rust aggregator and backend contract tests, cargo fmt/test/clippy.
// APPROVAL    : Pending repository review.
// REF         : CNIAP-FLOW-TOPTALKER-INTEGRATION-2026-08-29
// ============================================================
#[derive(Debug, Serialize, Deserialize)]
pub struct TopTalkersMessage {
    pub timestamp: DateTime<Utc>,
    pub window_seconds: u32,
    pub talkers: Vec<TopTalker>,
    pub total_unique_ips: usize,
    pub collector: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reset_releases_burst_capacity_and_starts_an_independent_window() {
        let mut tracker = TopTalkersTracker::new(100);
        let baseline_capacity = tracker.ip_stats.capacity();
        for address in 1..=50_000u32 {
            tracker.update(Ipv4Addr::from(address), 100, 1);
        }
        assert_eq!(tracker.unique_ips(), 50_000);
        assert!(tracker.ip_stats.capacity() > baseline_capacity);

        tracker.reset();
        assert_eq!(tracker.unique_ips(), 0);
        assert!(tracker.get_top().is_empty());
        assert!(tracker.ip_stats.capacity() <= baseline_capacity);

        tracker.update(Ipv4Addr::LOCALHOST, 42, 7);
        let top = tracker.get_top();
        assert_eq!(top.len(), 1);
        assert_eq!(top[0].bytes, 42);
        assert_eq!(top[0].packets, 7);
        assert_eq!(top[0].flows, 1);
    }

    #[test]
    fn test_top_talkers() {
        let mut tracker = TopTalkersTracker::new(3);

        tracker.update(Ipv4Addr::new(192, 168, 1, 1), 1000, 10);
        tracker.update(Ipv4Addr::new(192, 168, 1, 2), 5000, 50);
        tracker.update(Ipv4Addr::new(192, 168, 1, 3), 500, 5);
        tracker.update(Ipv4Addr::new(192, 168, 1, 4), 10000, 100);
        tracker.update(Ipv4Addr::new(192, 168, 1, 5), 2000, 20);

        let top = tracker.get_top();

        assert_eq!(top.len(), 3);
        assert_eq!(top[0].ip, Ipv4Addr::new(192, 168, 1, 4)); // 10000
        assert_eq!(top[1].ip, Ipv4Addr::new(192, 168, 1, 2)); // 5000
        assert_eq!(top[2].ip, Ipv4Addr::new(192, 168, 1, 5)); // 2000
        assert_eq!(top[0].rank, 1);
    }
}
