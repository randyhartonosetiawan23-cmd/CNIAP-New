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

// [2026-06-03] Codex
// CHANGE  : Centralize retry policy for short-lived Redis writes that can be blipped
//           by transient connection pool churn on the Rust side or TLS re-handshakes.
// REASON  : Before this commit, every cache call returned the first I/O error. The pinger
//           emitted one ERROR log per failed ICMP state persist and dropped the update
//           even when the connection recovered a few hundred milliseconds later.
// IMPACT  : cache.rs set, del, hset, hset_pipeline, expire. Transient errors are now
//           absorbed with exponential backoff + jitter; logs only the terminal failure.
// REF     : CNIAP-RECOVERY-PLAN, ZERO-TRUST-HARDENING
/// Retry an async closure with exponential backoff + jitter.
/// Falls back silently on transient errors; only logs the terminal failure.
async fn retry_transient<F, Fut, T, E>(mut f: F) -> Result<T, anyhow::Error>
where
    F: FnMut() -> Fut,
    Fut: std::future::Future<Output = Result<T, E>>,
    E: std::fmt::Display,
{
    let max_retries = 3u32;
    let base_ms = 50u64;
    let max_ms = 500u64;

    for attempt in 0..=max_retries {
        match f().await {
            Ok(v) => return Ok(v),
            Err(e) if attempt < max_retries => {
                let backoff = base_ms.saturating_mul(1u64 << attempt).min(max_ms);
                // simple jitter: 0-50% of backoff
                let jitter = backoff / 2;
                // Simple pseudo-random jitter using system clock nanos
                let nanos = std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .unwrap_or_default()
                    .subsec_nanos() as u64;
                let delay = backoff + (nanos % jitter.max(1));
                tokio::time::sleep(Duration::from_millis(delay)).await;
                log::warn!(
                    "[cache] transient error (attempt {}/{}): {}; retrying in {}ms",
                    attempt + 1,
                    max_retries,
                    e,
                    delay
                );
            },
            Err(e) => {
                log::error!(
                    "[cache] terminal error after {} attempts: {}",
                    max_retries + 1,
                    e
                );
                return Err(anyhow::anyhow!("{}", e));
            },
        }
    }
    unreachable!()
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
                    // [2026-06-03] Codex
                    // CHANGE  : Drop the `#insecure` fragment so redis-rs performs full peer verification against the bundled CA.
                    // REASON  : The previous fallback was susceptible to MITM because Rust never validated the Redis server certificate even though mTLS material was present.
                    // IMPACT  : cache.rs CacheClient::new. Redis TLS connections now fail closed when the server cert cannot be verified by ca.crt.
                    // REF     : CNIAP-RECOVERY-PLAN, ZERO-TRUST-HARDENING
                    info!(
                        "[cache] Initializing Redis Client with Mutual TLS (mTLS) and verified peer certificate"
                    );
                    let tls_certs = redis::TlsCertificates {
                        root_cert: Some(ca),
                        client_tls: Some(redis::ClientTlsConfig {
                            client_cert: crt,
                            client_key: key,
                        }),
                    };
                    let final_url = url.split('#').next().unwrap_or(url).to_string();
                    Client::build_with_tls(final_url.as_str(), tls_certs)
                        .context("Failed to build Redis client with TLS")?
                },
                _ => {
                    // [2026-06-03] Codex
                    // CHANGE  : Refuse to start when mTLS material is missing instead of silently downgrading to insecure TLS.
                    // REASON  : Falling back to a TLS connection without peer verification would silently reintroduce a MITM vector in any future deployment that loses the cert volume.
                    // IMPACT  : cache.rs CacheClient::new returns an error during startup; operators must restore the cert volume before the service can come up.
                    // REF     : CNIAP-RECOVERY-PLAN, ZERO-TRUST-HARDENING
                    return Err(anyhow::anyhow!(
                        "Redis mTLS certificates not found at /app/certs/redis; refusing to start with insecure TLS"
                    ));
                },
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
        let serialized = serde_json::to_string(value).context("Failed to serialize value")?;
        let key = key.to_string();

        retry_transient(|| async {
            let mut conn = self.get_conn().await?;
            let _: () = redis::cmd("SETEX")
                .arg(&key)
                .arg(ttl_secs)
                .arg(&serialized)
                .query_async(&mut conn)
                .await
                .context("Failed to set value")?;
            Ok::<_, anyhow::Error>(())
        })
        .await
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
        let key = key.to_string();
        retry_transient(|| async {
            let mut conn = self.get_conn().await?;
            let _: () = redis::cmd("DEL")
                .arg(&key)
                .query_async(&mut conn)
                .await
                .context("Failed to delete key")?;
            Ok::<_, anyhow::Error>(())
        })
        .await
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
        let key = key.to_string();
        let field = field.to_string();
        let value = value.to_string();
        retry_transient(|| async {
            let mut conn = self.get_conn().await?;
            let _: () = redis::cmd("HSET")
                .arg(&key)
                .arg(&field)
                .arg(&value)
                .query_async(&mut conn)
                .await
                .context("Failed to HSET")?;
            Ok::<_, anyhow::Error>(())
        })
        .await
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
        retry_transient(|| async {
            let mut conn = self.get_conn().await?;
            let mut pipe = redis::pipe();
            for (key, field, value) in &updates {
                pipe.hset(key, field, value);
            }
            let _: () = pipe
                .query_async(&mut conn)
                .await
                .context("Failed to execute HSET pipeline")?;
            Ok::<_, anyhow::Error>(())
        })
        .await
    }

    /// Set a TTL on an existing Redis key.
    // [2026-06-01] Codex
    // CHANGE  : Add explicit expiry support for hash-based NAS interface snapshots.
    // REASON  : Canonical interface hashes must age out like the rest of the Rust-owned NAS channel state.
    // IMPACT  : cache.rs and NAS interface snapshot lifecycle.
    // REF     : docs/architecture/inter_service_contracts.md
    pub async fn expire(&self, key: &str, ttl_secs: i64) -> anyhow::Result<()> {
        let key = key.to_string();
        retry_transient(|| async {
            let mut conn = self.get_conn().await?;
            let _: () = redis::cmd("EXPIRE")
                .arg(&key)
                .arg(ttl_secs)
                .query_async(&mut conn)
                .await
                .context("Failed to EXPIRE key")?;
            Ok::<_, anyhow::Error>(())
        })
        .await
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
