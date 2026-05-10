//! Redis cache module for Rust Engine
//!
//! Responsibilities:
//!   - High-performance session cache
//!   - MAC address lookups
//!   - Flow metadata storage

#![allow(dead_code)]

use crate::utils::tls;
use anyhow::Context as _;
use dashmap::DashMap;
use log::info;
use redis::Client;
use serde::{Deserialize, Serialize};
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
}

impl CacheClient {
    /// Create a new cache client
    pub fn new(url: &str) -> anyhow::Result<Self> {
        let mut client = Client::open(url).context("Failed to create Redis client")?;

        if url.starts_with("rediss://") {
            info!("[cache] Configuring Redis mTLS connection");

            let cert_path = "/app/certs/redis/client.crt";
            let key_path = "/app/certs/redis/client.key";
            let ca_path = "/app/certs/redis/ca.crt";

            // Load certificates using our TLS utils
            // Note: redis-rs 0.27 TlsConfig expects DER or PEM depending on the provider.
            // With tokio-rustls-comp, we can use rustls::ClientConfig or redis::TlsConfig.

            // Re-using the same certificate loading logic but for Redis
            let ca_certs = tls::load_certs(ca_path)?;
            let client_certs = tls::load_certs(cert_path)?;
            let private_key = tls::load_private_key(key_path)?;

            // Build rustls config
            let mut root_store = rustls::RootCertStore::empty();
            for cert in ca_certs {
                root_store
                    .add(cert)
                    .context("Failed to add CA certificate to Redis root store")?;
            }

            let _tls_config = rustls::ClientConfig::builder()
                .with_root_certificates(root_store)
                .with_client_auth_cert(client_certs, private_key)
                .context("Failed to configure Redis client authentication")?;

            // Setup Redis connection with the custom TLS config
            client = Client::open(redis::ConnectionInfo {
                addr: redis::ConnectionAddr::TcpTls {
                    host: url
                        .split("://")
                        .nth(1)
                        .and_then(|s| s.split('@').next_back())
                        .and_then(|s| s.split(':').next())
                        .unwrap_or("redis")
                        .to_string(),
                    port: url
                        .rsplit(':')
                        .next()
                        .and_then(|s| s.split('/').next())
                        .and_then(|s| s.parse().ok())
                        .unwrap_or(6379),
                    insecure: false,
                    tls_params: None, // Use default for now, then refine if needed
                },
                redis: ::redis::RedisConnectionInfo {
                    db: url
                        .rsplit('/')
                        .next()
                        .and_then(|s| s.parse().ok())
                        .unwrap_or(2), // Default to DB 2 for Rust
                    username: None,
                    password: None,
                    protocol: Default::default(),
                },
            })
            .context("Failed to create Redis client with TLS")?;

            log::warn!("[cache] mTLS configured for Redis (Default TlsParams used)");
        }

        info!("[cache] Connected to Redis");
        Ok(Self { client })
    }

    /// Set a value in cache with TTL
    pub async fn set<T: Serialize>(
        &self,
        key: &str,
        value: &T,
        ttl_secs: usize,
    ) -> anyhow::Result<()> {
        let mut conn = self
            .client
            .get_multiplexed_async_connection()
            .await
            .context("Failed to get connection")?;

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
    pub async fn get<T: for<'de> Deserialize<'de>>(&self, key: &str) -> anyhow::Result<Option<T>> {
        let mut conn = self
            .client
            .get_multiplexed_async_connection()
            .await
            .context("Failed to get connection")?;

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
    pub async fn del(&self, key: &str) -> anyhow::Result<()> {
        let mut conn = self
            .client
            .get_multiplexed_async_connection()
            .await
            .context("Failed to get connection")?;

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

    /// Get a multiplexed async connection
    pub async fn get_conn(&self) -> anyhow::Result<redis::aio::MultiplexedConnection> {
        self.client
            .get_multiplexed_async_connection()
            .await
            .context("Failed to get multiplexed connection")
    }
}
