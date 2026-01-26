//! # TimescaleDB Flow Reader
//!
//! Fetch historical aggregated flows for analysis and prediction.

use super::writer::DbConfig;
use chrono::Utc;
use sqlx::{Pool, Postgres, Row, postgres::PgPoolOptions};
use tracing::info;

/// Flow Reader for TimescaleDB
#[derive(Clone)]
pub struct FlowReader {
    pool: Pool<Postgres>,
}

impl FlowReader {
    /// Create a new reader with connection pool
    pub async fn new(config: DbConfig) -> Result<Self, sqlx::Error> {
        let pool = PgPoolOptions::new()
            .max_connections(config.max_connections)
            .connect(&config.url)
            .await?;

        info!("FlowReader connected to TimescaleDB");

        Ok(Self { pool })
    }

    /// Get hourly traffic stats for the last N hours
    /// Returns a vector of (hour_bucket, total_bytes)
    pub async fn get_hourly_traffic_stats(
        &self,
        hours: i32,
    ) -> Result<Vec<(i32, f64)>, sqlx::Error> {
        // Query leveraging TimescaleDB's time_bucket if available, or standard date_trunc
        // We aggregate both 1min and 5min tables to get a complete picture if needed,
        // but typically 5min is enough for hourly trends.
        // For simplicity and speed, we query flow_stats_5min.

        let query = format!(
            r#"
            SELECT 
                extract(hour from time) as hour_of_day,
                SUM(bytes) as total_bytes
            FROM flow_stats_5min
            WHERE time > NOW() - INTERVAL '{} hours'
            GROUP BY extract(hour from time)
            ORDER BY hour_of_day ASC
            "#,
            hours
        );

        let rows = sqlx::query(&query).fetch_all(&self.pool).await?;

        let mut stats = Vec::new();
        for row in rows {
            let hour: f64 = row.get("hour_of_day");
            // bytes can be huge, cast to f64 for scientific calc
            let bytes: i64 = row.get("total_bytes");

            stats.push((hour as i32, bytes as f64));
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
        let query = r#"
            SELECT 
                time, src_ip, dst_ip, src_port, dst_port,
                protocol, packets, bytes
            FROM flow_stats_1min
            ORDER BY time DESC
            LIMIT $1
            "#
        .to_string();

        let rows = sqlx::query(&query)
            .bind(limit)
            .fetch_all(&self.pool)
            .await?;

        let mut flows = Vec::new();
        for row in rows {
            let time: chrono::DateTime<Utc> = row.get("time");
            let src_ip: std::net::IpAddr = row.get("src_ip");
            let dst_ip: std::net::IpAddr = row.get("dst_ip");
            let src_port: i32 = row.get("src_port");
            let dst_port: i32 = row.get("dst_port");
            let protocol: i32 = row.get("protocol");
            let packets: i64 = row.get("packets");
            let bytes: i64 = row.get("bytes");

            flows.push(serde_json::json!({
                "time": time,
                "src_ip": src_ip.to_string(),
                "dst_ip": dst_ip.to_string(),
                "src_port": src_port,
                "dst_port": dst_port,
                "protocol": protocol,
                "packets": packets,
                "bytes": bytes,
            }));
        }

        Ok(flows)
    }
}
