// [DATE: 2026-05-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Created asynchronous ICMP Pinger service inside Rust Engine.
// REASON  : Centralize NAS/Router latency monitoring natively within Rust using tokio command-based concurrent pinging, writing results directly to Redis and TimescaleDB, and broadcasting updates via WebSocket.
// IMPACT  : rust_engine/src/services/pinger.rs, rust_engine/src/services/mod.rs, rust_engine/src/main.rs
// REF     : none

use crate::cache::CacheClient;
use crate::websocket::{WebSocketHub, broadcast_nas_status_change};
use log::{error, info, warn};
use sqlx::PgPool;
use std::sync::Arc;
use std::time::Duration;
use tokio::process::Command;
use tokio::time::interval;

#[derive(Clone)]
struct PingTarget {
    id: i32,
    ip: String,
    short_name: String,
}

/// Spawns the async ICMP pinger service.
pub fn spawn_icmp_pinger(
    db_pool: Option<PgPool>,
    cache_client: Option<Arc<CacheClient>>,
    websocket_hub: Arc<WebSocketHub>,
    interval_secs: u64,
) {
    info!(
        "[pinger] Starting Native Rust ICMP Pinger Service (Interval: {}s)",
        interval_secs
    );

    tokio::spawn(async move {
        let mut ticker = interval(Duration::from_secs(interval_secs));

        loop {
            ticker.tick().await;

            // 1. Fetch monitored, active NAS devices from database
            let targets = match &db_pool {
                Some(pool) => {
                    #[derive(sqlx::FromRow)]
                    struct NasPingRow {
                        id: i32,
                        nasname: String,
                        shortname: Option<String>,
                    }

                    match sqlx::query_as::<_, NasPingRow>(
                        "SELECT id, nasname, shortname FROM nas WHERE (is_deleted = false OR is_deleted IS NULL) AND is_enabled = true"
                    )
                    .fetch_all(pool)
                    .await
                    {
                        Ok(rows) => {
                            rows.into_iter().map(|r| PingTarget {
                                id: r.id,
                                ip: r.nasname,
                                short_name: r.shortname.unwrap_or_else(|| "Unknown".to_string()),
                            }).collect::<Vec<PingTarget>>()
                        }
                        Err(e) => {
                            error!("[pinger] Failed to query NAS targets from database: {}", e);
                            Vec::new()
                        }
                    }
                },
                None => {
                    warn!("[pinger] Database pool not available, skipping ping cycle");
                    Vec::new()
                },
            };

            if targets.is_empty() {
                continue;
            }

            // 2. Perform concurrent pings for all targets
            let mut futures = Vec::new();
            for target in targets {
                let db_clone = db_pool.clone();
                let cache_clone = cache_client.clone();
                let hub_clone = websocket_hub.clone();

                futures.push(tokio::spawn(async move {
                    ping_single_target(target, db_clone, cache_clone, hub_clone).await;
                }));
            }

            let _ = futures_util::future::join_all(futures).await;
        }
    });
}

/// Pings a single target NAS device asynchronously.
async fn ping_single_target(
    target: PingTarget,
    db_pool: Option<PgPool>,
    cache_client: Option<Arc<CacheClient>>,
    websocket_hub: Arc<WebSocketHub>,
) {
    // [2026-05-26] Codex
    // CHANGE  : Add -n to ping args and replace elapsed-time fallback with safe warning fallback.
    // REASON  : Bypasses DNS lookup delay and prevents process/thread scheduling overhead from being reported as network latency.
    // IMPACT  : Accurate NAS ICMP latency tracking.
    // REF     : NAS-ICMP-LATENCY-SOURCE-OF-TRUTH
    let output = Command::new("ping")
        .args(&["-n", "-c", "1", "-W", "1", &target.ip])
        .output()
        .await;

    let mut latency_ms = None;
    let mut is_online = false;

    if let Ok(out) = output {
        if out.status.success() {
            is_online = true;
            let stdout = String::from_utf8_lossy(&out.stdout);
            // Search for "time=" substring in ping output to extract round-trip duration
            for line in stdout.lines() {
                if line.contains("time=") {
                    if let Some(pos) = line.find("time=") {
                        let time_part = &line[pos + 5..];
                        let val_str: String = time_part
                            .chars()
                            .take_while(|c| c.is_ascii_digit() || *c == '.')
                            .collect();
                        if let Ok(val) = val_str.parse::<f64>() {
                            latency_ms = Some(val);
                        }
                    }
                }
            }
            if latency_ms.is_none() {
                log::warn!("[pinger] Failed to parse latency from ping output: {:?}", stdout);
                latency_ms = Some(0.0);
            }
        }
    }

    let lat_val = latency_ms.unwrap_or(0.0);
    // [DATE: 2026-05-26] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Change debug! to info! for pinger.
    // REASON  : Expose NAS ping updates in standard logs for active monitoring.
    // IMPACT  : rust_engine service logs.
    // REF     : none
    info!(
        "[pinger] NAS target {} ({}): online={}, latency={:.2}ms",
        target.short_name, target.ip, is_online, lat_val
    );

    // 3. Set latency and status values directly to Redis cache
    if let Some(cache) = &cache_client {
        // Write to nas:status:{shortname}
        let status_str = if is_online { "online" } else { "offline" };
        let latency_str = format!("{:.2}", lat_val);

        let _ = cache
            .hset(
                &format!("nas:status:{}", target.short_name),
                "status",
                status_str,
            )
            .await;
        let _ = cache
            .hset(
                &format!("nas:status:{}", target.short_name),
                "latency",
                &latency_str,
            )
            .await;

        // Write/Update telemetry:nas:{id}:state JSON
        let redis_key = format!("telemetry:nas:{}:state", target.id);
        let mut state_map =
            if let Ok(Some(existing_val)) = cache.get::<serde_json::Value>(&redis_key).await {
                existing_val.as_object().cloned().unwrap_or_default()
            } else {
                serde_json::Map::new()
            };

        state_map.insert(
            "status".to_string(),
            serde_json::Value::String(status_str.to_string()),
        );
        // [2026-05-25] Codex
        // CHANGE  : Persist ICMP RTT under a dedicated `icmp_latency_ms` key while keeping the legacy mirror.
        // REASON  : Prevent SNMP telemetry from becoming the source of truth for UI latency; ICMP remains the stable lightweight source.
        // IMPACT  : Rust pinger Redis state contract, NAS overlay consumers.
        // REF     : NAS-ICMP-LATENCY-SOURCE-OF-TRUTH
        // [2026-05-26] Codex
        // CHANGE  : Stop overwriting the shared telemetry `last_seen` field from the ping path.
        // REASON  : `last_seen` is reserved for SNMP telemetry freshness; ping timestamps are already available via WebSocket event timestamp.
        // IMPACT  : Rust pinger Redis state and NAS telemetry overlay stability.
        // REF     : NAS-ICMP-LATENCY-SOURCE-OF-TRUTH
        state_map.insert("icmp_latency_ms".to_string(), serde_json::json!(lat_val));
        state_map.insert("latency_ms".to_string(), serde_json::json!(lat_val));

        // Ensure other fields are populated to avoid null warnings on the client UI
        if !state_map.contains_key("cpu_percent") {
            state_map.insert("cpu_percent".to_string(), serde_json::json!(0.0));
        }
        if !state_map.contains_key("memory_percent") {
            state_map.insert("memory_percent".to_string(), serde_json::json!(0.0));
        }
        if !state_map.contains_key("storage_percent") {
            state_map.insert("storage_percent".to_string(), serde_json::json!(0.0));
        }
        if !state_map.contains_key("cpu_temperature") {
            state_map.insert("cpu_temperature".to_string(), serde_json::json!(0));
        }
        if !state_map.contains_key("uptime_seconds") {
            state_map.insert("uptime_seconds".to_string(), serde_json::json!(0));
        }
        if !state_map.contains_key("traffic_in_bps") {
            state_map.insert("traffic_in_bps".to_string(), serde_json::json!(0));
        }
        if !state_map.contains_key("traffic_out_bps") {
            state_map.insert("traffic_out_bps".to_string(), serde_json::json!(0));
        }
        if !state_map.contains_key("active_sessions") {
            state_map.insert("active_sessions".to_string(), serde_json::json!(0));
        }

        // [DATE: 2026-05-26] [randyhartonosetiawan23@mhs.politala.ac.id]
        // CHANGE  : Log Redis SETEX telemetry write result.
        // REASON  : Uncover why telemetry:nas:{}:state keys are missing in Redis.
        // IMPACT  : rust_engine logs and Redis telemetry operations.
        // REF     : none
        match cache.set(&redis_key, &state_map, 900).await {
            Ok(_) => {
                info!("[pinger] Successfully updated telemetry key {} in Redis", redis_key);
            }
            Err(e) => {
                error!("[pinger] Failed to set telemetry key {} in Redis: {:?}", redis_key, e);
            }
        }

        // Broadcast telemetry changes directly to Next.js clients via WebSocket
        let traffic_in = state_map
            .get("traffic_in_bps")
            .and_then(|v| v.as_i64())
            .unwrap_or(0);
        let traffic_out = state_map
            .get("traffic_out_bps")
            .and_then(|v| v.as_i64())
            .unwrap_or(0);
        let cpu = state_map
            .get("cpu_percent")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0);
        let mem = state_map
            .get("memory_percent")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0);
        let active_sess = state_map
            .get("active_sessions")
            .and_then(|v| v.as_i64())
            .unwrap_or(0) as i32;
        let interfaces = state_map.get("interfaces").cloned();
        let uptime = state_map
            .get("uptime_seconds")
            .and_then(|v| v.as_i64())
            .unwrap_or(0);

        broadcast_nas_status_change(
            &websocket_hub,
            target.id,
            &target.ip,
            &target.short_name,
            status_str,
            traffic_in,
            traffic_out,
            cpu,
            mem,
            active_sess,
            lat_val,
            interfaces,
            uptime,
        );
    }

    // 4. Update TimescaleDB device_status table
    if let Some(pool) = &db_pool {
        let res = sqlx::query(
            r#"
            INSERT INTO device_status (nas_id, is_online, latency_ms, updated_at)
            VALUES ($1, $2, $3, NOW())
            ON CONFLICT (nas_id) DO UPDATE
            SET is_online = EXCLUDED.is_online,
                latency_ms = EXCLUDED.latency_ms,
                updated_at = EXCLUDED.updated_at;
            "#,
        )
        .bind(target.id)
        .bind(is_online)
        .bind(lat_val as f32)
        .execute(pool)
        .await;

        if let Err(e) = res {
            error!(
                "[pinger] Failed to update device_status database table for nas_id {}: {}",
                target.id, e
            );
        }
    }
}
