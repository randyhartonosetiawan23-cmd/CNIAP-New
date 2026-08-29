use sqlx::{PgPool, Postgres, QueryBuilder, Row};
use std::collections::{HashMap, HashSet};
use std::net::IpAddr;
use std::sync::Arc;
use std::time::Instant;
use tokio::time::{self, Duration};
use tracing::{debug, error, info, warn};

use super::receiver::{AccountingState, BufferedAccounting};
use crate::queue::QueueClient;

// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-08-27] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Classify zero-row Interim updates before retrying them.
// REASON      : Closed or regressed radacct rows are terminal business outcomes,
//               not transient database failures; retrying them emitted recurring
//               drop errors for stale NAS packets.
// RISK        : Accounting write classification affects durable billing updates.
// MITIGATION  : Revert this file to restore the prior bounded-retry behavior.
// TESTING     : Unit classification tests, Rust accounting tests, and live log soak.
// APPROVAL    : Pending repository review.
// REF         : NAS-ACCOUNTING-ZERO-ROWS-2026-08-27
// ============================================================

// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : ADR-0004 Fase 2 hardening of the accounting flush path.
//               Updates are correlated by Acct-Unique-Session-Id (legacy session-id +
//               NAS scope fallback), guarded by acctstoptime IS NULL and monotonic
//               acctsessiontime, tracked per-record via RETURNING, retried up to three
//               flush cycles instead of being lost, and optionally published as
//               schema_version 2 events after a successful write (env-gated).
// REASON      : The previous writer drained its buffer before writing, logged chunk
//               failures without requeueing (silent data loss), updated rows keyed by
//               non-unique Acct-Session-Id across NAS devices/generations, and applied
//               unconditional SETs that let late packets regress counters.
// RISK        : Medium. SQL predicate changes affect every Interim flush. Guards can
//               legitimately skip rows (closed sessions, regressed packets); misses are
//               now observable and bounded-retried rather than silently dropped.
// MITIGATION  : Revert this file plus receiver.rs/main.rs/rabbitmq.rs to restore the
//               previous behavior. Runtime keeps the old binary until image rebuild.
// TESTING     : cargo test accounting::batch_writer::tests; live Interim soak on staging;
//               backend contract tests land in Fase 3.
// APPROVAL    : Randy Hartono Setiawan
// REF         : docs/adr/0004-radius-session-identity-accounting-v2.md
// ============================================================

/// Bounded retry budget (flush cycles) for zero-row or failed-chunk records.
pub const MAX_WRITE_ATTEMPTS: u32 = 3;
/// Topic exchange consumed by the backend accounting consumer (bindings verified).
pub const ACCOUNTING_EVENT_EXCHANGE: &str = "go.radius.accounting";
/// Routing key for interim lifecycle events emitted post-commit.
pub const ACCOUNTING_EVENT_ROUTING_KEY: &str = "accounting.interim";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ZeroRowDisposition {
    Retry,
    Ignore(&'static str),
}

fn classify_zero_row(
    row_exists: bool,
    is_closed: bool,
    current_session_time: Option<i64>,
    incoming_session_time: u64,
) -> ZeroRowDisposition {
    if !row_exists {
        return ZeroRowDisposition::Retry;
    }
    if is_closed {
        return ZeroRowDisposition::Ignore("closed_session");
    }

    let incoming_session_time = i64::try_from(incoming_session_time).unwrap_or(i64::MAX);
    if current_session_time.is_some_and(|current| current > incoming_session_time) {
        ZeroRowDisposition::Ignore("regressed_session_time")
    } else {
        ZeroRowDisposition::Retry
    }
}

/// Background task that periodically flushes aggregated accounting data to PostgreSQL.
pub async fn start_batch_writer(
    state: Arc<AccountingState>,
    pool: PgPool,
    interval_secs: u64,
    event_publisher: Option<Arc<QueueClient>>,
) {
    let mut interval = time::interval(Duration::from_secs(interval_secs));

    info!(
        "Accounting Batch Writer started (Interval: {}s, EventV2Publish: {})",
        interval_secs,
        event_publisher.is_some()
    );

    loop {
        interval.tick().await;

        if state.buffer.is_empty() {
            continue;
        }

        // Drain the DashMap concurrently. Records that cannot be flushed yet are
        // requeued here with attempt bookkeeping (bounded by MAX_WRITE_ATTEMPTS).
        let mut drained: Vec<BufferedAccounting> = Vec::with_capacity(state.buffer.len());
        state.buffer.retain(|_, v| {
            drained.push(v.clone());
            false
        });

        if drained.is_empty() {
            continue;
        }

        let (interim_unique, interim_legacy, skipped) = partition_records(drained);

        if skipped > 0 {
            // Start/Stop stay owned by FreeRADIUS SQL (ADR-0004 decision outcome #3).
            warn!(
                "[Accounting] Skipped {} non-interim packet(s) not owned by the Rust writer",
                skipped
            );
        }

        let mut flushed_unique = flush_records(
            &state,
            &pool,
            interim_unique,
            "acctuniqueid",
            "r.acctuniqueid",
            "unique",
        )
        .await;
        let mut flushed_legacy = flush_records(
            &state,
            &pool,
            interim_legacy,
            "acctsessionid",
            "r.acctsessionid",
            "legacy-sessionid",
        )
        .await;

        flushed_unique.append(&mut flushed_legacy);

        if let Some(publisher) = &event_publisher {
            emit_accounting_events_v2(publisher, &flushed_unique).await;
        }
    }
}

/// Partition drained records into (unique-id interims, legacy interims, skipped count).
fn partition_records(
    drained: Vec<BufferedAccounting>,
) -> (Vec<BufferedAccounting>, Vec<BufferedAccounting>, usize) {
    let mut unique = Vec::new();
    let mut legacy = Vec::new();
    let mut skipped = 0usize;

    for record in drained {
        if record.request.status_type != "Interim-Update" {
            skipped += 1;
            continue;
        }
        if record.request.effective_unique_id().is_some() {
            unique.push(record);
        } else {
            legacy.push(record);
        }
    }

    (unique, legacy, skipped)
}

/// Flush one bucket of buffered interims. Returns the records whose row was matched
/// (for optional downstream event emission); misses/failures are requeued in place.
async fn flush_records(
    state: &Arc<AccountingState>,
    pool: &PgPool,
    mut records: Vec<BufferedAccounting>,
    match_column: &'static str,
    returning_expr: &'static str,
    label: &str,
) -> Vec<BufferedAccounting> {
    let mut flushed = Vec::new();

    // [2026-06-02] Codex
    // CHANGE  : Reduce accounting update chunk size to shorten each UPDATE transaction.
    // REASON  : Larger UPDATE ... FROM (VALUES ...) batches were holding a DB connection for several seconds under dev load.
    // IMPACT  : radacct flushes complete in smaller chunks and reduce pool contention.
    // REF     : DATABASE-CONNECTION-POOL-OPTIMIZATION
    while !records.is_empty() {
        let take = records.len().min(100);
        let chunk: Vec<BufferedAccounting> = records.drain(..take).collect();

        let mut query = QueryBuilder::<Postgres>::new(
            "UPDATE radacct AS r SET \
             acctinputoctets = c.input_octets, \
             acctoutputoctets = c.output_octets, \
             acctsessiontime = c.session_time, \
             acctupdatetime = NOW() \
             FROM (VALUES ",
        );

        let mut first = true;
        for record in &chunk {
            if !first {
                query.push(", ");
            }
            first = false;

            let total_input = (record.request.input_gigawords << 32) + record.request.input_octets;
            let total_output =
                (record.request.output_gigawords << 32) + record.request.output_octets;
            // inet comparison is performed as text on the DB side; an absent/empty
            // NAS address binds NULL so the scope guard degrades gracefully.
            let scoped_nas_ip = normalized_nas_ip(&record.request.nas_ip);

            query.push("(");
            query.push_bind(correlation_value(&record.request));
            query.push(", ");
            query.push_bind(scoped_nas_ip);
            query.push(", ");
            query.push_bind(total_input as i64);
            query.push(", ");
            query.push_bind(total_output as i64);
            query.push(", ");
            query.push_bind(record.request.session_time as i64);
            query.push(")");
        }

        query.push(format!(
            ") AS c({col}, nas_ip, input_octets, output_octets, session_time) \
             WHERE r.{col} = c.{col}::text \
             AND r.acctstoptime IS NULL \
             AND (c.nas_ip IS NULL OR r.nasipaddress::text = c.nas_ip) \
             AND (r.acctsessiontime IS NULL OR r.acctsessiontime <= c.session_time) \
             RETURNING {returning}",
            col = match_column,
            returning = returning_expr,
        ));

        // [2026-06-05] Codex
        // CHANGE  : Mark accounting batch updates as non-persistent SQLx statements.
        // REASON  : PgBouncer transaction pooling cannot safely retain SQLx prepared statement state between server connections.
        // IMPACT  : Accounting updates avoid prepared-statement reuse; query shape and schema remain unchanged.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-05
        // [2026-06-05] Codex
        // CHANGE  : Add slow-path instrumentation around accounting DB updates.
        // REASON  : DEV audit needs to distinguish SQLx pool/client wait time from actual Postgres execution before further tuning.
        // IMPACT  : Logs only when accounting update latency exceeds 2s; no accounting schema/API behavior change.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-05
        let started = Instant::now();
        let acquire_started = Instant::now();
        let result = match pool.acquire().await {
            Ok(mut conn) => {
                let acquire_elapsed = acquire_started.elapsed();
                let execute_started = Instant::now();
                let result = query.build().persistent(false).fetch_all(&mut *conn).await;
                let result = match result {
                    Ok(rows) => {
                        let matched: HashSet<String> = rows
                            .iter()
                            .filter_map(|row| row.try_get::<String, _>(0).ok())
                            .collect();
                        let zero_row_dispositions = if chunk
                            .iter()
                            .any(|record| !matched.contains(&correlation_value(&record.request)))
                        {
                            match classify_zero_rows(&mut conn, &chunk, &matched, match_column)
                                .await
                            {
                                Ok(dispositions) => dispositions,
                                Err(error) => {
                                    warn!(
                                        "[Accounting] Failed to classify zero-row interims; requeueing unmatched records: {}",
                                        error
                                    );
                                    HashMap::new()
                                },
                            }
                        } else {
                            HashMap::new()
                        };
                        Ok((rows, zero_row_dispositions))
                    },
                    Err(error) => Err(error),
                };
                let execute_elapsed = execute_started.elapsed();
                let elapsed = started.elapsed();
                if elapsed.as_secs_f64() > 2.0 {
                    warn!(
                        target: "cniap_engine::db_latency",
                        "[db_latency] writer=accounting bucket={} chunk_size={} rows_affected={} total_ms={} acquire_ms={} execute_ms={} pool_size={} pool_idle={}",
                        label,
                        chunk.len(),
                        result
                            .as_ref()
                            .map(|(rows, _)| rows.len())
                            .unwrap_or(0),
                        elapsed.as_millis(),
                        acquire_elapsed.as_millis(),
                        execute_elapsed.as_millis(),
                        pool.size(),
                        pool.num_idle()
                    );
                }
                result
            },
            Err(error) => {
                let elapsed = started.elapsed();
                warn!(
                    target: "cniap_engine::db_latency",
                    "[db_latency] writer=accounting bucket={} chunk_size={} acquire_error={} total_ms={} pool_size={} pool_idle={}",
                    label,
                    chunk.len(),
                    error,
                    elapsed.as_millis(),
                    pool.size(),
                    pool.num_idle()
                );
                Err(error)
            },
        };

        match result {
            Ok((rows, zero_row_dispositions)) => {
                let matched: HashSet<String> = rows
                    .iter()
                    .filter_map(|row| row.try_get::<String, _>(0).ok())
                    .collect();

                for record in chunk {
                    let key = correlation_value(&record.request);
                    if matched.contains(&key) {
                        flushed.push(record);
                    } else if let Some(ZeroRowDisposition::Ignore(cause)) =
                        zero_row_dispositions.get(&key)
                    {
                        debug!(
                            "[Accounting] Ignoring non-writable interim (cause: {}, key: {})",
                            cause, key
                        );
                    } else {
                        requeue_or_drop(state, record, &key, "zero_rows");
                    }
                }
            },
            Err(e) => {
                error!(
                    "[Accounting] Failed to flush RADIUS accounting batch chunk ({}): {}",
                    label, e
                );
                for record in chunk {
                    let key = correlation_value(&record.request);
                    requeue_or_drop(state, record, &key, "write_error");
                }
            },
        }
    }

    flushed
}

/// Inspect only unmatched correlations so closed/regressed sessions are not retried.
async fn classify_zero_rows(
    conn: &mut sqlx::pool::PoolConnection<Postgres>,
    records: &[BufferedAccounting],
    matched: &HashSet<String>,
    match_column: &str,
) -> Result<HashMap<String, ZeroRowDisposition>, sqlx::Error> {
    let unmatched: Vec<&BufferedAccounting> = records
        .iter()
        .filter(|record| !matched.contains(&correlation_value(&record.request)))
        .collect();
    if unmatched.is_empty() {
        return Ok(HashMap::new());
    }

    let mut query = QueryBuilder::<Postgres>::new(
        "SELECT c.correlation_key, c.session_time, \
         r.radacctid IS NOT NULL AS row_exists, \
         r.acctstoptime IS NOT NULL AS is_closed, \
         r.acctsessiontime AS current_session_time \
         FROM (VALUES ",
    );
    let mut first = true;
    for record in unmatched {
        if !first {
            query.push(", ");
        }
        first = false;
        query.push("(");
        query.push_bind(correlation_value(&record.request));
        query.push(", ");
        query.push_bind(normalized_nas_ip(&record.request.nas_ip));
        query.push(", ");
        query.push_bind(i64::try_from(record.request.session_time).unwrap_or(i64::MAX));
        query.push(")");
    }
    query.push(format!(
        ") AS c(correlation_key, nas_ip, session_time) \
         LEFT JOIN radacct AS r \
         ON r.{match_column} = c.correlation_key::text \
         AND (c.nas_ip IS NULL OR r.nasipaddress::text = c.nas_ip)",
    ));

    let rows = query
        .build()
        .persistent(false)
        .fetch_all(&mut **conn)
        .await?;
    let mut dispositions = HashMap::with_capacity(rows.len());
    for row in rows {
        let key = row.try_get::<String, _>(0)?;
        let disposition = classify_zero_row(
            row.try_get::<bool, _>(2)?,
            row.try_get::<bool, _>(3)?,
            row.try_get::<Option<i64>, _>(4)?,
            u64::try_from(row.try_get::<i64, _>(1)?).unwrap_or_default(),
        );
        dispositions
            .entry(key)
            .and_modify(|existing: &mut ZeroRowDisposition| {
                if matches!(existing, ZeroRowDisposition::Ignore(_))
                    && matches!(disposition, ZeroRowDisposition::Retry)
                {
                    *existing = ZeroRowDisposition::Retry;
                }
            })
            .or_insert(disposition);
    }
    Ok(dispositions)
}

/// Requeue a record for a later flush cycle, or drop it once the retry budget is spent.
fn requeue_or_drop(
    state: &Arc<AccountingState>,
    record: BufferedAccounting,
    key: &str,
    cause: &str,
) {
    let attempts = record.attempts + 1;
    if attempts >= MAX_WRITE_ATTEMPTS {
        error!(
            "[Accounting] Dropping interim after {} failed attempts (cause: {}, key: {})",
            attempts, cause, key
        );
        return;
    }

    // Shared newest-wins guard keeps concurrent fresher packets authoritative.
    state.upsert_newest_wins(record.request, attempts);
}

/// Normalize RADIUS NAS addresses to PostgreSQL's canonical inet text representation.
fn normalized_nas_ip(nas_ip: &str) -> Option<String> {
    let trimmed = nas_ip.trim();
    if trimmed.is_empty() {
        None
    } else {
        match trimmed.parse::<IpAddr>() {
            Ok(IpAddr::V4(address)) => Some(format!("{address}/32")),
            Ok(IpAddr::V6(address)) => Some(format!("{address}/128")),
            Err(_) => Some(trimmed.to_string()),
        }
    }
}

/// Correlation value bound into SQL: canonical unique id when present, else session id.
fn correlation_value(request: &super::receiver::RadiusAccountingRequest) -> String {
    request.correlation_key()
}

/// Deterministic ADR-0004 event identity (FNV-1a 64) over identity + progress fields.
fn event_id(unique_id: &str, session_time: u64, input_octets: u64, output_octets: u64) -> String {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    let mut absorb = |byte: u8| {
        hash ^= u64::from(byte);
        hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
    };
    for byte in unique_id.bytes() {
        absorb(byte);
    }
    absorb(b'|');
    for value in [session_time, input_octets, output_octets] {
        let mut current = value;
        for _ in 0..8 {
            absorb((current & 0xff) as u8);
            current >>= 8;
        }
        absorb(b'|');
    }
    format!("acct-{hash:016x}")
}

/// Emit schema_version 2 lifecycle events after the authoritative write succeeded.
/// Publish failures never affect projection correctness; they are logged and dropped.
async fn emit_accounting_events_v2(publisher: &Arc<QueueClient>, flushed: &[BufferedAccounting]) {
    for record in flushed {
        let request = &record.request;
        let unique_id = match request.effective_unique_id() {
            Some(id) => id,
            None => continue,
        };

        let event = serde_json::json!({
            "schema_version": 2u8,
            "event_id": event_id(
                unique_id,
                request.session_time,
                request.input_octets,
                request.output_octets
            ),
            "source": "rust_engine",
            "acct_unique_id": unique_id,
            "acct_session_id": request.session_id,
            "username": request.username,
            "nas_ip": request.nas_ip,
            "status_type": request.status_type,
            "event_timestamp": request.event_timestamp,
            "acct_delay_time": request.acct_delay_time,
            "session_time": request.session_time,
            "input_octets": request.input_octets,
            "output_octets": request.output_octets,
        });

        if let Err(e) = publisher
            .publish_to(
                ACCOUNTING_EVENT_EXCHANGE,
                ACCOUNTING_EVENT_ROUTING_KEY,
                "AccountingEventV2",
                &event,
            )
            .await
        {
            warn!(
                "[accounting] EventV2 publish failed for {}: {}",
                unique_id, e
            );
        }
    }
}

#[cfg(test)]
mod tests {
    use super::event_id;
    use super::normalized_nas_ip;
    use super::partition_records;
    use super::{ZeroRowDisposition, classify_zero_row};
    use crate::accounting::receiver::{BufferedAccounting, RadiusAccountingRequest};

    fn request(status: &str, unique_id: Option<&str>) -> RadiusAccountingRequest {
        RadiusAccountingRequest {
            session_id: "sess-1".to_string(),
            username: "user".to_string(),
            status_type: status.to_string(),
            input_octets: 1,
            output_octets: 2,
            input_gigawords: 0,
            output_gigawords: 0,
            nas_ip: "10.0.0.1".to_string(),
            framed_ip: "10.0.0.9".to_string(),
            session_time: 5,
            schema_version: Some(1),
            acct_unique_id: unique_id.map(str::to_string),
            event_timestamp: None,
            acct_delay_time: 0,
            nas_identifier: None,
            calling_station_id: None,
            called_station_id: None,
        }
    }

    #[test]
    fn partitions_interim_by_identity_and_skips_sql_owned_statuses() {
        let drained = vec![
            BufferedAccounting {
                request: request("Interim-Update", Some("uid-1")),
                attempts: 0,
            },
            BufferedAccounting {
                request: request("Interim-Update", None),
                attempts: 0,
            },
            BufferedAccounting {
                request: request("Start", Some("uid-2")),
                attempts: 0,
            },
            BufferedAccounting {
                request: request("Stop", Some("uid-3")),
                attempts: 0,
            },
        ];

        let (unique, legacy, skipped) = partition_records(drained);

        assert_eq!(unique.len(), 1);
        assert_eq!(unique[0].request.effective_unique_id(), Some("uid-1"));
        assert_eq!(legacy.len(), 1);
        assert_eq!(legacy[0].request.effective_unique_id(), None);
        assert_eq!(skipped, 2);
    }

    #[test]
    fn normalizes_empty_nas_markers_to_null_scope() {
        assert_eq!(normalized_nas_ip(""), None);
        assert_eq!(normalized_nas_ip("   "), None);
        assert_eq!(
            normalized_nas_ip(" 10.0.0.1 "),
            Some("10.0.0.1/32".to_string())
        );
        assert_eq!(
            normalized_nas_ip("2001:db8::1"),
            Some("2001:db8::1/128".to_string())
        );
        assert_eq!(
            normalized_nas_ip("10.0.0.1/32"),
            Some("10.0.0.1/32".to_string())
        );
    }

    #[test]
    fn event_ids_are_deterministic_and_diverge_on_progress() {
        let base = event_id("uid", 10, 100, 200);
        assert_eq!(base, event_id("uid", 10, 100, 200));
        assert_ne!(base, event_id("uid", 11, 100, 200));
        assert_ne!(base, event_id("other", 10, 100, 200));
        assert!(base.starts_with("acct-"));
        assert_eq!(base.len(), "acct-".len() + 16);
    }

    #[test]
    fn classifies_closed_and_regressed_zero_rows_as_terminal() {
        assert_eq!(
            classify_zero_row(true, true, Some(100), 100),
            ZeroRowDisposition::Ignore("closed_session"),
        );
        assert_eq!(
            classify_zero_row(true, false, Some(101), 100),
            ZeroRowDisposition::Ignore("regressed_session_time"),
        );
    }

    #[test]
    fn retries_zero_rows_when_the_session_row_is_not_visible_yet() {
        assert_eq!(
            classify_zero_row(false, false, None, 100),
            ZeroRowDisposition::Retry,
        );
        assert_eq!(
            classify_zero_row(true, false, Some(100), 100),
            ZeroRowDisposition::Retry,
        );
    }
}
