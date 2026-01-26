//! # TimescaleDB Flow Writer
//!
//! Batch insert of aggregated flows into TimescaleDB hypertables.
//! Optimized for 50K+ inserts/second.

use sqlx::{Pool, Postgres, postgres::PgPoolOptions};
use tracing::info;

use crate::aggregator::{AggregatedFlow, AggregationResult, WindowType};

/// Database configuration
pub struct DbConfig {
    pub url: String,
    pub max_connections: u32,
    pub batch_size: usize,
}

impl Default for DbConfig {
    fn default() -> Self {
        Self {
            url: "postgres://campus_nms:campus_nms@db:5432/campus_nms".to_string(),
            max_connections: 5, // [OPTIMIZATION] Reduced from 10 to 5
            batch_size: 1000,
        }
    }
}

/// Flow Writer for TimescaleDB
pub struct FlowWriter {
    pool: Pool<Postgres>,
    batch_size: usize,
}

impl FlowWriter {
    /// Create a new writer with connection pool
    pub async fn new(config: DbConfig) -> Result<Self, sqlx::Error> {
        let pool = PgPoolOptions::new()
            .max_connections(config.max_connections)
            .connect(&config.url)
            .await?;

        info!("Connected to TimescaleDB");

        Ok(Self {
            pool,
            batch_size: config.batch_size,
        })
    }

    /// Write aggregated flows to database
    pub async fn write_flows(&self, result: &AggregationResult) -> Result<usize, sqlx::Error> {
        let table = match result.window_type {
            WindowType::OneMinute => "flow_stats_1min",
            WindowType::FiveMinute => "flow_stats_5min",
        };

        let mut written = 0;

        // Process in batches
        for chunk in result.flows.chunks(self.batch_size) {
            written += self.insert_batch(table, chunk).await?;
        }

        info!("Wrote {} flows to {}", written, table);
        Ok(written)
    }

    async fn insert_batch(
        &self,
        table: &str,
        flows: &[AggregatedFlow],
    ) -> Result<usize, sqlx::Error> {
        if flows.is_empty() {
            return Ok(0);
        }

        // Build bulk insert query
        let mut query = format!(
            "INSERT INTO {} (time, src_ip, dst_ip, src_port, dst_port, protocol, packets, bytes, flow_count) VALUES ",
            table
        );

        let mut values = Vec::new();
        for (i, flow) in flows.iter().enumerate() {
            if let Some(ref key) = flow.key {
                if i > 0 {
                    query.push_str(", ");
                }
                query.push_str(&format!(
                    "(NOW(), '{}', '{}', {}, {}, {}, {}, {}, {})",
                    key.src_ip,
                    key.dst_ip,
                    key.src_port,
                    key.dst_port,
                    key.protocol,
                    flow.packets,
                    flow.bytes,
                    flow.flow_count
                ));
                values.push(());
            }
        }

        if values.is_empty() {
            return Ok(0);
        }

        query.push_str(" ON CONFLICT DO NOTHING");

        sqlx::query(&query).execute(&self.pool).await?;

        Ok(values.len())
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
                flow_count INTEGER NOT NULL DEFAULT 1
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
                flow_count INTEGER NOT NULL DEFAULT 1
            );
        "#,
        )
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
            "SELECT create_hypertable('flow_stats_1min', 'time', if_not_exists => TRUE)",
        )
        .execute(&self.pool)
        .await;

        let _ = sqlx::query(
            "SELECT create_hypertable('flow_stats_5min', 'time', if_not_exists => TRUE)",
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

        // [NEW] Create DNS logs table (Syslog Service)
        // Missing from Alembic, so we initialize it here to prevent crashes
        sqlx::query(
            r#"
            CREATE TABLE IF NOT EXISTS traffic_dns_logs (
                timestamp TIMESTAMPTZ NOT NULL,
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

        // [NEW] Create traffic_dns_hourly Continuous Aggregate
        // Maps to backend DNSTopDomainsHourly model
        // We use a Materialized View for high-performance querying
        sqlx::query(
            r#"
            CREATE MATERIALIZED VIEW IF NOT EXISTS traffic_dns_hourly
            WITH (timescaledb.continuous) AS
            SELECT
                time_bucket('1 hour', timestamp) as hour,
                domain,
                'Uncategorized' as category,
                count(*) as hit_count,
                count(DISTINCT client_ip) as unique_clients,
                0::bigint as bytes_estimate
            FROM traffic_dns_logs
            GROUP BY hour, domain;
            "#,
        )
        .execute(&self.pool)
        .await?;

        // Add refresh policy for the view (refresh every hour)
        let _ = sqlx::query(
            "SELECT add_continuous_aggregate_policy('traffic_dns_hourly',
                start_offset => INTERVAL '3 days',
                end_offset => INTERVAL '1 hour',
                schedule_interval => INTERVAL '1 hour',
                if_not_exists => TRUE)",
        )
        .execute(&self.pool)
        .await;

        info!("Flow tables & DNS views initialized");
        Ok(())
    }
}
