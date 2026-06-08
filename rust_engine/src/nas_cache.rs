//! # NAS IP → ID Local Cache
//!
//! [2026-05-18] engineer@sistem.id
//! CHANGE  : New module implementing a local in-process NAS IP lookup cache.
//! REASON  : With the current architecture, every NetFlow packet triggers a Redis GET
//!           for NAS ID resolution. At 1 NAS: ~19.500 Redis GET/min. At 10 NAS:
//!           ~195.000 Redis GET/min = 3.250 GET/sec → Redis and CPU saturation.
//! IMPACT  : NetflowService, FlowAggregator — eliminates per-flow network roundtrip.
//!           Cost: 1 atomic DashMap read per flow (nanoseconds) vs 1 Redis GET (microseconds).
//!           Refresh: 1 Redis SCAN every 60 seconds total — independent of flow volume.
//! REF     : none
//!
//! ## Scaling Characteristics
//!
//! | NAS Count | Old (Redis/min) | New (Redis/min) | CPU Impact |
//! |-----------|----------------|-----------------|------------|
//! | 1         | 19.500         | 1               | -99.99%    |
//! | 10        | 195.000        | 1               | -99.99%    |
//! | 100       | 1.950.000      | 1               | -99.99%    |
//!
//! ## Usage
//!
//! ```ignore
//! let nas_cache = NasIpCache::new(cache_client.clone());
//! nas_cache.start_refresh_task(); // Spawn background 60s refresh
//!
//! // In hot path — zero network, nanosecond lookup:
//! let nas_id = nas_cache.lookup("10.10.10.1");
//! ```

use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::Arc;
use std::time::Duration;

use dashmap::DashMap;
use tracing::{debug, info, warn};

use crate::cache::CacheClient;

/// Local in-process NAS IP → NAS ID lookup cache.
///
/// Thread-safe via DashMap. Zero network I/O on lookup path.
/// Background task refreshes from Redis every 60 seconds.
pub struct NasIpCache {
    // [2026-06-06] Codex
    // CHANGE  : Store NAS IP as IpAddr instead of String to remove the
    //           per-packet to_string() allocation in lookup_addr.
    // REASON  : lookup_addr is on the per-flow hot path; serialising an
    //           IpAddr on every call was the dominant allocation. Storing
    //           IpAddr natively allows a single DashMap read with no
    //           intermediate allocation.
    // IMPACT  : lookup_addr is allocation-free; the refresh task still
    //           builds IP strings when reading from Redis (one allocation
    //           per 60s window instead of per flow).
    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
    /// ip → nas_id mapping (DashMap = lock-free concurrent reads)
    map: Arc<DashMap<IpAddr, i32>>,
    /// Shared Redis client for background refresh
    redis: Arc<CacheClient>,
    /// Refresh interval in seconds
    refresh_interval_secs: u64,
}

impl NasIpCache {
    /// Create a new NasIpCache.
    ///
    /// Call `start_refresh_task()` after creation to begin background refresh.
    pub fn new(redis: Arc<CacheClient>) -> Self {
        Self {
            map: Arc::new(DashMap::with_capacity(64)), // Pre-allocate for up to 64 NAS
            redis,
            refresh_interval_secs: 120,
        }
    }

    /// Wrap in Arc for sharing across tasks.
    pub fn into_arc(self) -> Arc<Self> {
        Arc::new(self)
    }

    /// Look up NAS ID for a given exporter IP.
    ///
    /// Cost: one DashMap read — O(1), no allocation, no network.
    /// Returns None if the IP is not a known NAS exporter.
    // [2026-06-06] Codex
    // CHANGE  : Keep lookup as a thin shim that parses the string to IpAddr
    //           and delegates to lookup_addr. Net flow code now uses
    //           lookup_addr directly to avoid the to_string() allocation.
    // IMPACT  : No behaviour change for string callers; allocation cost
    //           moves to lookup_addr's caller (a one-time IpAddr::from_str
    //           parse instead of a per-packet format!+insert).
    // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
    #[allow(dead_code)]
    pub fn lookup(&self, ip: &str) -> Option<i32> {
        match ip.parse::<IpAddr>() {
            Ok(addr) => self.lookup_addr(&addr),
            Err(_) => None,
        }
    }

    /// Look up NAS ID for a given IpAddr.
    ///
    /// Allocation-free: the DashMap lookup is keyed directly on IpAddr.
    pub fn lookup_addr(&self, addr: &IpAddr) -> Option<i32> {
        self.map.get(addr).map(|v| *v)
    }

    /// Spawn a background tokio task that refreshes the cache from Redis every N seconds.
    ///
    /// This is the ONLY place where Redis is called for NAS lookups.
    pub fn start_refresh_task(self: &Arc<Self>) {
        let cache_ref = Arc::clone(self);

        tokio::spawn(async move {
            // [2026-05-18] engineer@sistem.id
            // CHANGE  : Background refresh loop — single Redis SCAN every 60s.
            // REASON  : Replaces per-flow Redis GET. Scales to any number of NAS devices.
            // IMPACT  : Reduces Redis calls from O(flows) to O(1) per interval.
            // REF     : none
            info!(
                "[nas_cache] Background refresh task started (interval={}s)",
                cache_ref.refresh_interval_secs
            );

            // [2026-06-04] Codex
            // CHANGE  : Use the reconnecting Redis ConnectionManager for NAS cache refresh.
            // REASON  : DEV Redis logs showed TLS unexpected EOF events when the refresh loop opened short-lived dedicated connections every interval.
            // IMPACT  : NAS cache refresh reuses the managed Redis path while keeping local lookup semantics unchanged.
            // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-04
            let mut refresh_conn = match cache_ref.redis.get_conn().await {
                Ok(conn) => Some(conn),
                Err(e) => {
                    warn!("[nas_cache] Redis refresh connection unavailable: {}", e);
                    None
                },
            };

            if let Some(conn) = refresh_conn.as_mut() {
                // Do an immediate first refresh so the cache is warm before first flow arrives
                if !cache_ref.refresh_from_redis(conn).await {
                    refresh_conn = None;
                }
            }

            let mut interval =
                tokio::time::interval(Duration::from_secs(cache_ref.refresh_interval_secs));
            interval.tick().await; // consume the first immediate tick (already refreshed above)

            loop {
                interval.tick().await;
                if refresh_conn.is_none() {
                    refresh_conn = match cache_ref.redis.get_conn().await {
                        Ok(conn) => Some(conn),
                        Err(e) => {
                            warn!("[nas_cache] Redis refresh connection unavailable: {}", e);
                            None
                        },
                    };
                }

                if let Some(conn) = refresh_conn.as_mut() {
                    if !cache_ref.refresh_from_redis(conn).await {
                        refresh_conn = None;
                    }
                }
            }
        });
    }

    /// Scan Redis for all `nas:lookup:ip:*` keys and populate the local map.
    ///
    /// Uses SCAN (non-blocking, cursor-based) instead of KEYS to avoid Redis latency spikes.
    async fn refresh_from_redis(&self, conn: &mut redis::aio::ConnectionManager) -> bool {
        // [2026-05-31] Codex
        // CHANGE  : Load cluster-ready lookups first and retain legacy prefix fallback.
        // REASON  : DB0 namespace migration must not break exporter attribution during cutover.
        // IMPACT  : NetFlow NAS attribution cache refresh.
        // REF     : NAS-REDIS-CHANNEL-OWNERSHIP
        let patterns = ["cniap:nas:lookup:ip:*", "nas:lookup:ip:*"];
        // [2026-06-06] Codex
        // CHANGE  : Build the refresh staging map with IpAddr keys.
        // REASON  : Final storage is DashMap<IpAddr, i32>; the staging map
        //           mirrors the same key type to avoid an extra parse.
        // IMPACT  : One-time allocation per 60s refresh window only.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
        let mut new_map: HashMap<IpAddr, i32> = HashMap::with_capacity(64);

        // [2026-06-05] Codex
        // CHANGE  : Prefer the canonical NAS lookup IP set before falling back to SCAN.
        // REASON  : DEV Redis DB0 has a large shared keyspace, and repeated pattern SCANs timed out even when only a few NAS lookup keys existed.
        // IMPACT  : Normal refresh reads cniap:nas:lookup:ips plus direct lookup GETs; SCAN remains as a compatibility fallback.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-05
        let indexed_ips: Vec<String> = match redis::cmd("SMEMBERS")
            .arg("cniap:nas:lookup:ips")
            .query_async(conn)
            .await
        {
            Ok(value) => value,
            Err(e) => {
                warn!(
                    "[nas_cache] NAS lookup index unavailable, falling back to SCAN: {}",
                    e
                );
                Vec::new()
            },
        };

        if !indexed_ips.is_empty() {
            for ip in indexed_ips {
                let key = format!("cniap:nas:lookup:ip:{}", ip);
                let id_str: Option<String> =
                    match redis::cmd("GET").arg(&key).query_async(conn).await {
                        Ok(value) => value,
                        Err(_) => continue,
                    };

                if let Some(value) = id_str {
                    let nas_id = value
                        .parse::<i32>()
                        .ok()
                        .or_else(|| serde_json::from_str::<i32>(&value).ok());
                    if let Some(nas_id) = nas_id {
                        // Parse the IP once during the 60s refresh window so
                        // the hot path stays allocation-free.
                        if let Ok(addr) = ip.parse::<IpAddr>() {
                            new_map.insert(addr, nas_id);
                        }
                    }
                }
            }

            if !new_map.is_empty() {
                let found = new_map.len();
                self.map.retain(|ip, _| new_map.contains_key(ip));
                for (ip, id) in new_map {
                    self.map.insert(ip, id);
                }
                info!("[nas_cache] Refreshed: {} NAS IP→ID mappings loaded", found);
                return true;
            }
        }

        // [2026-06-01] Codex
        // CHANGE  : Prefer the cluster-safe namespace and soften Redis refresh fan-out.
        // REASON  : The shared multiplexed Redis connection also carries SNMP and ICMP state writes; scanning both namespaces every 60s was adding avoidable pressure.
        // IMPACT  : NAS cache refresh performs less SCAN/GET work and leaves more room for canonical state writes.
        // REF     : NAS-REDIS-CHANNEL-OWNERSHIP
        for pattern in patterns {
            let mut cursor: u64 = 0;
            loop {
                // [2026-06-04] Codex
                // CHANGE  : Raise NAS lookup SCAN count from 50 to 1000.
                // REASON  : DEV Redis DB0 had ~48k keys and zero NAS lookup keys, so low-count pattern scans required hundreds of round trips and timed out during refresh.
                // IMPACT  : NAS cache refresh completes with fewer Redis round trips; lookup key contract and cached values are unchanged.
                // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-04
                let (next_cursor, keys): (u64, Vec<String>) = match redis::cmd("SCAN")
                    .arg(cursor)
                    .arg("MATCH")
                    .arg(pattern)
                    .arg("COUNT")
                    .arg(1000)
                    .query_async(conn)
                    .await
                {
                    Ok(r) => r,
                    Err(e) => {
                        warn!("[nas_cache] SCAN error for pattern {}: {}", pattern, e);
                        return false;
                    },
                };

                for key in &keys {
                    let ip = key
                        .strip_prefix("cniap:nas:lookup:ip:")
                        .or_else(|| key.strip_prefix("nas:lookup:ip:"));
                    let Some(ip) = ip else { continue };
                    let id_str: Option<String> =
                        match redis::cmd("GET").arg(key).query_async(conn).await {
                            Ok(value) => value,
                            Err(_) => continue,
                        };

                    if let Some(value) = id_str {
                        let nas_id = value
                            .parse::<i32>()
                            .ok()
                            .or_else(|| serde_json::from_str::<i32>(&value).ok());
                        if let Some(nas_id) = nas_id {
                            if let Ok(addr) = ip.parse::<IpAddr>() {
                                new_map.entry(addr).or_insert(nas_id);
                            }
                        }
                    }
                }

                cursor = next_cursor;
                if cursor == 0 {
                    break;
                }
            }

            if pattern == "cniap:nas:lookup:ip:*" && !new_map.is_empty() {
                break;
            }
        }

        let found = new_map.len();
        self.map.retain(|ip, _| new_map.contains_key(ip));
        for (ip, id) in new_map {
            self.map.insert(ip, id);
        }

        if found > 0 {
            info!("[nas_cache] Refreshed: {} NAS IP→ID mappings loaded", found);
        } else {
            debug!("[nas_cache] Refresh complete: no NAS IP mappings found in Redis");
        }

        true
    }
}
