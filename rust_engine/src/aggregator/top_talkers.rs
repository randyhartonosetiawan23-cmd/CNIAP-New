//! # Top Talkers Tracker
//!
//! Real-time tracking of top N IP addresses by traffic volume.
//! Uses a min-heap for efficient O(log N) updates.

use std::collections::{BinaryHeap, HashMap};
use std::cmp::Reverse;
use std::net::Ipv4Addr;
use serde::{Serialize, Deserialize};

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
        result.sort_by(|a, b| b.bytes.cmp(&a.bytes));
        for (i, talker) in result.iter_mut().enumerate() {
            talker.rank = i + 1;
        }

        result
    }

    /// Reset all stats (for new window)
    pub fn reset(&mut self) {
        self.ip_stats.clear();
    }

    /// Get total unique IPs tracked
    pub fn unique_ips(&self) -> usize {
        self.ip_stats.len()
    }
}

/// Message for publishing top talkers
#[derive(Debug, Serialize, Deserialize)]
pub struct TopTalkersMessage {
    pub timestamp: i64,
    pub window_seconds: u32,
    pub talkers: Vec<TopTalker>,
    pub total_unique_ips: usize,
}

#[cfg(test)]
mod tests {
    use super::*;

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
