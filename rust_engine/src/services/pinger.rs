// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Capture ICMP transition state before successful database persistence.
// REASON      : Reading the map after replacing its prior value suppresses NATS state-change events.
// RISK        : Previously suppressed transitions will now reach the existing outage pipeline;
//               the database schema and NATS message contract are unchanged.
// MITIGATION  : Restore /tmp/cniap-pinger.rs.pre-transition-fix-20260921.
// TESTING     : Focused regression test, cargo fmt, and relevant cargo clippy are required.
// APPROVAL    : User authorized this source edit; merge and deployment are not authorized.
// REF         : NAS-ICMP-TRANSITION-2026-09-21
// ============================================================

// [DATE: 2026-05-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Created asynchronous ICMP Pinger service inside Rust Engine.
// REASON  : Centralize NAS/Router latency monitoring natively within Rust using tokio command-based concurrent pinging, writing results directly to Redis and TimescaleDB.
// IMPACT  : rust_engine/src/services/pinger.rs, rust_engine/src/services/mod.rs, rust_engine/src/main.rs
// REF     : none

use crate::cache::{CacheClient, LocalCache};
use crate::queue::NatsClient;
use dashmap::DashMap;
use futures_util::stream::{self, StreamExt};
use log::{debug, error, info, warn};
use sqlx::PgPool;
use std::sync::{Arc, OnceLock};
use std::time::{Duration, Instant};
use tokio::process::Command;
use tokio::time::interval;

const DB_STATUS_HEARTBEAT: Duration = Duration::from_secs(300);

#[derive(Clone)]
struct PingTarget {
    id: i32,
    ip: String,
    short_name: String,
}

#[derive(Clone, Copy)]
struct PersistedPingState {
    is_online: bool,
    persisted_at: Instant,
}

static PING_TARGET_CACHE: OnceLock<LocalCache<String, Vec<PingTarget>>> = OnceLock::new();

fn get_ping_target_cache() -> &'static LocalCache<String, Vec<PingTarget>> {
    PING_TARGET_CACHE.get_or_init(|| LocalCache::new(300))
}

fn capture_transition(
    previous_ping_state: Option<PersistedPingState>,
    is_online: bool,
) -> (Option<bool>, bool) {
    let previous_state = previous_ping_state.map(|state| state.is_online);
    let is_transition = previous_state
        .map(|state| state != is_online)
        .unwrap_or(true);
    (previous_state, is_transition)
}

/// Spawns the async ICMP pinger service.
pub fn spawn_icmp_pinger(
    db_pool: Option<PgPool>,
    cache_client: Option<Arc<CacheClient>>,
    nats_client: Option<NatsClient>,
    interval_secs: u64,
    max_concurrent_targets: usize,
) {
    // [2026-05-31] Codex
    // CHANGE  : Bound concurrent ping subprocesses, isolate Redis ICMP state, and debounce DB writes.
    // REASON  : A full unbounded ping fan-out and shared telemetry JSON merge caused process bursts,
    //           avoidable Redis reads, SNMP state races, and one database write per NAS per cycle.
    // IMPACT  : Rust ICMP resource use, Redis NAS contract, and device_status write volume.
    // REF     : NAS-RESOURCE-OPTIMIZATION
    info!(
        "[pinger] Starting bounded Rust ICMP pinger (interval={}s, max_concurrent={})",
        interval_secs, max_concurrent_targets
    );

    tokio::spawn(async move {
        let mut ticker = interval(Duration::from_secs(interval_secs));
        let persisted_state = Arc::new(DashMap::<i32, PersistedPingState>::new());
        let icmp_ttl_secs = interval_secs.saturating_mul(3).max(90) as usize;
        // [2026-06-06] Codex
        // CHANGE  : Stagger the first ICMP pinger cycle after Rust startup.
        // REASON  : DEV stability validation showed the immediate first tick competing with SNMP/bootstrap DB work and producing one-off SQLx latency warnings while Postgres was idle/fast.
        // IMPACT  : device_status writes start up to 30s later after boot; steady-state ping cadence is unchanged and Redis/DB pressure is smoother.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
        let initial_delay_secs = interval_secs.min(30);
        if initial_delay_secs > 0 {
            tokio::time::sleep(Duration::from_secs(initial_delay_secs)).await;
        }

        loop {
            ticker.tick().await;

            let cache_key = "pinger:nas_targets".to_string();
            let targets = match &db_pool {
                Some(pool) => {
                    if let Some(cached) = get_ping_target_cache().get(&cache_key) {
                        cached
                    } else {
                        #[derive(sqlx::FromRow)]
                        struct NasPingRow {
                            id: i32,
                            nasname: String,
                            shortname: Option<String>,
                        }

                        // [2026-08-20] [randyhartonosetiawan23@mhs.politala.ac.id]
                        // CHANGE  : Include monitored devices (is_monitored = true) in ICMP ping target list.
                        // REASON  : Access Points and switches require ICMP ping telemetry even when RADIUS (is_enabled) is disabled.
                        // IMPACT  : Rust ICMP pinger coverage for APs and edge switches.
                        // REF     : NAS-AP-ICMP-PINGER-2026-08-20
                        match sqlx::query_as::<_, NasPingRow>(
                            "SELECT id, nasname, shortname FROM nas WHERE (is_deleted = false OR is_deleted IS NULL) AND (is_enabled = true OR is_monitored = true) AND nasname != '' AND nasname != '0.0.0.0'",
                        )
                        .fetch_all(pool)
                        .await
                        {
                            Ok(rows) => {
                                let targets = rows
                                    .into_iter()
                                    .map(|row| PingTarget {
                                        id: row.id,
                                        ip: row.nasname,
                                        short_name: row.shortname.unwrap_or_else(|| "Unknown".to_string()),
                                    })
                                    .collect::<Vec<_>>();
                                get_ping_target_cache().insert(cache_key.clone(), targets.clone());
                                targets
                            },
                            Err(e) => {
                                error!("[pinger] Failed to query NAS targets: {}", e);
                                Vec::new()
                            },
                        }
                    }
                },
                None => {
                    warn!("[pinger] Database pool unavailable; skipping ping cycle");
                    Vec::new()
                },
            };

            stream::iter(targets)
                .for_each_concurrent(max_concurrent_targets, |target| {
                    let db_pool = db_pool.clone();
                    let cache_client = cache_client.clone();
                    let nats_client = nats_client.clone();
                    let persisted_state = Arc::clone(&persisted_state);
                    async move {
                        ping_single_target(
                            target,
                            db_pool,
                            cache_client,
                            nats_client,
                            persisted_state,
                            icmp_ttl_secs,
                        )
                        .await;
                    }
                })
                .await;
        }
    });
}

async fn ping_single_target(
    target: PingTarget,
    db_pool: Option<PgPool>,
    cache_client: Option<Arc<CacheClient>>,
    nats_client: Option<NatsClient>,
    persisted_state: Arc<DashMap<i32, PersistedPingState>>,
    icmp_ttl_secs: usize,
) {
    let output = Command::new("ping")
        .args(["-n", "-c", "1", "-W", "1", &target.ip])
        .output()
        .await;

    let mut is_online = false;
    let mut latency_ms = None;
    let mut reason = Some("icmp_unreachable");

    match output {
        Ok(out) if out.status.success() => {
            is_online = true;
            reason = None;
            let stdout = String::from_utf8_lossy(&out.stdout);
            for line in stdout.lines() {
                if let Some(pos) = line.find("time=") {
                    let value: String = line[pos + 5..]
                        .chars()
                        .take_while(|c| c.is_ascii_digit() || *c == '.')
                        .collect();
                    if let Ok(parsed) = value.parse::<f64>() {
                        latency_ms = Some(parsed);
                        break;
                    }
                }
            }
            if latency_ms.is_none() {
                reason = Some("icmp_latency_unparseable");
                warn!("[pinger] Unable to parse ping latency for {}", target.ip);
            }
        },
        Ok(_) => {},
        Err(e) => {
            reason = Some("icmp_process_failed");
            warn!("[pinger] ping process failed for {}: {}", target.ip, e);
        },
    }

    debug!(
        "[pinger] target={} ip={} online={} latency_ms={:?}",
        target.short_name, target.ip, is_online, latency_ms
    );

    let previous_ping_state = persisted_state.get(&target.id).map(|state| *state);
    let (prev_state, is_transition) = capture_transition(previous_ping_state, is_online);
    let should_persist = previous_ping_state
        .map(|state| {
            state.is_online != is_online || state.persisted_at.elapsed() >= DB_STATUS_HEARTBEAT
        })
        .unwrap_or(true);
    // Always write Redis ICMP state (cheap, real-time) BEFORE the should_persist gate,
    // so backend always sees fresh ICMP data even when DB heartbeat hasn't elapsed.
    let observed_at = chrono::Utc::now().to_rfc3339();
    if let Some(cache) = &cache_client {
        let redis_key = format!("cniap:nas:{}:icmp", target.id);
        let state = serde_json::json!({
            "is_online": is_online,
            "latency_ms": latency_ms,
            "last_attempt_at": observed_at,
            "last_seen": if is_online { Some(observed_at.clone()) } else { None::<String> },
            "reason": reason,
        });
        if let Err(e) = cache.set(&redis_key, &state, icmp_ttl_secs).await {
            error!(
                "[pinger] Failed to persist Redis ICMP state for nas_id={}: {}",
                target.id, e
            );
        }
    }

    // Gate: only persist to Postgres on state change or 5-min heartbeat
    if !should_persist {
        return;
    }

    if let Some(pool) = &db_pool {
        // [2026-06-04] Codex
        // CHANGE  : Remove explicit ICMP state transaction wrapping and synchronous_commit override.
        // REASON  : The DEV audit found Rust writer sessions idling after `BEGIN`/`SET LOCAL`, and device_status upserts do not require a custom transaction scope.
        // IMPACT  : ICMP state writes use the default Postgres path, reducing connection hold time risk behind PgBouncer.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-04
        // [2026-06-05] Codex
        // CHANGE  : Add slow-path instrumentation around ICMP device_status writes.
        // REASON  : DEV audit showed cheap indexed upserts reported as slow through SQLx, so pool/client timing must be visible.
        // IMPACT  : Logs only when ICMP status write latency exceeds 2s; no telemetry schema/API behavior change.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-05
        let started = Instant::now();
        let result = sqlx::query(
            r#"
            INSERT INTO device_status (nas_id, is_online, latency_ms, last_seen, updated_at)
            VALUES ($1, $2, $3, NOW(), NOW())
            ON CONFLICT (nas_id) DO UPDATE
            SET is_online = EXCLUDED.is_online,
                latency_ms = EXCLUDED.latency_ms,
                last_seen = EXCLUDED.last_seen,
                updated_at = EXCLUDED.updated_at;
            "#,
        )
        .bind(target.id)
        .bind(is_online)
        .bind(latency_ms)
        .execute(pool)
        .await;
        let elapsed = started.elapsed();
        if elapsed.as_secs_f64() > 2.0 {
            warn!(
                target: "cniap_engine::db_latency",
                "[db_latency] writer=icmp-state nas_id={} elapsed_ms={} pool_size={} pool_idle={}",
                target.id,
                elapsed.as_millis(),
                pool.size(),
                pool.num_idle()
            );
        }

        match result {
            Ok(_) => {
                persisted_state.insert(
                    target.id,
                    PersistedPingState {
                        is_online,
                        persisted_at: Instant::now(),
                    },
                );
            },
            Err(e) => error!(
                "[pinger] Failed to update device_status for nas_id={}: {}",
                target.id, e
            ),
        }
    }

    // [2026-07-27] Publish ICMP state transitions to NATS for backend outage pipeline.
    // REASON: The Go engine's nasmonitor also publishes nas.status_changed.v1, but
    // the Rust pinger writes the canonical literal-ID Redis key
    // (cniap:nas:<id>:icmp) and has more accurate latency data. Publishing transitions from here ensures the
    // backend outage pipeline receives ICMP state changes even if the Go engine is slow.
    // The backend's nas_status_consumer deduplicates via fingerprint.
    let new_state_str = if is_online { "healthy" } else { "inactive" };
    if is_transition {
        if let Some(nats) = nats_client.as_ref() {
            let event = serde_json::json!({
                "nas_id": target.id,
                "signal_source": "icmp",
                "previous_state": prev_state.map(|p| if p { "healthy" } else { "inactive" }).unwrap_or("unknown"),
                "new_state": new_state_str,
                "reason_code": reason.unwrap_or("icmp_check"),
                "confidence": 0.95f64,
                "observed_at": observed_at,
                "evidence": {
                    "latency_ms": latency_ms,
                    "method": "rust_icmp",
                },
            });
            let envelope = serde_json::json!({
                "message_id": uuid::Uuid::new_v4().to_string(),
                "source": "rust_engine",
                "destination": "fastapi",
                "message_type": "NasStatusChanged",
                "timestamp": chrono::Utc::now().to_rfc3339(),
                "payload": event,
            });
            if let Err(e) = nats.publish("nas.status_changed.v1", &envelope).await {
                warn!(
                    "[pinger] Failed to publish ICMP transition to NATS for nas_id={}: {}",
                    target.id, e
                );
            } else {
                info!(
                    "[pinger] Published ICMP transition: nas_id={} {} -> {}",
                    target.id,
                    prev_state
                        .map(|p| if p { "healthy" } else { "inactive" })
                        .unwrap_or("unknown"),
                    new_state_str,
                );
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn status_transition_uses_pre_persist_state() {
        let previous_ping_state = Some(PersistedPingState {
            is_online: true,
            persisted_at: Instant::now(),
        });
        let (previous_state, is_transition) = capture_transition(previous_ping_state, false);

        assert_eq!(previous_state, Some(true));
        assert!(is_transition);

        let persisted_state_after_write = Some(PersistedPingState {
            is_online: false,
            persisted_at: Instant::now(),
        });
        let (stable_previous_state, stable_transition) =
            capture_transition(persisted_state_after_write, false);
        assert_eq!(stable_previous_state, Some(false));
        assert!(!stable_transition);
    }
}
