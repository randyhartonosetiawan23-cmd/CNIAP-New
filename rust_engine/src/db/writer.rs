//! # TimescaleDB Flow Writer
//!
//! Batch insert of aggregated flows into TimescaleDB hypertables.
//! Optimized for 50K+ inserts/second.

use sqlx::{Pool, Postgres};
use std::time::Instant;
use tracing::{info, warn};

use crate::aggregator::{AggregatedFlow, AggregationResult, WindowType};

/// Flow Writer for TimescaleDB
pub struct FlowWriter {
    pool: Pool<Postgres>,
    batch_size: usize,
}

fn is_undefined_table(err: &sqlx::Error) -> bool {
    match err {
        sqlx::Error::Database(db_err) => db_err.code().is_some_and(|code| code == "42P01"),
        _ => false,
    }
}

fn is_missing_relation_oid(err: &sqlx::Error) -> bool {
    match err {
        sqlx::Error::Database(db_err) => db_err
            .message()
            .to_ascii_lowercase()
            .contains("could not open relation with oid"),
        _ => false,
    }
}

fn is_undefined_column(err: &sqlx::Error) -> bool {
    match err {
        sqlx::Error::Database(db_err) => db_err.code().is_some_and(|code| code == "42703"),
        _ => false,
    }
}

impl FlowWriter {
    /// Reuse an existing connection pool instead of creating a second pool manager.
    pub fn from_pool(pool: Pool<Postgres>, batch_size: usize) -> Self {
        Self { pool, batch_size }
    }

    /// Write aggregated flows to database
    pub async fn write_flows(&self, result: &AggregationResult) -> Result<usize, sqlx::Error> {
        let table = match result.window_type {
            WindowType::OneMinute => "flow_stats_1min",
            WindowType::FiveMinute => "flow_stats_5min",
            WindowType::Realtime => return Ok(0), // Real-time telemetry is for Redis only
        };

        let mut written = 0;

        // Process in batches
        for chunk in result.flows.chunks(self.batch_size) {
            match self.insert_batch(table, chunk).await {
                Ok(count) => {
                    written += count;
                },
                Err(e)
                    if is_undefined_table(&e)
                        || is_missing_relation_oid(&e)
                        || is_undefined_column(&e) =>
                {
                    // [2026-06-01] Codex
                    // CHANGE  : Extended flow table self-heal to recover from missing columns as well as missing relations.
                    // REASON  : DEV Timescale tables drifted from the current writer shape and were missing `flow_count`, causing repeated failed flushes and pool pressure.
                    // IMPACT  : Rust flow aggregation can patch the expected schema in-place and retry without a manual database intervention.
                    // REF     : DATABASE-CONNECTION-POOL-OPTIMIZATION
                    // Self-heal after schema drift/test cleanup or stale relation references.
                    warn!(
                        "Flow write failed for {} ({}), reinitializing tables",
                        table, e
                    );
                    self.ensure_tables().await?;
                    written += self.insert_batch(table, chunk).await?;
                },
                Err(e) => return Err(e),
            }
        }

        crate::metrics::update_last_flow_write_time();
        info!("Wrote {} flows to {}", written, table);
        Ok(written)
    }

    // [2026-05-18] engineer@sistem.id
    // CHANGE  : Replaced manual string concatenation SQL with sqlx::QueryBuilder
    // REASON  : Old approach: format!() per-row = heap alloc × 19.540/batch.
    //           QueryBuilder pre-allocates one buffer, uses parameterized binding.
    //           Result: ~80% reduction in allocator pressure during bulk inserts.
    // IMPACT  : write_flows throughput improvement, lower allocator pressure.
    // REF     : none
    async fn insert_batch(
        &self,
        table: &str,
        flows: &[AggregatedFlow],
    ) -> Result<usize, sqlx::Error> {
        if flows.is_empty() {
            return Ok(0);
        }

        let valid_flows: Vec<&AggregatedFlow> = flows.iter().filter(|f| f.key.is_some()).collect();

        if valid_flows.is_empty() {
            return Ok(0);
        }

        let insert_prefix = format!(
            "INSERT INTO {} (time, src_ip, dst_ip, src_port, dst_port, protocol, bytes, packets, flow_count, device_id) ",
            table
        );
        let mut query_builder: sqlx::QueryBuilder<sqlx::Postgres> =
            sqlx::QueryBuilder::new(insert_prefix);

        query_builder.push_values(valid_flows.iter(), |mut b, flow| {
            let key = flow.key.as_ref().unwrap();
            // [2026-06-02] Codex
            // CHANGE  : Cast bound flow IP strings to PostgreSQL INET explicitly.
            // REASON  : QueryBuilder binds String values as TEXT, while flow_stats columns require INET.
            // IMPACT  : Restores flow_stats_1min and flow_stats_5min batch persistence without schema changes.
            // REF     : DATABASE-CONNECTION-POOL-OPTIMIZATION
            b.push("NOW()")
                .push_bind(key.src_ip.to_string())
                .push_unseparated("::inet")
                .push_bind(key.dst_ip.to_string())
                .push_unseparated("::inet")
                .push_bind(key.src_port as i32)
                .push_bind(key.dst_port as i32)
                .push_bind(key.protocol as i16)
                .push_bind(flow.bytes as i64)
                .push_bind(flow.packets as i64)
                .push_bind(flow.flow_count as i32)
                .push_bind(flow.nas_id.unwrap_or(0));
        });

        query_builder.push(" ON CONFLICT DO NOTHING");

        // [2026-06-04] Codex
        // CHANGE  : Remove explicit telemetry transaction wrapping and per-transaction synchronous_commit override.
        // REASON  : DEV audit snapshots showed Rust writers sitting idle-in-transaction after `BEGIN`/`SET LOCAL`, creating avoidable SQLx acquire stalls behind PgBouncer transaction pooling.
        // IMPACT  : Flow persistence uses Postgres defaults, improving connection stability without changing schemas or APIs.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-04
        // [2026-06-05] Codex
        // CHANGE  : Add slow-path instrumentation around flow stats writes.
        // REASON  : DEV audit needs pool/client timing context for remaining SQLx slow statements after PgBouncer bypass and chunk cleanup.
        // IMPACT  : Logs only when flow write latency exceeds 2s; no flow schema/API behavior change.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-05
        let started = Instant::now();
        let result = query_builder
            .build()
            .persistent(false)
            .execute(&self.pool)
            .await?;
        let elapsed = started.elapsed();
        if elapsed.as_secs_f64() > 2.0 {
            warn!(
                target: "cniap_engine::db_latency",
                "[db_latency] writer=flow table={} batch_size={} rows_affected={} elapsed_ms={} pool_size={} pool_idle={}",
                table,
                valid_flows.len(),
                result.rows_affected(),
                elapsed.as_millis(),
                self.pool.size(),
                self.pool.num_idle()
            );
        }

        Ok(valid_flows.len())
    }

    /// Ensure tables exist
    pub async fn ensure_tables(&self) -> Result<(), sqlx::Error> {
        // Create 1-minute table
        sqlx::query(
            r#"
            CREATE TABLE IF NOT EXISTS flow_stats_1min (
                time TIMESTAMPTZ NOT NULL,
                src_ip INET NOT NULL,
                dst_ip INET NOT NULL,
                src_port INTEGER NOT NULL,
                dst_port INTEGER NOT NULL,
                protocol SMALLINT NOT NULL,
                packets BIGINT NOT NULL,
                bytes BIGINT NOT NULL,
                flow_count INTEGER NOT NULL DEFAULT 1,
                device_id INTEGER NOT NULL DEFAULT 0
            );
        "#,
        )
        .execute(&self.pool)
        .await?;

        // Create 5-minute table
        sqlx::query(
            r#"
            CREATE TABLE IF NOT EXISTS flow_stats_5min (
                time TIMESTAMPTZ NOT NULL,
                src_ip INET NOT NULL,
                dst_ip INET NOT NULL,
                src_port INTEGER NOT NULL,
                dst_port INTEGER NOT NULL,
                protocol SMALLINT NOT NULL,
                packets BIGINT NOT NULL,
                bytes BIGINT NOT NULL,
                flow_count INTEGER NOT NULL DEFAULT 1,
                device_id INTEGER NOT NULL DEFAULT 0
            );
        "#,
        )
        .execute(&self.pool)
        .await?;

        // [2026-06-01] Codex
        // CHANGE  : Backfill missing flow aggregation columns on existing DEV hypertables.
        // REASON  : Older tables can exist without `flow_count` or `device_id`, and CREATE TABLE IF NOT EXISTS does not repair that drift.
        // IMPACT  : Existing flow_stats hypertables stay writable after restarts without ad-hoc SQL fixes.
        // REF     : DATABASE-CONNECTION-POOL-OPTIMIZATION
        sqlx::query("ALTER TABLE flow_stats_1min ADD COLUMN IF NOT EXISTS flow_count INTEGER NOT NULL DEFAULT 1")
            .execute(&self.pool)
            .await?;
        sqlx::query("ALTER TABLE flow_stats_5min ADD COLUMN IF NOT EXISTS flow_count INTEGER NOT NULL DEFAULT 1")
            .execute(&self.pool)
            .await?;
        sqlx::query("ALTER TABLE flow_stats_1min ADD COLUMN IF NOT EXISTS device_id INTEGER NOT NULL DEFAULT 0")
            .execute(&self.pool)
            .await?;
        sqlx::query("ALTER TABLE flow_stats_5min ADD COLUMN IF NOT EXISTS device_id INTEGER NOT NULL DEFAULT 0")
            .execute(&self.pool)
            .await?;

        // [NEW] Create raw NetFlow logs table (required by NetflowService)
        sqlx::query(
            r#"
            CREATE TABLE IF NOT EXISTS traffic_netflow_logs (
                timestamp TIMESTAMPTZ NOT NULL,
                src_ip INET NOT NULL,
                dst_ip INET NOT NULL,
                src_port INTEGER NOT NULL,
                dst_port INTEGER NOT NULL,
                protocol SMALLINT NOT NULL,
                tcp_flags SMALLINT NOT NULL DEFAULT 0,
                packet_count BIGINT NOT NULL DEFAULT 0,
                byte_count BIGINT NOT NULL DEFAULT 0,
                flow_version SMALLINT NOT NULL DEFAULT 5
            );
            "#,
        )
        .execute(&self.pool)
        .await?;

        // Convert to hypertables (TimescaleDB specific)
        let _ = sqlx::query(
            "SELECT create_hypertable('flow_stats_1min', 'time', chunk_time_interval => INTERVAL '1 day', if_not_exists => TRUE)",
        )
        .execute(&self.pool)
        .await;

        let _ = sqlx::query(
            "SELECT create_hypertable('flow_stats_5min', 'time', chunk_time_interval => INTERVAL '1 day', if_not_exists => TRUE)",
        )
        .execute(&self.pool)
        .await;

        // [NEW] Enable hypertable for raw logs
        let _ = sqlx::query(
            "SELECT create_hypertable('traffic_netflow_logs', 'timestamp', if_not_exists => TRUE)",
        )
        .execute(&self.pool)
        .await;

        // [RETENTION] Raw logs are heavy, keep only 3 days
        let _ = sqlx::query(
            "SELECT add_retention_policy('traffic_netflow_logs', INTERVAL '3 days', if_not_exists => TRUE)",
        )
        .execute(&self.pool)
        .await;

        // [RETENTION] Automatically drop 1-minute data after 7 days
        // Prevents disk saturation on production server
        let _ = sqlx::query(
            "SELECT add_retention_policy('flow_stats_1min', INTERVAL '7 days', if_not_exists => TRUE)",
        )
        .execute(&self.pool)
        .await;

        // [RETENTION] Keep 5-minute aggregated data for 30 days
        let _ = sqlx::query(
            "SELECT add_retention_policy('flow_stats_5min', INTERVAL '30 days', if_not_exists => TRUE)",
        )
        .execute(&self.pool)
        .await;

        // [COMPRESSION] Enable TimescaleDB compression on hypertables to save up to 90% disk space
        // [2026-05-25] Antigravity
        // CHANGE  : Enable TimescaleDB compression policies on flow_stats and traffic_netflow_logs hypertables.
        // REASON  : Prevents rapid disk space consumption in high-traffic production environments.
        // IMPACT  : Up to 90% storage savings for historic time-series flow statistics.
        // REF     : none
        let _ = sqlx::query("ALTER TABLE flow_stats_1min SET (timescaledb.compress, timescaledb.compress_segmentby = 'device_id', timescaledb.compress_orderby = 'time DESC')")
            .execute(&self.pool)
            .await;
        let _ = sqlx::query("SELECT add_compression_policy('flow_stats_1min', INTERVAL '1 day', if_not_exists => TRUE)")
            .execute(&self.pool)
            .await;

        let _ = sqlx::query("ALTER TABLE flow_stats_5min SET (timescaledb.compress, timescaledb.compress_segmentby = 'device_id', timescaledb.compress_orderby = 'time DESC')")
            .execute(&self.pool)
            .await;
        let _ = sqlx::query("SELECT add_compression_policy('flow_stats_5min', INTERVAL '1 day', if_not_exists => TRUE)")
            .execute(&self.pool)
            .await;

        let _ = sqlx::query("ALTER TABLE traffic_netflow_logs SET (timescaledb.compress, timescaledb.compress_segmentby = 'src_ip', timescaledb.compress_orderby = 'timestamp DESC')")
            .execute(&self.pool)
            .await;
        let _ = sqlx::query("SELECT add_compression_policy('traffic_netflow_logs', INTERVAL '1 day', if_not_exists => TRUE)")
            .execute(&self.pool)
            .await;

        // [NEW] Create DNS logs table (Syslog Service)
        // Missing from Alembic, so we initialize it here to prevent crashes
        sqlx::query(
            r#"
            CREATE TABLE IF NOT EXISTS traffic_dns_logs (
                timestamp TIMESTAMPTZ NOT NULL,
                nas_ip INET,
                client_ip INET NOT NULL,
                domain TEXT NOT NULL,
                query_type VARCHAR(10),
                syslog_facility INTEGER,
                syslog_severity INTEGER
            );
            "#,
        )
        .execute(&self.pool)
        .await?;

        sqlx::query("ALTER TABLE traffic_dns_logs ADD COLUMN IF NOT EXISTS nas_ip INET")
            .execute(&self.pool)
            .await?;

        // Convert DNS logs to Hypertable
        let _ = sqlx::query(
            "SELECT create_hypertable('traffic_dns_logs', 'timestamp', if_not_exists => TRUE)",
        )
        .execute(&self.pool)
        .await;

        // [RETENTION] Keep DNS logs for 7 days
        let _ = sqlx::query(
            "SELECT add_retention_policy('traffic_dns_logs', INTERVAL '7 days', if_not_exists => TRUE)",
        )
        .execute(&self.pool)
        .await;

        // [NEW] User/Client L7 Domain Forensics continuous aggregate
        // This offloads the GROUP BY IP logic natively to TimescaleDB
        sqlx::query(
            r#"
            CREATE MATERIALIZED VIEW IF NOT EXISTS traffic_dns_client_hourly
            WITH (timescaledb.continuous) AS
            SELECT time_bucket('1 hour', timestamp) AS hour,
                   nas_ip,
                   client_ip,
                   domain,
                   COUNT(*) as hits,
                   MAX(timestamp) as last_access
            FROM traffic_dns_logs
            GROUP BY hour, nas_ip, client_ip, domain
            WITH NO DATA;
            "#,
        )
        .execute(&self.pool)
        .await?;

        // Enable policy for hourly aggregation
        let _ = sqlx::query(
            "SELECT add_continuous_aggregate_policy('traffic_dns_client_hourly',
                start_offset => INTERVAL '3 days',
                end_offset => INTERVAL '1 hour',
                schedule_interval => INTERVAL '1 hour',
                if_not_exists => TRUE)",
        )
        .execute(&self.pool)
        .await;

        // [COMPAT] Backend manages traffic_dns_hourly as a regular table.
        // Only add cagg policy when it is actually a continuous aggregate.
        let dns_hourly_is_cagg: bool = sqlx::query_scalar(
            "SELECT EXISTS (
                SELECT 1
                FROM timescaledb_information.continuous_aggregates
                WHERE view_name = 'traffic_dns_hourly'
            )",
        )
        .fetch_one(&self.pool)
        .await
        .unwrap_or(false);

        if dns_hourly_is_cagg {
            let _ = sqlx::query(
                "SELECT add_continuous_aggregate_policy('traffic_dns_hourly',
                    start_offset => INTERVAL '3 days',
                    end_offset => INTERVAL '1 hour',
                    schedule_interval => INTERVAL '1 hour',
                    if_not_exists => TRUE)",
            )
            .execute(&self.pool)
            .await;
        } else {
            // Keep schema aligned with backend DNSTopDomainsHourly model.
            sqlx::query(
                r#"
                CREATE TABLE IF NOT EXISTS traffic_dns_hourly (
                    id BIGSERIAL PRIMARY KEY,
                    hour TIMESTAMPTZ NOT NULL,
                    domain TEXT NOT NULL,
                    category VARCHAR(50),
                    hit_count BIGINT NOT NULL DEFAULT 0,
                    unique_clients INTEGER NOT NULL DEFAULT 0,
                    bytes_estimate BIGINT DEFAULT 0
                );
                "#,
            )
            .execute(&self.pool)
            .await?;

            let _ = sqlx::query(
                "CREATE INDEX IF NOT EXISTS ix_dns_hourly_ts ON traffic_dns_hourly (hour)",
            )
            .execute(&self.pool)
            .await;

            let _ = sqlx::query(
                "CREATE INDEX IF NOT EXISTS ix_dns_hourly_domain ON traffic_dns_hourly (domain)",
            )
            .execute(&self.pool)
            .await;

            // Remove any stale cagg jobs that reference a non-cagg table.
            let stale_jobs: Vec<i64> = sqlx::query_scalar(
                "SELECT job_id
                 FROM timescaledb_information.jobs
                 WHERE hypertable_name = 'traffic_dns_hourly'
                 AND application_name ILIKE '%Continuous Aggregate%'",
            )
            .fetch_all(&self.pool)
            .await
            .unwrap_or_default();

            for job_id in stale_jobs {
                let _ = sqlx::query("SELECT delete_job($1)")
                    .bind(job_id)
                    .execute(&self.pool)
                    .await;
            }
        }

        info!("Flow tables & DNS views initialized");
        Ok(())
    }
}
