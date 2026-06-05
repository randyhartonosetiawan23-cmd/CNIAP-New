use sqlx::{PgPool, Postgres, QueryBuilder};
use std::sync::Arc;
use std::time::Instant;
use tokio::time::{self, Duration};
use tracing::{error, info, warn};

use super::receiver::AccountingState;

/// Background task that periodically flushes aggregated accounting data to PostgreSQL.
/// Uses bulk UPDATE syntaxes to avoid transaction overhead and minimize MVCC bloat.
pub async fn start_batch_writer(state: Arc<AccountingState>, pool: PgPool, interval_secs: u64) {
    let mut interval = time::interval(Duration::from_secs(interval_secs));

    info!(
        "Accounting Batch Writer started (Interval: {}s)",
        interval_secs
    );

    loop {
        interval.tick().await;

        let batch_size = state.buffer.len();
        if batch_size == 0 {
            continue;
        }

        // Drain the DashMap concurrently
        let mut updates = Vec::with_capacity(batch_size);
        state.buffer.retain(|_, v| {
            // We only process Interim-Updates and Stop records for octet updates
            // "Start" packets should be handled directly by FreeRADIUS or inserted if missing
            if v.status_type != "Start" {
                updates.push(v.clone());
            }
            false // Remove from buffer
        });

        if updates.is_empty() {
            continue;
        }

        let total_updates = updates.len();
        let mut successful_rows = 0;

        // [2026-06-02] Codex
        // CHANGE  : Reduce accounting update chunk size to shorten each UPDATE transaction.
        // REASON  : Larger UPDATE ... FROM (VALUES ...) batches were holding a DB connection for several seconds under dev load.
        // IMPACT  : radacct flushes complete in smaller chunks and reduce pool contention.
        // REF     : DATABASE-CONNECTION-POOL-OPTIMIZATION
        // Process in chunks of 100 to prevent query parameter limits (PostgreSQL has a max of 65535 parameters)
        for chunk in updates.chunks(100) {
            let mut query = QueryBuilder::<Postgres>::new(
                "UPDATE radacct AS r SET \
                 acctinputoctets = c.input_octets, \
                 acctoutputoctets = c.output_octets, \
                 acctsessiontime = c.session_time, \
                 acctupdatetime = NOW() \
                 FROM (VALUES ",
            );

            let mut first = true;
            for record in chunk {
                if !first {
                    query.push(", ");
                }
                first = false;

                let total_input = (record.input_gigawords << 32) + record.input_octets;
                let total_output = (record.output_gigawords << 32) + record.output_octets;

                query.push("(");
                query.push_bind(record.session_id.clone());
                query.push(", ");
                query.push_bind(total_input as i64);
                query.push(", ");
                query.push_bind(total_output as i64);
                query.push(", ");
                query.push_bind(record.session_time as i64);
                query.push(")");
            }
            query.push(
                ") AS c(session_id, input_octets, output_octets, session_time) \
                       WHERE r.acctsessionid = c.session_id::text",
            );

            // [2026-06-02] Codex
            // CHANGE  : Scope asynchronous commit to each radacct telemetry chunk transaction.
            // REASON  : PgBouncer transaction pooling must not receive session-level durability changes.
            // IMPACT  : Accounting flushes avoid WAL sync stalls without weakening unrelated DB transactions.
            // REF     : DATABASE-CONNECTION-POOL-OPTIMIZATION
            // [2026-06-04] Codex
            // CHANGE  : Remove explicit accounting transaction wrapping and synchronous_commit override.
            // REASON  : DEV audit evidence showed Rust telemetry sessions idling after `BEGIN`/`SET LOCAL`, and the batched radacct update already executes atomically as a single statement.
            // IMPACT  : Accounting batch writes return to default Postgres transaction handling, reducing client-side hold time risk behind PgBouncer.
            // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-04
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
                    let result = query.build().persistent(false).execute(&mut *conn).await;
                    let execute_elapsed = execute_started.elapsed();
                    let elapsed = started.elapsed();
                    if elapsed.as_secs_f64() > 2.0 {
                        warn!(
                            target: "cniap_engine::db_latency",
                            "[db_latency] writer=accounting chunk_size={} rows_affected={} total_ms={} acquire_ms={} execute_ms={} pool_size={} pool_idle={}",
                            chunk.len(),
                            result.as_ref().map(|result| result.rows_affected()).unwrap_or(0),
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
                        "[db_latency] writer=accounting chunk_size={} acquire_error={} total_ms={} pool_size={} pool_idle={}",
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
                Ok(result) => {
                    successful_rows += result.rows_affected();
                },
                Err(e) => {
                    error!("Failed to flush RADIUS accounting batch chunk: {}", e);
                },
            }
        }

        // Emulate typical log size outputs
        if successful_rows > 0 {
            info!(
                "[Accounting] Flushed {} session updates to TimeScaleDB",
                successful_rows
            );
        } else {
            // If rows_affected is 0, it means the row wasn't found in `radacct` for update.
            // This happens if FreeRADIUS hasn't inserted the Start packet yet, or if it's already closed.
            warn!(
                "[Accounting] {} updates logged but 0 rows affected (missing acctsessionid?)",
                total_updates
            );
        }
    }
}
