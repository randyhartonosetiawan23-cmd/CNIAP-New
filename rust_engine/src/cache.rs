//! Redis cache module for Rust Engine
//!
//! Responsibilities:
//!   - High-performance session cache
//!   - MAC address lookups
//!   - Flow metadata storage

#![allow(dead_code)]

use anyhow::{Context, Result};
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
    pub fn new(url: &str) -> Result<Self> {
        let client = Client::open(url).context("Failed to create Redis client")?;

        info!("[cache] Connected to Redis");
        Ok(Self { client })
    }

    /// Set a value in cache with TTL
    pub async fn set<T: Serialize>(&self, key: &str, value: &T, ttl_secs: usize) -> Result<()> {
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
    pub async fn get<T: for<'de> Deserialize<'de>>(&self, key: &str) -> Result<Option<T>> {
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
    pub async fn del(&self, key: &str) -> Result<()> {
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
    pub async fn contains_key(&self, key: &str) -> Result<bool> {
        let mut conn = self
            .client
            .get_multiplexed_async_connection()
            .await
            .context("Failed to get connection")?;

        let exists: bool = redis::cmd("EXISTS")
            .arg(key)
            .query_async(&mut conn)
            .await
            .context("Failed to check existence")?;

        Ok(exists)
    }
}
