//! CNIAP Enterprise Engine Library
//!
//! High-performance data plane for NetFlow, sFlow, and flow aggregation.
//!
//! This lib.rs file enables the crate to be imported in integration tests
//! via `use cniap_engine::...` syntax.

pub mod aggregator;
pub mod analytics;
pub mod anomaly;
pub mod cache;
pub mod config;
pub mod db;
pub mod grpc;
pub mod ipfix;
pub mod metrics;
pub mod models;
pub mod nas_cache; // [2026-05-18] Local NAS IP→ID cache — eliminates per-flow Redis roundtrip
pub mod prediction;
pub mod queue;
pub mod security;
pub mod services;
pub mod sflow;
pub mod snmp; // [2026-05-12] Added ultra-optimized zero-copy native SNMP subsystem
pub mod utils;
pub mod websocket;

#[cfg(test)]
pub mod tests;
