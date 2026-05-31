//! # Flow Aggregator
//!
//! Time-window based aggregation for flow data.
//! Supports 1-minute and 5-minute buckets.
//!
//! **Status**: Integrated with NetflowService and FlowWriter.
#![allow(dead_code)]

use std::collections::HashMap;
use std::net::Ipv4Addr;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::mpsc;
use tracing::{debug, info};

use crate::models::ParsedFlow;

/// Aggregation key for grouping flows
#[derive(Debug, Clone, Hash, Eq, PartialEq)]
pub struct FlowKey {
    pub src_ip: Ipv4Addr,
    pub dst_ip: Ipv4Addr,
    pub src_port: u16,
    pub dst_port: u16,
    pub protocol: u8,
    pub nas_id: Option<i32>,
}

/// Aggregated flow statistics
#[derive(Debug, Clone, Default)]
pub struct AggregatedFlow {
    pub key: Option<FlowKey>,
    pub packets: u64,
    pub bytes: u64,
    pub flow_count: u32,
    pub nas_id: Option<i32>,
    #[allow(dead_code)] // Used for flow timeline reporting
    pub first_seen: u32,
    pub last_seen: u32,
}

/// Time window bucket
#[derive(Debug)]
pub struct TimeBucket {
    pub start_time: Instant,
    pub window_secs: u64,
    pub flows: HashMap<FlowKey, AggregatedFlow>,
}

impl TimeBucket {
    pub fn new(window_secs: u64) -> Self {
        Self {
            start_time: Instant::now(),
            window_secs,
            flows: HashMap::with_capacity(10000),
        }
    }

    /// Add a flow to the bucket
    pub fn add_flow(&mut self, flow: &ParsedFlow) {
        let key = FlowKey {
            src_ip: flow.src_ip,
            dst_ip: flow.dst_ip,
            src_port: flow.src_port,
            dst_port: flow.dst_port,
            protocol: flow.protocol,
            nas_id: flow.nas_id,
        };

        let entry = self
            .flows
            .entry(key.clone())
            .or_insert_with(|| AggregatedFlow {
                key: Some(key),
                first_seen: flow.timestamp,
                nas_id: flow.nas_id,
                ..Default::default()
            });

        entry.packets += flow.packets as u64;
        entry.bytes += flow.bytes as u64;
        entry.flow_count += 1;
        entry.last_seen = flow.timestamp;
    }

    /// Check if bucket should be flushed
    pub fn should_flush(&self) -> bool {
        self.start_time.elapsed() >= Duration::from_secs(self.window_secs)
    }

    /// Reset the bucket
    pub fn reset(&mut self) {
        self.flows.clear();
        self.start_time = Instant::now();
    }
}

/// Flow Aggregator with multiple time windows
pub struct FlowAggregator {
    bucket_1min: TimeBucket,
    bucket_5min: TimeBucket,
    bucket_realtime: HashMap<std::net::Ipv4Addr, (u64, u64)>, // exporter -> (bytes_in, bytes_out)
    realtime_start: std::time::Instant,
    output_tx: mpsc::Sender<AggregationResult>,
    cache_client: Option<Arc<crate::cache::CacheClient>>,
}

/// Result of an aggregation flush
#[derive(Debug)]
pub struct AggregationResult {
    pub window_type: WindowType,
    pub flows: Vec<AggregatedFlow>,
    pub unique_ips: usize,
    pub total_bytes: u64,
    pub total_packets: u64,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum WindowType {
    Realtime, // 2s window for Redis telemetry
    OneMinute,
    FiveMinute,
}

impl FlowAggregator {
    pub fn new(output_tx: mpsc::Sender<AggregationResult>) -> Self {
        Self::with_windows(output_tx, 60, 300, None)
    }

    pub fn with_windows(
        output_tx: mpsc::Sender<AggregationResult>,
        short_window_secs: u64,
        long_window_secs: u64,
        cache_client: Option<Arc<crate::cache::CacheClient>>,
    ) -> Self {
        let short = short_window_secs.clamp(15, 300);
        let long = long_window_secs.max(short);
        Self {
            bucket_1min: TimeBucket::new(short),
            bucket_5min: TimeBucket::new(long),
            bucket_realtime: HashMap::new(),
            realtime_start: std::time::Instant::now(),
            output_tx,
            cache_client,
        }
    }

    /// Process incoming flows
    pub async fn run(&mut self, mut flow_rx: mpsc::Receiver<Vec<ParsedFlow>>) {
        info!(
            "Flow aggregator started with {}s and {}s windows",
            self.bucket_1min.window_secs, self.bucket_5min.window_secs
        );

        // FIX: Menggunakan interval alih-alih membuat sleep future baru setiap iterasi loop
        let mut interval = tokio::time::interval(Duration::from_secs(1));

        loop {
            tokio::select! {
                Some(flows) = flow_rx.recv() => {
                    for flow in &flows {
                        self.bucket_1min.add_flow(flow);
                        self.bucket_5min.add_flow(flow);

                        // [REAL-TIME] Simple per-exporter aggregation
                        // Since NetFlow v5/v9 doesn't explicitly flag IN/OUT relative to the NAS
                        // in a generic way (it depends on interface direction),
                        // we treat all bytes seen as "Processed Traffic".
                        // For more precision, we'd need interface mapping.
                        let entry = self.bucket_realtime.entry(flow.exporter).or_insert((0, 0));
                        // Heuristic: If dst_ip is in a local subnet, it's IN.
                        // For now, we sum all as a baseline 'throughput'.
                        entry.0 += flow.bytes as u64;
                    }
                    debug!("Processed {} flows in aggregator", flows.len());
                }
                _ = interval.tick() => {
                    // Check for flush
                    if self.bucket_1min.should_flush() {
                        self.flush_bucket(WindowType::OneMinute).await;
                    }
                    if self.bucket_5min.should_flush() {
                        self.flush_bucket(WindowType::FiveMinute).await;
                    }

                    // [REAL-TIME] Flush every 2 seconds to Redis
                    if self.realtime_start.elapsed() >= Duration::from_secs(2) {
                        self.flush_realtime_telemetry().await;
                    }
                }
            }
        }
    }

    async fn flush_bucket(&mut self, window_type: WindowType) {
        let bucket = match window_type {
            WindowType::OneMinute => &mut self.bucket_1min,
            WindowType::FiveMinute => &mut self.bucket_5min,
            WindowType::Realtime => return, // Realtime is handled separately
        };

        let flows: Vec<AggregatedFlow> = bucket.flows.values().cloned().collect();
        let total_bytes: u64 = flows.iter().map(|f| f.bytes).sum();
        let total_packets: u64 = flows.iter().map(|f| f.packets).sum();
        let unique_ips = bucket.flows.len();

        // Skip sending if no data (reduces noise in logs)
        if unique_ips == 0 {
            debug!("Skipping {:?} flush: no flows in window", window_type);
            bucket.reset();
            return;
        }

        info!(
            "Flushing {:?} bucket: {} unique flows, {} bytes, {} packets",
            window_type, unique_ips, total_bytes, total_packets
        );

        let result = AggregationResult {
            window_type,
            flows,
            unique_ips,
            total_bytes,
            total_packets,
        };

        if self.output_tx.send(result).await.is_err() {
            // Only warn if we actually had data to send
            tracing::warn!("Failed to send aggregation result ({} flows)", unique_ips);
        }

        bucket.reset();
    }

    /// High-frequency telemetry push to Redis
    // [2026-05-16] engineer@sistem.id
    // CHANGE  : Optimized flush_realtime_telemetry to use concurrent lookup resolution and Redis Batch Pipelining.
    // REASON  : Minimize Redis round-trip latency, eliminate task spawn overhead, and drop CPU usage under heavy load.
    // IMPACT  : aggregator/mod.rs, NetflowAggregator::flush_realtime_telemetry
    // REF     : none
    async fn flush_realtime_telemetry(&mut self) {
        let elapsed = self.realtime_start.elapsed().as_secs_f64();
        if elapsed < 0.1 {
            return;
        }

        let cache: Arc<crate::cache::CacheClient> = match &self.cache_client {
            Some(c) => c.clone(),
            None => {
                self.bucket_realtime.clear();
                self.realtime_start = std::time::Instant::now();
                return;
            },
        };

        // 1. Gather all realtime metrics and build lookup keys
        let mut lookup_futures = Vec::new();
        let drained_items = self.bucket_realtime.drain().collect::<Vec<_>>();

        for (exporter, bytes) in drained_items {
            let bps = ((bytes.0 * 8) as f64 / elapsed) as u64;
            let exporter_ip = exporter.to_string();
            let lookup_keys = [
                format!("cniap:nas:lookup:ip:{}", exporter_ip),
                format!("nas:lookup:ip:{}", exporter_ip),
            ];
            let cache_clone = cache.clone();

            // [2026-05-31] Codex
            // CHANGE  : Resolve DB0 namespaced lookup first and retain legacy fallback.
            // REASON  : Flow attribution must survive the Redis namespace cutover.
            // IMPACT  : Rust realtime flow aggregation.
            // REF     : NAS-REDIS-CHANNEL-OWNERSHIP
            lookup_futures.push(async move {
                for lookup_key in lookup_keys {
                    if let Ok(Some(nas_id)) = cache_clone.get::<i32>(&lookup_key).await {
                        return Some((nas_id.to_string(), bps));
                    }
                    if let Ok(Some(nas_id)) = cache_clone.get::<String>(&lookup_key).await {
                        return Some((nas_id, bps));
                    }
                }
                None
            });
        }

        // 2. Resolve NAS IDs concurrently
        let resolved_nas = futures_util::future::join_all(lookup_futures).await;

        // 3. Batch HSET updates into a single pipeline
        let mut pipeline_updates = Vec::new();
        let observed_at = chrono::Utc::now().to_rfc3339();
        for (nas_id, bps) in resolved_nas.into_iter().flatten() {
            let flows_key = format!("cniap:nas:{{{}}}:flow", nas_id);
            pipeline_updates.push((
                flows_key.clone(),
                "traffic_out_bps".to_string(),
                bps.to_string(),
            ));
            pipeline_updates.push((flows_key, "last_seen".to_string(), observed_at.clone()));
        }

        // 4. Execute HSET pipeline asynchronously
        if !pipeline_updates.is_empty() {
            let cache_clone = cache.clone();
            tokio::spawn(async move {
                if let Err(e) = cache_clone.hset_pipeline(pipeline_updates).await {
                    tracing::error!("Failed to execute telemetry hset pipeline: {}", e);
                }
            });
        }

        self.realtime_start = std::time::Instant::now();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_flow(src: [u8; 4], dst: [u8; 4], proto: u8, bytes: u32, packets: u32) -> ParsedFlow {
        ParsedFlow {
            src_ip: Ipv4Addr::from(src),
            dst_ip: Ipv4Addr::from(dst),
            src_port: 12345,
            dst_port: 80,
            protocol: proto,
            bytes,
            packets,
            tcp_flags: 0,
            timestamp: 0,
            exporter: Ipv4Addr::UNSPECIFIED,
            nas_id: None,
        }
    }

    #[test]
    fn test_flow_aggregation() {
        let mut bucket = TimeBucket::new(30);

        let flow = ParsedFlow {
            src_ip: Ipv4Addr::new(192, 168, 1, 1),
            dst_ip: Ipv4Addr::new(10, 0, 0, 1),
            src_port: 12345,
            dst_port: 80,
            protocol: 6,
            packets: 100,
            bytes: 50000,
            tcp_flags: 0,
            timestamp: 1234567890,
            exporter: Ipv4Addr::new(192, 168, 1, 254),
            nas_id: None,
        };

        bucket.add_flow(&flow);
        bucket.add_flow(&flow);

        assert_eq!(bucket.flows.len(), 1);
        let agg = bucket.flows.values().next().unwrap();
        assert_eq!(agg.packets, 200);
        assert_eq!(agg.bytes, 100000);
        assert_eq!(agg.flow_count, 2);
    }

    #[test]
    fn test_different_flows_create_separate_keys() {
        let mut bucket = TimeBucket::new(60);
        let flow_a = make_flow([10, 0, 0, 1], [10, 0, 0, 2], 6, 1500, 1);
        let flow_b = make_flow([10, 0, 0, 3], [10, 0, 0, 4], 6, 500, 1);

        bucket.add_flow(&flow_a);
        bucket.add_flow(&flow_b);

        assert_eq!(
            bucket.flows.len(),
            2,
            "Different 5-tuples must produce different keys"
        );
    }

    #[test]
    fn test_same_key_accumulates_bytes_and_packets() {
        let mut bucket = TimeBucket::new(60);
        let flow = make_flow([192, 168, 1, 1], [8, 8, 8, 8], 17, 200, 5);

        for _ in 0..4 {
            bucket.add_flow(&flow);
        }

        let agg = bucket.flows.values().next().unwrap();
        assert_eq!(agg.bytes, 800, "bytes should accumulate across same key");
        assert_eq!(agg.packets, 20, "packets should accumulate across same key");
        assert_eq!(agg.flow_count, 4);
    }

    #[test]
    fn test_protocol_distinguishes_flow_key() {
        let mut bucket = TimeBucket::new(60);
        // TCP vs UDP with same addresses/ports → different keys
        let tcp_flow = make_flow([10, 1, 1, 1], [10, 2, 2, 2], 6, 100, 1);
        let udp_flow = make_flow([10, 1, 1, 1], [10, 2, 2, 2], 17, 100, 1);

        bucket.add_flow(&tcp_flow);
        bucket.add_flow(&udp_flow);

        assert_eq!(bucket.flows.len(), 2);
    }

    #[test]
    fn test_should_flush_fires_for_zero_window() {
        // A bucket with window_secs=0 should always return true after creation.
        let bucket = TimeBucket::new(0);
        // Wait a tick so elapsed() > 0.
        std::thread::sleep(std::time::Duration::from_millis(10));
        assert!(
            bucket.should_flush(),
            "0-second window should flush immediately"
        );
    }

    #[test]
    fn test_should_not_flush_fresh_bucket_large_window() {
        let bucket = TimeBucket::new(3600); // 1-hour window
        assert!(
            !bucket.should_flush(),
            "A fresh bucket with a 1-hour window must NOT flush immediately"
        );
    }

    #[test]
    fn test_reset_clears_flows_and_resets_timer() {
        let mut bucket = TimeBucket::new(60);
        let flow = make_flow([1, 2, 3, 4], [5, 6, 7, 8], 6, 100, 1);
        bucket.add_flow(&flow);
        assert_eq!(bucket.flows.len(), 1);

        bucket.reset();
        assert!(bucket.flows.is_empty(), "reset() must clear all flows");
    }

    #[test]
    fn test_first_seen_last_seen_timestamps() {
        let mut bucket = TimeBucket::new(60);
        let mut flow = make_flow([10, 0, 0, 1], [10, 0, 0, 2], 6, 100, 1);
        flow.timestamp = 1_000;
        bucket.add_flow(&flow);

        flow.timestamp = 2_000;
        bucket.add_flow(&flow);

        let agg = bucket.flows.values().next().unwrap();
        assert_eq!(
            agg.first_seen, 1_000,
            "first_seen must be earliest timestamp"
        );
        assert_eq!(
            agg.last_seen, 2_000,
            "last_seen must be updated to latest timestamp"
        );
    }

    #[test]
    fn test_flow_key_clone_and_partial_eq() {
        // [2026-05-16] engineer@sistem.id
        // CHANGE  : Added nas_id field to FlowKey initializer.
        // REASON  : Resolve compiler error in test target (FlowKey requires nas_id).
        // IMPACT  : Aggregator unit test
        // REF     : none
        let key = FlowKey {
            src_ip: Ipv4Addr::new(1, 2, 3, 4),
            dst_ip: Ipv4Addr::new(5, 6, 7, 8),
            src_port: 1234,
            dst_port: 5678,
            protocol: 6,
            nas_id: None,
        };
        let key2 = key.clone();
        assert_eq!(key, key2);
    }
}
