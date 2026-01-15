//! # Flow Aggregator
//!
//! Time-window based aggregation for flow data.
//! Supports 1-minute and 5-minute buckets.
//!
//! **Status**: Reserved for future integration with NetflowService
#![allow(dead_code)]

use std::collections::HashMap;
use std::net::Ipv4Addr;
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
}

/// Aggregated flow statistics
#[derive(Debug, Clone, Default)]
pub struct AggregatedFlow {
    pub key: Option<FlowKey>,
    pub packets: u64,
    pub bytes: u64,
    pub flow_count: u32,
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
        };

        let entry = self
            .flows
            .entry(key.clone())
            .or_insert_with(|| AggregatedFlow {
                key: Some(key),
                first_seen: flow.timestamp,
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
    output_tx: mpsc::Sender<AggregationResult>,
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

#[derive(Debug, Clone, Copy)]
pub enum WindowType {
    OneMinute,
    FiveMinute,
}

impl FlowAggregator {
    pub fn new(output_tx: mpsc::Sender<AggregationResult>) -> Self {
        Self {
            bucket_1min: TimeBucket::new(60),
            bucket_5min: TimeBucket::new(300),
            output_tx,
        }
    }

    /// Process incoming flows
    pub async fn run(&mut self, mut flow_rx: mpsc::Receiver<Vec<ParsedFlow>>) {
        info!("Flow aggregator started");

        loop {
            tokio::select! {
                Some(flows) = flow_rx.recv() => {
                    for flow in &flows {
                        self.bucket_1min.add_flow(flow);
                        self.bucket_5min.add_flow(flow);
                    }
                    debug!("Processed {} flows", flows.len());
                }
                _ = tokio::time::sleep(Duration::from_secs(1)) => {
                    // Check for flush
                    if self.bucket_1min.should_flush() {
                        self.flush_bucket(WindowType::OneMinute).await;
                    }
                    if self.bucket_5min.should_flush() {
                        self.flush_bucket(WindowType::FiveMinute).await;
                    }
                }
            }
        }
    }

    async fn flush_bucket(&mut self, window_type: WindowType) {
        let bucket = match window_type {
            WindowType::OneMinute => &mut self.bucket_1min,
            WindowType::FiveMinute => &mut self.bucket_5min,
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
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_flow_aggregation() {
        let mut bucket = TimeBucket::new(60);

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
        };

        bucket.add_flow(&flow);
        bucket.add_flow(&flow);

        assert_eq!(bucket.flows.len(), 1);
        let agg = bucket.flows.values().next().unwrap();
        assert_eq!(agg.packets, 200);
        assert_eq!(agg.bytes, 100000);
        assert_eq!(agg.flow_count, 2);
    }
}
