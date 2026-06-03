//! Redis cache module for Rust Engine
//!
//! Responsibilities:
//!   - High-performance session cache
//!   - MAC address lookups
//!   - Flow metadata storage

// [2026-05-15] AI-ASSISTANT
// CHANGE  : Replaced manual rustls config with official redis::tls::TlsCertificates API
// REASON  : redis-rs 0.28.2 does not expose TlsParams publicly; the correct API is
//           redis::tls::{TlsCertificates, ClientTlsConfig, inner_build_with_tls}
// IMPACT  : cache.rs, CacheClient::new - mTLS now correctly passes cert+key+CA PEM bytes
// REF     : redis-rs 0.28.2 src/tls.rs

#![allow(dead_code)]

use anyhow::Context as _;
use dashmap::DashMap;
use log::info;
use redis::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, Instant};

/// In-memory High-Performance Cache (L1)
pub struct LocalCache<K, V> {
    map: Arc<DashMap<K, (V, Instant)>>,
    ttl: Duration,
}

impl<K, V> LocalCache<K, V>
where
    K: std::cmp::Eq + std::hash::Hash + Clone,
    V: Clone,
{
    pub fn new(ttl_secs: u64) -> Self {
        Self {
            map: Arc::new(DashMap::new()),
            ttl: Duration::from_secs(ttl_secs),
        }
    }

    pub fn insert(&self, key: K, value: V) {
        self.map.insert(key, (value, Instant::now()));
    }

    pub fn get(&self, key: &K) -> Option<V> {
        let ttl = self.ttl;
        if let Some(entry) = self.map.get(key) {
            let (val, created) = entry.value();
            if created.elapsed() < ttl {
                crate::metrics::inc_cache_hit();
                return Some(val.clone());
            }
        }
        crate::metrics::inc_cache_miss();
        None
    }

    pub fn cleanup(&self) {
        let ttl = self.ttl;
        self.map
            .retain(|_: &K, (_, created): &mut (V, Instant)| created.elapsed() < ttl);
    }

    /// Get the current size of the cache
    pub fn len(&self) -> usize {
        self.map.len()
    }

    /// Check if cache is empty
    pub fn is_empty(&self) -> bool {
        self.map.is_empty()
    }
}

/// Redis cache client
pub struct CacheClient {
    client: Client,
    connection: redis::aio::ConnectionManager,
}

impl CacheClient {
    // 2026-05-26 / CacheClient initialization async / Establish MultiplexedConnection at startup / Avoid TLS handshake overhead per query / none
    pub async fn new(url: &str) -> anyhow::Result<Self> {
        let client = if url.starts_with("rediss://") {
            let ca_path = "/app/certs/redis/ca.crt";
            let cert_path = "/app/certs/redis/client.crt";
            let key_path = "/app/certs/redis/client.key";

            let ca_cert = std::fs::read(ca_path);
            let client_cert = std::fs::read(cert_path);
            let client_key = std::fs::read(key_path);

            match (ca_cert, client_cert, client_key) {
                (Ok(ca), Ok(crt), Ok(key)) => {
                    info!("[cache] Initializing Redis Client with Mutual TLS (mTLS) + Insecure Peer Verification");
                    let tls_certs = redis::TlsCertificates {
                        root_cert: Some(ca),
                        client_tls: Some(redis::ClientTlsConfig {
                            client_cert: crt,
                            client_key: key,
                        }),
                    };
                    let final_url = if !url.contains("#insecure") {
                        format!("{}#insecure", url)
                    } else {
                        url.to_string()
                    };
                    Client::build_with_tls(final_url.as_str(), tls_certs).context("Failed to build Redis client with TLS")?
                }
                _ => {
                    info!("[cache] mTLS certificates not found or unreadable. Falling back to Insecure TLS.");
                    let final_url = if !url.contains("#insecure") {
                        format!("{}#insecure", url)
                    } else {
                        url.to_string()
                    };
                    Client::open(final_url.as_str()).context("Failed to open insecure Redis client")?
                }
            }
        } else {
            Client::open(url).context("Failed to open plain Redis client")?
        };

        // [2026-06-02] Codex
        // CHANGE  : Use redis-rs ConnectionManager for the shared cache connection.
        // REASON  : A cloned MultiplexedConnection does not recover shared SNMP and pinger state writes after an I/O disconnect.
        // IMPACT  : Shared Redis commands reconnect automatically; dedicated NAS refresh connections keep their existing retry loop.
        // REF     : docs/architecture/inter_service_contracts.md
        info!("[cache] Establishing reconnecting shared connection...");
        let connection = client
            .get_connection_manager()
            .await
            .context("Failed to get reconnecting connection during CacheClient initialization")?;

        info!("[cache] Connected to Redis successfully");
        Ok(Self { client, connection })
    }

    /// Set a value in cache with TTL
    // [DATE: 2026-05-26] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Use get_conn() helper.
    // REASON  : Centralize Redis connection acquisition and logging.
    // IMPACT  : cache.rs, CacheClient::set.
    // REF     : none
    pub async fn set<T: Serialize>(
        &self,
        key: &str,
        value: &T,
        ttl_secs: usize,
    ) -> anyhow::Result<()> {
        let mut conn = self.get_conn().await?;

        let serialized = serde_json::to_string(value).context("Failed to serialize value")?;

        let _: () = redis::cmd("SETEX")
            .arg(key)
            .arg(ttl_secs)
            .arg(serialized)
            .query_async(&mut conn)
            .await
            .context("Failed to set value")?;

        Ok(())
    }

    /// Get a value from cache
    // [DATE: 2026-05-26] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Use get_conn() helper.
    // REASON  : Centralize Redis connection acquisition and logging.
    // IMPACT  : cache.rs, CacheClient::get.
    // REF     : none
    pub async fn get<T: for<'de> Deserialize<'de>>(&self, key: &str) -> anyhow::Result<Option<T>> {
        let mut conn = self.get_conn().await?;

        let value: Option<String> = redis::cmd("GET")
            .arg(key)
            .query_async(&mut conn)
            .await
            .context("Failed to get value")?;

        match value {
            Some(s) => {
                crate::metrics::inc_cache_hit();
                let deserialized =
                    serde_json::from_str(&s).context("Failed to deserialize value")?;
                Ok(Some(deserialized))
            },
            None => {
                crate::metrics::inc_cache_miss();
                Ok(None)
            },
        }
    }

    /// Delete a key from cache (renamed from delete to avoid conflicts)
    #[allow(dead_code)]
    // [DATE: 2026-05-26] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Use get_conn() helper.
    // REASON  : Centralize Redis connection acquisition and logging.
    // IMPACT  : cache.rs, CacheClient::del.
    // REF     : none
    pub async fn del(&self, key: &str) -> anyhow::Result<()> {
        let mut conn = self.get_conn().await?;

        let _: () = redis::cmd("DEL")
            .arg(key)
            .query_async(&mut conn)
            .await
            .context("Failed to delete key")?;

        Ok(())
    }

    /// Check if key exists (renamed from exists to avoid conflicts)
    #[allow(dead_code)]
    pub async fn contains_key(&self, key: &str) -> anyhow::Result<bool> {
        let mut conn = self.get_conn().await?;

        let exists: bool = redis::cmd("EXISTS")
            .arg(key)
            .query_async(&mut conn)
            .await
            .context("Failed to check existence")?;

        Ok(exists)
    }

    /// Update a hash field
    pub async fn hset(&self, key: &str, field: &str, value: &str) -> anyhow::Result<()> {
        let mut conn = self.get_conn().await?;

        let _: () = redis::cmd("HSET")
            .arg(key)
            .arg(field)
            .arg(value)
            .query_async(&mut conn)
            .await
            .context("Failed to HSET")?;

        Ok(())
    }

    /// Get a hash field
    pub async fn hget(&self, key: &str, field: &str) -> anyhow::Result<Option<String>> {
        let mut conn = self.get_conn().await?;

        let val: Option<String> = redis::cmd("HGET")
            .arg(key)
            .arg(field)
            .query_async(&mut conn)
            .await
            .context("Failed to HGET")?;

        Ok(val)
    }

    /// Get all fields for a Redis hash.
    // [2026-06-01] Codex
    // CHANGE  : Add hash bulk reads for canonical NAS interface snapshots.
    // REASON  : The SNMP asset overlay must consume the new per-interface hash without reintroducing legacy JSON keys.
    // IMPACT  : cache.rs and Rust NAS interface snapshot reads.
    // REF     : docs/architecture/inter_service_contracts.md
    pub async fn hgetall(&self, key: &str) -> anyhow::Result<HashMap<String, String>> {
        let mut conn = self.get_conn().await?;

        let values: HashMap<String, String> = redis::cmd("HGETALL")
            .arg(key)
            .query_async(&mut conn)
            .await
            .context("Failed to HGETALL")?;

        Ok(values)
    }

    /// Increment a hash field atomically
    pub async fn hincrby(&self, key: &str, field: &str, delta: i64) -> anyhow::Result<i64> {
        let mut conn = self.get_conn().await?;

        let new_val: i64 = redis::cmd("HINCRBY")
            .arg(key)
            .arg(field)
            .arg(delta)
            .query_async(&mut conn)
            .await
            .context("Failed to HINCRBY")?;

        Ok(new_val)
    }

    /// Update multiple hash fields using Redis Pipeline (Batch Optimization)
    // [2026-05-16] engineer@sistem.id
    // CHANGE  : Added hset_pipeline batch execution support.
    // REASON  : Minimize TCP round-trip latency and CPU context switches for high-frequency real-time updates.
    // IMPACT  : cache.rs, CacheClient::hset_pipeline
    // REF     : none
    pub async fn hset_pipeline(
        &self,
        updates: Vec<(String, String, String)>,
    ) -> anyhow::Result<()> {
        if updates.is_empty() {
            return Ok(());
        }
        let mut conn = self.get_conn().await?;
        let mut pipe = redis::pipe();
        for (key, field, value) in updates {
            pipe.hset(key, field, value);
        }
        let _: () = pipe
            .query_async(&mut conn)
            .await
            .context("Failed to execute HSET pipeline")?;
        Ok(())
    }

    /// Set a TTL on an existing Redis key.
    // [2026-06-01] Codex
    // CHANGE  : Add explicit expiry support for hash-based NAS interface snapshots.
    // REASON  : Canonical interface hashes must age out like the rest of the Rust-owned NAS channel state.
    // IMPACT  : cache.rs and NAS interface snapshot lifecycle.
    // REF     : docs/architecture/inter_service_contracts.md
    pub async fn expire(&self, key: &str, ttl_secs: i64) -> anyhow::Result<()> {
        let mut conn = self.get_conn().await?;

        let _: () = redis::cmd("EXPIRE")
            .arg(key)
            .arg(ttl_secs)
            .query_async(&mut conn)
            .await
            .context("Failed to EXPIRE key")?;

        Ok(())
    }

    /// Get a reconnecting async connection manager clone.
    pub async fn get_conn(&self) -> anyhow::Result<redis::aio::ConnectionManager> {
        Ok(self.connection.clone())
    }

    /// Get a dedicated multiplexed connection for long-running maintenance tasks.
    pub async fn get_dedicated_conn(&self) -> anyhow::Result<redis::aio::MultiplexedConnection> {
        self.client
            .get_multiplexed_async_connection()
            .await
            .context("Failed to get dedicated Redis connection")
    }
}
