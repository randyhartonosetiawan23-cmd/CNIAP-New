//! # TimescaleDB Flow Reader
//!
//! Fetch historical aggregated flows for analysis and prediction.

// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Decode nullable flow columns without panicking on SQLx type drift.
// REASON      : Runtime TimescaleDB metadata permits nullable flow fields while
//               the reader previously used panic-on-error row extraction.
// RISK        : Flow API output changes from a process panic to explicit nulls
//               for nullable telemetry values.
// MITIGATION  : Cast database numerics to stable SQL types, use fallible row
//               extraction, preserve nulls, and retain the existing field names.
// TESTING     : Required: targeted Rust reader tests, cargo test, clippy, fmt.
// APPROVAL    : Pending repository review.
// REF         : CNIAP-FLOW-READER-STABILITY-2026-08-29
// ============================================================

use chrono::{DateTime, Utc};
use dashmap::DashMap;
use sqlx::{Pool, Postgres, Row};
use std::net::IpAddr;
use std::sync::OnceLock;
use tracing::{info, warn};

/// Flow Reader for TimescaleDB
#[derive(Clone)]
pub struct FlowReader {
    pool: Pool<Postgres>,
}

static FLOW_TABLE_EXISTS: OnceLock<DashMap<String, bool>> = OnceLock::new();
static FLOW_HOURLY_AGG_EXISTS: OnceLock<DashMap<String, bool>> = OnceLock::new();

fn flow_table_exists_cache() -> &'static DashMap<String, bool> {
    FLOW_TABLE_EXISTS.get_or_init(DashMap::new)
}

fn flow_hourly_agg_exists_cache() -> &'static DashMap<String, bool> {
    FLOW_HOURLY_AGG_EXISTS.get_or_init(DashMap::new)
}

// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Distinguish a Timescale continuous aggregate from a legacy
//               ordinary materialized view with the same relation name.
// REASON      : The DEV database contains a stale ordinary flow_stats_hourly
//               view, and relation existence alone incorrectly selected it for
//               current prediction history.
// RISK        : A metadata lookup failure deliberately falls back to the raw
//               5-minute hypertable, increasing read cost but preserving data.
// MITIGATION  : Cache the explicit availability verdict and use the existing
//               raw query whenever the Timescale metadata cannot confirm a CAGG.
// TESTING     : Reader cache regression, live Timescale metadata inspection,
//               cargo fmt, cargo test, and clippy.
// APPROVAL    : Pending repository review.
// REF         : CNIAP-FLOW-HOURLY-AGGREGATE-2026-08-29
// ============================================================
fn cached_flow_hourly_aggregate() -> Option<bool> {
    flow_hourly_agg_exists_cache()
        .get("flow_stats_hourly")
        .map(|available| *available)
        .filter(|available| *available)
}

fn is_undefined_table(err: &sqlx::Error) -> bool {
    match err {
        sqlx::Error::Database(db_err) => db_err.code().is_some_and(|code| code == "42P01"),
        _ => false,
    }
}

#[derive(Debug)]
struct RecentFlow {
    time: DateTime<Utc>,
    src_ip: IpAddr,
    dst_ip: IpAddr,
    src_port: Option<i32>,
    dst_port: Option<i32>,
    protocol: Option<i16>,
    packets: Option<i64>,
    bytes: Option<i64>,
}

impl RecentFlow {
    fn into_json(self) -> serde_json::Value {
        serde_json::json!({
            "time": self.time,
            "src_ip": self.src_ip.to_string(),
            "dst_ip": self.dst_ip.to_string(),
            "src_port": self.src_port,
            "dst_port": self.dst_port,
            "protocol": self.protocol.map(i32::from),
            "packets": self.packets,
            "bytes": self.bytes,
        })
    }
}

impl FlowReader {
    async fn ensure_flow_table_exists(
        &self,
        table_name: &str,
        retention_interval: &str,
    ) -> Result<(), sqlx::Error> {
        if flow_table_exists_cache().contains_key(table_name) {
            return Ok(());
        }

        let regclass: Option<String> = sqlx::query_scalar("SELECT to_regclass($1)::text")
            .bind(format!("public.{table_name}"))
            .fetch_one(&self.pool)
            .await?;

        if regclass.is_some() {
            flow_table_exists_cache().insert(table_name.to_string(), true);
            return Ok(());
        }

        let create_stmt = match table_name {
            "flow_stats_1min" | "flow_stats_5min" => format!(
                r#"
                CREATE TABLE IF NOT EXISTS {table_name} (
                    time TIMESTAMPTZ NOT NULL,
                    src_ip INET NOT NULL,
                    dst_ip INET NOT NULL,
                    src_port INTEGER NOT NULL,
                    dst_port INTEGER NOT NULL,
                    protocol SMALLINT NOT NULL,
                    packets BIGINT NOT NULL,
                    bytes BIGINT NOT NULL,
                    flow_count INTEGER NOT NULL DEFAULT 1
                );
                "#,
            ),
            _ => return Ok(()),
        };

        sqlx::query(&create_stmt).execute(&self.pool).await?;

        let _ = sqlx::query(&format!(
            "SELECT create_hypertable('{}', 'time', if_not_exists => TRUE)",
            table_name
        ))
        .execute(&self.pool)
        .await;

        let _ = sqlx::query(&format!(
            "SELECT add_retention_policy('{}', INTERVAL '{}', if_not_exists => TRUE)",
            table_name, retention_interval
        ))
        .execute(&self.pool)
        .await;

        flow_table_exists_cache().insert(table_name.to_string(), true);
        info!(
            "{} was missing and has been recreated by FlowReader",
            table_name
        );
        Ok(())
    }

    async fn flow_hourly_aggregate_available(&self) -> Result<bool, sqlx::Error> {
        if let Some(available) = cached_flow_hourly_aggregate() {
            return Ok(available);
        }

        let available = match sqlx::query_scalar::<_, bool>(
            r#"
            SELECT EXISTS (
                SELECT 1
                FROM timescaledb_information.continuous_aggregates
                WHERE view_schema = $1 AND view_name = $2
            )
            "#,
        )
        .bind("public")
        .bind("flow_stats_hourly")
        .fetch_one(&self.pool)
        .await
        {
            Ok(available) => available,
            Err(error) => {
                warn!(
                    "flow_stats_hourly metadata lookup failed; using raw flow_stats_5min: {}",
                    error
                );
                false
            },
        };

        if available {
            flow_hourly_agg_exists_cache().insert("flow_stats_hourly".to_string(), true);
        } else {
            flow_hourly_agg_exists_cache().remove("flow_stats_hourly");
        }
        Ok(available)
    }

    /// Reuse an existing pool when the caller already owns the canonical DB handle.
    pub fn from_pool(pool: Pool<Postgres>) -> Self {
        Self { pool }
    }

    /// Get hourly traffic stats for the last N hours
    /// Returns a vector of (hour_bucket, total_bytes)
    pub async fn get_hourly_traffic_stats(
        &self,
        hours: i32,
    ) -> Result<Vec<(i32, f64)>, sqlx::Error> {
        if let Err(e) = self
            .ensure_flow_table_exists("flow_stats_5min", "30 days")
            .await
        {
            warn!(
                "flow_stats_5min is unavailable and auto-create failed; returning empty traffic history: {}",
                e
            );
            return Ok(Vec::new());
        }

        let use_hourly_aggregate = self.flow_hourly_aggregate_available().await?;

        let query = if use_hourly_aggregate {
            // [2026-06-06] Codex
            // CHANGE  : Use a hybrid hourly query that preserves exact 24h semantics.
            // REASON  : The hourly aggregate is much cheaper for full buckets, but the
            //           leading partial bucket still needs raw 5min data to match the
            //           legacy window results exactly.
            // IMPACT  : Prediction-read latency, DB I/O, and query correctness.
            // REF     : backend/alembic/versions/2026_06_06_0900-add_flow_stats_hourly_aggregate.py
            format!(
                r#"
                SELECT
                    extract(hour from hour_bucket)::int as hour_of_day,
                    COALESCE(total_bytes, 0)::double precision as total_bytes
                FROM (
                    SELECT
                        time_bucket('1 hour', time) AS hour_bucket,
                        COALESCE(SUM(bytes), 0)::BIGINT AS total_bytes
                    FROM flow_stats_5min
                    WHERE time > NOW() - INTERVAL '{} hours'
                      AND time < date_trunc('hour', NOW() - INTERVAL '{} hours') + INTERVAL '1 hour'
                    GROUP BY hour_bucket
                    UNION ALL
                    SELECT hour_bucket, total_bytes
                    FROM flow_stats_hourly
                    WHERE hour_bucket >= date_trunc('hour', NOW() - INTERVAL '{} hours') + INTERVAL '1 hour'
                      AND hour_bucket <= date_trunc('hour', NOW())
                ) merged
                ORDER BY hour_bucket ASC
                "#,
                hours, hours, hours
            )
        } else {
            format!(
                r#"
                SELECT
                    extract(hour from hour_bucket)::int as hour_of_day,
                    COALESCE(SUM(bytes), 0)::double precision as total_bytes
                FROM (
                    SELECT time_bucket('1 hour', time) AS hour_bucket, bytes
                    FROM flow_stats_5min
                    WHERE time > NOW() - INTERVAL '{} hours'
                ) hourly
                GROUP BY hour_bucket
                ORDER BY hour_bucket ASC
                "#,
                hours
            )
        };

        let rows = match sqlx::query(&query).fetch_all(&self.pool).await {
            Ok(rows) => rows,
            Err(e) if use_hourly_aggregate && is_undefined_table(&e) => {
                warn!("flow_stats_hourly is missing; falling back to flow_stats_5min");
                let fallback_query = format!(
                    r#"
                    SELECT
                        extract(hour from hour_bucket)::int as hour_of_day,
                        COALESCE(SUM(bytes), 0)::double precision as total_bytes
                    FROM (
                        SELECT time_bucket('1 hour', time) AS hour_bucket, bytes
                        FROM flow_stats_5min
                        WHERE time > NOW() - INTERVAL '{} hours'
                    ) hourly
                    GROUP BY hour_bucket
                    ORDER BY hour_bucket ASC
                    "#,
                    hours
                );
                sqlx::query(&fallback_query).fetch_all(&self.pool).await?
            },
            Err(e) if is_undefined_table(&e) => {
                warn!("flow_stats_5min is missing; returning empty traffic history");
                return Ok(Vec::new());
            },
            Err(e) => return Err(e),
        };

        let mut stats = Vec::new();
        for row in rows {
            let hour: i32 = row.get("hour_of_day");
            let bytes: f64 = row.get("total_bytes");

            stats.push((hour, bytes));
        }

        Ok(stats)
    }

    /// [NEW] Get hourly device metrics for Holt-Winters
    pub async fn get_device_metrics_history(
        &self,
        device_id: i32,
        hours: i32,
    ) -> Result<Vec<f64>, sqlx::Error> {
        // Fetch last N hours of speed_in, aggregated by hour
        // AVG returns numeric, cast to double precision for f64 mapping
        let query = format!(
            r#"
            SELECT 
                date_trunc('hour', time) as hour_bucket,
                CAST(AVG(speed_in) AS DOUBLE PRECISION) as avg_speed
            FROM device_metrics
            WHERE device_id = $1
              AND time > NOW() - INTERVAL '{} hours'
            GROUP BY hour_bucket
            ORDER BY hour_bucket ASC
            "#,
            hours
        );

        let rows = sqlx::query(&query)
            .bind(device_id)
            .fetch_all(&self.pool)
            .await?;

        let mut series = Vec::new();
        for row in rows {
            // speed_in is int (bps) in DB, usually fitting in i64, scan as f64 locally
            // Note: DB type is int, so we get i64/i32. But AVG returns numeric/decimal.
            // Sqlx maps numeric to bigdecimal or we can cast in SQL.
            // Let's cast to float in SQL for safety.
            let val: Option<f64> = row.get("avg_speed");
            // Handle nulls as 0.0
            series.push(val.unwrap_or(0.0));
        }

        Ok(series)
    }

    /// Get recent flows from the database (aggregated)
    pub async fn get_recent_flows(
        &self,
        limit: i32,
    ) -> Result<Vec<serde_json::Value>, sqlx::Error> {
        if let Err(e) = self
            .ensure_flow_table_exists("flow_stats_1min", "7 days")
            .await
        {
            warn!(
                "flow_stats_1min is unavailable and auto-create failed; returning empty recent flows: {}",
                e
            );
            return Ok(Vec::new());
        }

        let query = r#"
            SELECT 
                time, src_ip, dst_ip,
                src_port::integer AS src_port,
                dst_port::integer AS dst_port,
                protocol::smallint AS protocol,
                packets::bigint AS packets,
                bytes::bigint AS bytes
            FROM flow_stats_1min
            ORDER BY time DESC
            LIMIT $1
            "#
        .to_string();

        let rows = match sqlx::query(&query).bind(limit).fetch_all(&self.pool).await {
            Ok(rows) => rows,
            Err(e) if is_undefined_table(&e) => {
                warn!("flow_stats_1min is missing; returning empty recent flows");
                return Ok(Vec::new());
            },
            Err(e) => return Err(e),
        };

        let mut flows = Vec::new();
        for row in rows {
            let flow = RecentFlow {
                time: row.try_get("time")?,
                src_ip: row.try_get("src_ip")?,
                dst_ip: row.try_get("dst_ip")?,
                src_port: row.try_get("src_port")?,
                dst_port: row.try_get("dst_port")?,
                protocol: row.try_get("protocol")?,
                packets: row.try_get("packets")?,
                bytes: row.try_get("bytes")?,
            };

            flows.push(flow.into_json());
        }

        Ok(flows)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;
    use serde_json::Value;
    use std::net::{IpAddr, Ipv4Addr};

    #[test]
    fn recent_flow_json_preserves_nullable_columns_and_protocol_value() {
        let flow = RecentFlow {
            time: Utc.with_ymd_and_hms(2026, 8, 29, 0, 0, 0).unwrap(),
            src_ip: IpAddr::V4(Ipv4Addr::new(192, 0, 2, 10)),
            dst_ip: IpAddr::V4(Ipv4Addr::new(198, 51, 100, 20)),
            src_port: Some(443),
            dst_port: None,
            protocol: Some(6_i16),
            packets: None,
            bytes: Some(1024),
        };

        let encoded = flow.into_json();

        assert_eq!(encoded["src_port"], 443);
        assert_eq!(encoded["protocol"], 6);
        assert_eq!(encoded["bytes"], 1024);
        assert_eq!(encoded["dst_port"], Value::Null);
        assert_eq!(encoded["packets"], Value::Null);
    }

    // ============================================================
    // CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    // ============================================================
    // [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE      : Verify the hourly aggregate availability cache does not pin
    //               a negative metadata result.
    // REASON      : A legacy ordinary materialized view named flow_stats_hourly
    //               was being treated as a live continuous aggregate, causing
    //               stale prediction history to bypass the raw-flow fallback.
    // RISK        : Caching a negative result permanently would keep a repaired
    //               database on the slower raw path until the process restarts.
    // MITIGATION  : Cache only confirmed positive metadata; unavailable or
    //               transient states are rechecked on the next read.
    // TESTING     : This regression test must fail before the cache helper exists;
    //               cargo fmt, cargo test, and clippy remain required.
    // APPROVAL    : Pending repository review.
    // REF         : CNIAP-FLOW-HOURLY-AGGREGATE-2026-08-29
    // ============================================================
    #[test]
    fn hourly_aggregate_cache_does_not_pin_unavailable_state() {
        let cache = flow_hourly_agg_exists_cache();
        cache.insert("flow_stats_hourly".to_string(), false);

        assert_eq!(cached_flow_hourly_aggregate(), None);

        cache.insert("flow_stats_hourly".to_string(), true);
        assert_eq!(cached_flow_hourly_aggregate(), Some(true));

        cache.remove("flow_stats_hourly");
    }
}
