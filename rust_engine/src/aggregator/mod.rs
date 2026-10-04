//! # Flow Aggregator
//!
//! Time-window based aggregation for flow data.
//! Supports 1-minute and 5-minute buckets.
//!
//! **Status**: Integrated with NetflowService and FlowWriter.
#![allow(dead_code)]

pub mod top_talkers;

use std::collections::HashMap;
use std::net::Ipv4Addr;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::mpsc;
use tracing::{debug, info};

use crate::aggregator::top_talkers::{TopTalkersMessage, TopTalkersTracker};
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
    // [2026-06-06] Codex
    // CHANGE  : Split add_flow into a fast path for existing keys (no clone)
    //           and a slow path for new keys (single clone for storage).
    // REASON  : The previous implementation cloned the FlowKey on every
    //           call, including the hot update path that already has the
    //           key in the map. With 5-tuples and per-flow counter writes
    //           this is the dominant allocation in the aggregator.
    // IMPACT  : Per-flow FlowKey allocation removed on the update path;
    //           new-entry path retains exactly one clone for storage.
    //           No public API or schema change.
    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
    pub fn add_flow(&mut self, flow: &ParsedFlow) {
        let key = FlowKey {
            src_ip: flow.src_ip,
            dst_ip: flow.dst_ip,
            src_port: flow.src_port,
            dst_port: flow.dst_port,
            protocol: flow.protocol,
            nas_id: flow.nas_id,
        };

        // Fast path: existing entry — no clone, just update.
        if let Some(entry) = self.flows.get_mut(&key) {
            entry.packets += flow.packets as u64;
            entry.bytes += flow.bytes;
            entry.flow_count += 1;
            entry.last_seen = flow.timestamp;
            return;
        }

        // Slow path: new entry — single clone is required to keep the
        // key in both the HashMap slot and the AggregatedFlow value.
        let agg = AggregatedFlow {
            key: Some(key.clone()),
            packets: flow.packets as u64,
            bytes: flow.bytes,
            flow_count: 1,
            nas_id: flow.nas_id,
            first_seen: flow.timestamp,
            last_seen: flow.timestamp,
        };
        self.flows.insert(key, agg);
    }

    /// Check if bucket should be flushed
    pub fn should_flush(&self) -> bool {
        self.start_time.elapsed() >= Duration::from_secs(self.window_secs)
    }

    /// Reset the bucket
    // [2026-06-06] Codex
    // CHANGE  : Replace the bucket map on reset so the next window starts
    //           with a fresh, pre-allocated HashMap (mirrors the previous
    //           capacity hint used in TimeBucket::new).
    // REASON  : reset() now follows std::mem::take in flush_bucket; clear()
    //           would keep the old allocation around. Replacing the map
    //           preserves the original with_capacity(10000) hint.
    // IMPACT  : No behavioural change; keeps the per-bucket capacity
    //           stable across windows.
    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
    pub fn reset(&mut self) {
        self.flows = HashMap::with_capacity(10000);
        self.start_time = Instant::now();
    }
}

/// Flow Aggregator with multiple time windows
// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Carry five-minute top-talker reports through the existing
//               aggregation result boundary.
// REASON      : The tracker module was not wired into any active aggregation
//               path, so `/flow/toptalkers` had a permanent empty-cache state.
// RISK        : The additive result field introduces a new Rust-to-FastAPI
//               telemetry payload and must remain backward compatible.
// MITIGATION  : Keep existing flow fields and windows unchanged; publish only
//               an optional report on the existing TELEMETRY JetStream stream.
// TESTING     : Aggregator contract regression, backend consumer regression,
//               cargo fmt, cargo test, clippy, pytest, Ruff, and mypy.
// APPROVAL    : Pending repository review.
// REF         : CNIAP-FLOW-TOPTALKER-INTEGRATION-2026-08-29
// ============================================================
pub struct FlowAggregator {
    bucket_1min: TimeBucket,
    bucket_5min: TimeBucket,
    // [2026-06-06] Codex
    // CHANGE  : Carry nas_id alongside the byte counter on the realtime bucket.
    // REASON  : Previously the realtime flush always did a Redis lookup per
    //           exporter to resolve nas_id. Carrying nas_id through the
    //           aggregation lets known exporters skip the Redis round-trip.
    // IMPACT  : Realtime telemetry Redis lookups fall to O(unknown exporters)
    //           instead of O(exporters). No contract or schema change.
    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
    bucket_realtime: HashMap<std::net::Ipv4Addr, (Option<i32>, u64, u64)>, // exporter -> (nas_id, in_bytes, out_bytes)
    realtime_start: std::time::Instant,
    output_tx: mpsc::Sender<AggregationResult>,
    cache_client: Option<Arc<crate::cache::CacheClient>>,
    top_talkers: TopTalkersTracker,
    collector: String,
}

/// Result of an aggregation flush
#[derive(Debug)]
pub struct AggregationResult {
    pub window_type: WindowType,
    pub flows: Vec<AggregatedFlow>,
    pub unique_ips: usize,
    pub total_bytes: u64,
    pub total_packets: u64,
    pub window_secs: u64,
    pub top_talkers: Option<TopTalkersMessage>,
}

// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Expose the raw flow-record count from an aggregated result.
// REASON      : `flows.len()` counts unique aggregation keys, not the number
//               of flow records represented by those keys.
// RISK        : Using the unique-key count understates the published flow rate
//               whenever several records share a five-tuple.
// MITIGATION  : Sum each `AggregatedFlow.flow_count` at the existing result
//               boundary without changing the persisted flow representation.
// TESTING     : Aggregator repeated-key regression, cargo test, fmt, and clippy.
// APPROVAL    : Pending repository review.
// REF         : CNIAP-FLOW-STATS-RATE-2026-08-29
// ============================================================
impl AggregationResult {
    pub fn total_flow_count(&self) -> u64 {
        self.flows
            .iter()
            .map(|flow| u64::from(flow.flow_count))
            .sum()
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum WindowType {
    Realtime, // 2s window for Redis telemetry
    OneMinute,
    FiveMinute,
}

const TOP_TALKERS_LIMIT: usize = 100;

/// Shared DB-writer queue: keep only a small backlog of full-window results.
/// send().await applies backpressure; admitted results are not discarded.
pub fn aggregation_channel() -> (
    mpsc::Sender<AggregationResult>,
    mpsc::Receiver<AggregationResult>,
) {
    mpsc::channel(8)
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
        Self::with_source_windows(
            output_tx,
            short_window_secs,
            long_window_secs,
            cache_client,
            "unknown",
        )
    }

    // ============================================================
    // CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    // ============================================================
    // [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE      : Preserve collector identity and actual window duration in
    //               each aggregation result.
    // REASON      : NetFlow, IPFIX, and sFlow each own an aggregator, while the
    //               existing shared Redis read model needs source-aware merging;
    //               the previous publisher also hard-coded a five-minute rate.
    // RISK        : New metadata crosses the Rust-to-FastAPI telemetry contract.
    // MITIGATION  : Keep `with_windows` as a backward-compatible unknown-source
    //               constructor and use additive fields with stable defaults.
    // TESTING     : Aggregator metadata regression, backend merge regression,
    //               cargo test, fmt, and clippy.
    // APPROVAL    : Pending repository review.
    // REF         : CNIAP-FLOW-TOPTALKER-INTEGRATION-2026-08-29
    // ============================================================
    pub fn with_source_windows(
        output_tx: mpsc::Sender<AggregationResult>,
        short_window_secs: u64,
        long_window_secs: u64,
        cache_client: Option<Arc<crate::cache::CacheClient>>,
        collector: impl Into<String>,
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
            top_talkers: TopTalkersTracker::new(TOP_TALKERS_LIMIT),
            collector: collector.into(),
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
                flows = flow_rx.recv() => {
                    match flows {
                        Some(flows) => {
                            for flow in &flows {
                                self.record_flow(flow);
                            }
                            debug!("Processed {} flows in aggregator", flows.len());
                        }
                        None => {
                            // The collector has stopped. Preserve pending window data,
                            // then release the task and its retained aggregation state.
                            self.flush_bucket(WindowType::OneMinute).await;
                            self.flush_bucket(WindowType::FiveMinute).await;
                            self.flush_realtime_telemetry().await;
                            break;
                        }
                    }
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

    fn record_flow(&mut self, flow: &ParsedFlow) {
        self.bucket_1min.add_flow(flow);
        self.bucket_5min.add_flow(flow);
        self.top_talkers
            .update(flow.src_ip, flow.bytes, flow.packets as u64);

        // [REAL-TIME] Simple per-exporter aggregation
        // Since NetFlow v5/v9 doesn't explicitly flag IN/OUT relative to the NAS
        // in a generic way (it depends on interface direction),
        // we treat all bytes seen as "Processed Traffic".
        // For more precision, we'd need interface mapping.
        //
        // Carry nas_id from the ParsedFlow when available so the
        // realtime flush can skip Redis lookups for known exporters.
        let entry = self
            .bucket_realtime
            .entry(flow.exporter)
            .or_insert((flow.nas_id, 0, 0));
        if entry.0.is_none() && flow.nas_id.is_some() {
            entry.0 = flow.nas_id;
        }

        let is_private = |ip: &std::net::Ipv4Addr| {
            let o = ip.octets();
            o[0] == 10 || (o[0] == 172 && (o[1] & 0xF0) == 16) || (o[0] == 192 && o[1] == 168)
        };

        let src_private = is_private(&flow.src_ip);
        let dst_private = is_private(&flow.dst_ip);
        let bytes = flow.bytes;

        if src_private && !dst_private {
            entry.2 += bytes; // outbound
        } else if dst_private && !src_private {
            entry.1 += bytes; // inbound
        } else {
            // Ambiguous/private-to-private/public-to-public: preserve total as outbound.
            entry.2 += bytes;
        }
    }

    async fn flush_bucket(&mut self, window_type: WindowType) {
        let bucket = match window_type {
            WindowType::OneMinute => &mut self.bucket_1min,
            WindowType::FiveMinute => &mut self.bucket_5min,
            WindowType::Realtime => return, // Realtime is handled separately
        };
        let window_secs = bucket.window_secs;

        // [2026-06-06] Codex
        // CHANGE  : Drain bucket.flows on flush instead of cloning every value.
        // REASON  : The bucket is reset immediately after flush, so the values
        //           can be moved out of the HashMap without an extra clone.
        // IMPACT  : Per-flush FlowKey/aggregation allocation removed; the
        //           bucket is rebuilt with a fresh HashMap on the next reset.
        //           No public API or schema change.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
        let unique_ips = bucket.flows.len();
        let mut flows: Vec<AggregatedFlow> = Vec::with_capacity(unique_ips);
        let total_bytes: u64;
        let total_packets: u64;
        {
            let drained: HashMap<FlowKey, AggregatedFlow> = std::mem::take(&mut bucket.flows);
            total_bytes = drained.values().map(|f| f.bytes).sum();
            total_packets = drained.values().map(|f| f.packets).sum();
            flows.extend(drained.into_values());
        }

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

        let top_talkers = if window_type == WindowType::FiveMinute {
            let total_unique_ips = self.top_talkers.unique_ips();
            let talkers = self.top_talkers.get_top();
            self.top_talkers.reset();
            Some(TopTalkersMessage {
                timestamp: chrono::Utc::now(),
                window_seconds: u32::try_from(window_secs).unwrap_or(u32::MAX),
                talkers,
                total_unique_ips,
                collector: self.collector.clone(),
            })
        } else {
            None
        };

        let result = AggregationResult {
            window_type,
            flows,
            unique_ips,
            total_bytes,
            total_packets,
            window_secs,
            top_talkers,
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

        // 1. Gather all realtime metrics and partition by known/unknown exporters.
        // Known exporters (nas_id already on the bucket entry) skip the Redis
        // round-trip entirely; unknown exporters fall back to the legacy
        // DB0-namespaced lookup, then legacy prefix.
        let mut known: Vec<(String, u64, u64)> = Vec::new();
        let mut unknown: Vec<(std::net::Ipv4Addr, u64, u64)> = Vec::new();
        let drained_items = self.bucket_realtime.drain().collect::<Vec<_>>();

        for (exporter, (nas_id, in_bytes, out_bytes)) in drained_items {
            let in_bps = ((in_bytes * 8) as f64 / elapsed) as u64;
            let out_bps = ((out_bytes * 8) as f64 / elapsed) as u64;
            match nas_id {
                Some(id) => known.push((id.to_string(), in_bps, out_bps)),
                None => unknown.push((exporter, in_bps, out_bps)),
            }
        }

        let mut lookup_futures = Vec::new();
        for (exporter, in_bps, out_bps) in unknown {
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
                        return Some((nas_id.to_string(), in_bps, out_bps));
                    }
                    if let Ok(Some(nas_id)) = cache_clone.get::<String>(&lookup_key).await {
                        return Some((nas_id, in_bps, out_bps));
                    }
                }
                None
            });
        }

        // 2. Resolve unknown NAS IDs concurrently and merge with known set.
        // in_bps/out_bps are already carried into each lookup future; the merge
        // just concatenates the resolved (id, in_bps, out_bps) pairs with the known set.
        let resolved_nas = futures_util::future::join_all(lookup_futures).await;
        let mut resolved: Vec<(String, u64, u64)> = known;
        resolved.extend(resolved_nas.into_iter().flatten());

        // 3. Batch HSET updates into a single pipeline
        let mut pipeline_updates = Vec::new();
        let mut flow_keys: Vec<String> = Vec::new();
        let observed_at = chrono::Utc::now().to_rfc3339();
        for (nas_id, in_bps, out_bps) in resolved.into_iter() {
            let flows_key = format!("cniap:nas:{}:flow", nas_id);
            if !flow_keys.contains(&flows_key) {
                flow_keys.push(flows_key.clone());
            }
            pipeline_updates.push((
                flows_key.clone(),
                "traffic_in_bps".to_string(),
                in_bps.to_string(),
            ));
            pipeline_updates.push((
                flows_key.clone(),
                "traffic_out_bps".to_string(),
                out_bps.to_string(),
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
                for key in flow_keys {
                    if let Err(e) = cache_clone.expire(&key, 300).await {
                        tracing::warn!("Failed to set TTL on flow key {}: {}", key, e);
                    }
                }
            });
        }

        self.realtime_start = std::time::Instant::now();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn slow_writer_bounds_queued_windows_and_preserves_accepted_counters() {
        let (output_tx, mut output_rx) = aggregation_channel();
        let mut aggregator = FlowAggregator::with_windows(output_tx.clone(), 300, 900, None);
        for _ in 0..8 {
            for address in 1..=50_000u32 {
                let flow = make_flow(
                    Ipv4Addr::from(address).octets(),
                    [198, 51, 100, 1],
                    6,
                    42,
                    7,
                );
                aggregator.bucket_1min.add_flow(&flow);
            }
            aggregator.flush_bucket(WindowType::OneMinute).await;
        }
        assert_eq!(
            output_tx.capacity(),
            0,
            "large window backlog must be bounded"
        );

        let flow = make_flow([192, 0, 2, 1], [198, 51, 100, 1], 6, 42, 7);
        aggregator.bucket_1min.add_flow(&flow);
        let producer = tokio::spawn(async move {
            aggregator.flush_bucket(WindowType::OneMinute).await;
        });
        tokio::task::yield_now().await;
        assert!(
            !producer.is_finished(),
            "producer must wait for the slow writer"
        );
        let mut records = 0;
        let mut bytes = 0;
        let mut packets = 0;
        for _ in 0..9 {
            let result = tokio::time::timeout(Duration::from_secs(5), output_rx.recv())
                .await
                .unwrap()
                .unwrap();
            records += result.total_flow_count();
            bytes += result.total_bytes;
            packets += result.total_packets;
        }
        producer.await.unwrap();
        assert_eq!(records, 400_001);
        assert_eq!(bytes, records * 42);
        assert_eq!(packets, records * 7);
    }

    #[tokio::test]
    async fn closed_input_flushes_remaining_windows_and_stops() {
        let (output_tx, mut output_rx) = mpsc::channel(8);
        let (input_tx, input_rx) = mpsc::channel(1);
        let mut aggregator = FlowAggregator::with_windows(output_tx, 300, 900, None);
        input_tx
            .send(vec![make_flow([192, 0, 2, 1], [198, 51, 100, 1], 6, 42, 7)])
            .await
            .unwrap();
        drop(input_tx);

        tokio::time::timeout(Duration::from_secs(1), aggregator.run(input_rx))
            .await
            .expect("closed collector must not leave an immortal aggregation task");
        let short = output_rx.recv().await.unwrap();
        let long = output_rx.recv().await.unwrap();
        assert_eq!(short.window_type, WindowType::OneMinute);
        assert_eq!(long.window_type, WindowType::FiveMinute);
        for result in [short, long] {
            assert_eq!(result.total_bytes, 42);
            assert_eq!(result.total_packets, 7);
            assert_eq!(result.total_flow_count(), 1);
        }
        assert!(aggregator.bucket_1min.flows.is_empty());
        assert!(aggregator.bucket_5min.flows.is_empty());
        assert!(aggregator.top_talkers.get_top().is_empty());
    }

    fn make_flow(src: [u8; 4], dst: [u8; 4], proto: u8, bytes: u64, packets: u32) -> ParsedFlow {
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

    // ============================================================
    // CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    // ============================================================
    // [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE      : Verify five-minute aggregation emits the top-talker payload
    //               consumed by the FastAPI flow analytics endpoint.
    // REASON      : The top-talker tracker existed as an isolated module, but no
    //               aggregation result exposed its report to the NATS publisher.
    // RISK        : A malformed report would leave the legacy NetFlow Browser
    //               empty or publish a field-incompatible payload.
    // MITIGATION  : Keep the report additive and assert source IP, counters,
    //               rank, window, and reset behavior at the aggregation boundary.
    // TESTING     : This regression test must fail before the integration is wired;
    //               cargo fmt, cargo test, and clippy remain required.
    // APPROVAL    : Pending repository review.
    // REF         : CNIAP-FLOW-TOPTALKER-INTEGRATION-2026-08-29
    // ============================================================
    #[tokio::test]
    async fn five_minute_flush_emits_top_talkers_report() {
        let (tx, mut rx) = mpsc::channel(1);
        let mut aggregator = FlowAggregator::with_windows(tx, 15, 15, None);
        let flow = make_flow([192, 0, 2, 10], [198, 51, 100, 20], 6, 4_000, 40);

        aggregator.record_flow(&flow);
        aggregator.flush_bucket(WindowType::FiveMinute).await;

        let result = rx
            .recv()
            .await
            .expect("aggregation result should be emitted");
        let report = result
            .top_talkers
            .expect("five-minute result should include top talkers");
        let talker = report
            .talkers
            .first()
            .expect("source flow should produce one top talker");

        assert_eq!(report.window_seconds, 15);
        assert_eq!(talker.ip, Ipv4Addr::new(192, 0, 2, 10));
        assert_eq!(talker.bytes, 4_000);
        assert_eq!(talker.packets, 40);
        assert_eq!(talker.flows, 1);
        assert_eq!(talker.rank, 1);
        assert!(aggregator.top_talkers.get_top().is_empty());
    }

    // ============================================================
    // CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    // ============================================================
    // [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE      : Verify flow-rate inputs count repeated records, not only
    //               unique aggregation keys.
    // REASON      : The flow-stat publisher must report the actual records in a
    //               window even when multiple records share one five-tuple.
    // RISK        : A regression would make normal traffic appear idle after
    //               aggregation collapses repeated keys.
    // MITIGATION  : Assert the result retains one aggregate with flow_count=2
    //               and exposes the corresponding raw-record total.
    // TESTING     : This regression test must fail before the count helper exists;
    //               cargo test, fmt, and clippy remain required.
    // APPROVAL    : Pending repository review.
    // REF         : CNIAP-FLOW-STATS-RATE-2026-08-29
    // ============================================================
    #[tokio::test]
    async fn aggregation_result_counts_repeated_records_for_rate() {
        let (tx, mut rx) = mpsc::channel(1);
        let mut aggregator = FlowAggregator::with_windows(tx, 15, 15, None);
        let flow = make_flow([192, 0, 2, 10], [198, 51, 100, 20], 6, 4_000, 40);

        aggregator.record_flow(&flow);
        aggregator.record_flow(&flow);
        aggregator.flush_bucket(WindowType::OneMinute).await;

        let result = rx
            .recv()
            .await
            .expect("aggregation result should be emitted");

        assert_eq!(result.flows.len(), 1);
        assert_eq!(result.flows[0].flow_count, 2);
        assert_eq!(result.total_flow_count(), 2);
    }

    // ============================================================
    // CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    // ============================================================
    // [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE      : Verify aggregation results carry their actual window and
    //               collector identity into the top-talker contract.
    // REASON      : Runtime collectors can use different configured windows;
    //               a hard-coded five-minute label misstates rates and makes
    //               reports from multiple collectors overwrite one another.
    // RISK        : The additive metadata must remain compatible with callers
    //               using the legacy `with_windows` constructor.
    // MITIGATION  : Preserve the legacy constructor as an `unknown` source and
    //               assert the explicit source path and actual duration here.
    // TESTING     : This regression test must fail before metadata is carried;
    //               cargo test, fmt, and clippy remain required.
    // APPROVAL    : Pending repository review.
    // REF         : CNIAP-FLOW-TOPTALKER-INTEGRATION-2026-08-29
    // ============================================================
    #[tokio::test]
    async fn aggregation_result_carries_window_and_collector_metadata() {
        let (tx, mut rx) = mpsc::channel(1);
        let mut aggregator = FlowAggregator::with_source_windows(tx, 15, 900, None, "sflow");
        let flow = make_flow([192, 0, 2, 10], [198, 51, 100, 20], 6, 4_000, 40);

        aggregator.record_flow(&flow);
        aggregator.flush_bucket(WindowType::FiveMinute).await;

        let result = rx
            .recv()
            .await
            .expect("aggregation result should be emitted");
        let report = result
            .top_talkers
            .expect("five-minute result should include top talkers");

        assert_eq!(result.window_secs, 900);
        assert_eq!(report.window_seconds, 900);
        assert_eq!(report.collector, "sflow");
    }
}
