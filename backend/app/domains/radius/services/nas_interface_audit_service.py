# [DATE: 2026-07-16] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Centralize bounded, idempotent monthly NAS interface audit aggregation.
# REASON  : A global raw-telemetry scan exceeded the production database timeout; monthly audit must remain accurate and runnable.
# IMPACT  : TimescaleDB raw telemetry -> durable monthly audit ledger.
# REF     : NAS-INTERFACE-AUDIT-PERSISTENCE-2026-07-16

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession


def _month_start(value: datetime) -> datetime:
    return value.replace(day=1, hour=0, minute=0, second=0, microsecond=0)


def _previous_month_start(value: datetime) -> datetime:
    current_month_start = _month_start(value)
    if current_month_start.month == 1:
        return current_month_start.replace(year=current_month_start.year - 1, month=12)
    return current_month_start.replace(month=current_month_start.month - 1)


def _next_month_start(year: int, month: int) -> datetime:
    if month == 12:
        return datetime(year + 1, 1, 1, tzinfo=UTC)
    return datetime(year, month + 1, 1, tzinfo=UTC)


async def refresh_monthly_interface_stats(
    session: AsyncSession,
    *,
    now: datetime | None = None,
) -> dict[str, int]:
    """Upsert durable monthly interface usage from bounded daily raw scans.

    The telemetry hypertable has small chunks, so scanning one port across a
    month exceeds the database command timeout. Each statement instead scans
    all active monitored ports for at most one target day plus one lookback day.
    """
    effective_now = now or datetime.now(UTC)
    if effective_now.tzinfo is None:
        effective_now = effective_now.replace(tzinfo=UTC)

    monitoring_result = await session.execute(
        text(
            """
            SELECT nas_id, interface_index
            FROM nas_interface_monitoring
            WHERE is_enabled IS TRUE
              AND monitor_bandwidth IS TRUE
            LIMIT 1
            """,
        ),
    )
    if monitoring_result.fetchone() is None:
        return {"buckets_refreshed": 0}

    current_month_start = _month_start(effective_now)
    month_starts = [current_month_start]
    if effective_now.day <= 7:
        month_starts.insert(0, _previous_month_start(effective_now))

    updated_count = 0
    for month_start in month_starts:
        year = month_start.year
        month = month_start.month
        month_end = _next_month_start(year, month)
        period_end = min(month_end, effective_now)
        monthly_rows: dict[tuple[int, int], dict[str, Any]] = {}
        day_start = month_start

        while day_start < period_end:
            day_end = min(day_start + timedelta(days=1), period_end)
            lookback_start = day_start - timedelta(days=1)
            daily_result = await session.execute(
                text(
                    """
                    WITH samples AS (
                        SELECT
                            telemetry.nas_id,
                            telemetry.interface_index,
                            telemetry.timestamp,
                            telemetry.if_in_octets,
                            telemetry.if_out_octets,
                            telemetry.throughput_in_bps,
                            telemetry.throughput_out_bps,
                            telemetry.bandwidth_utilization_pct
                        FROM nas_interface_telemetry AS telemetry
                        INNER JOIN nas_interface_monitoring AS monitoring
                            ON monitoring.nas_id = telemetry.nas_id
                           AND monitoring.interface_index = telemetry.interface_index
                        WHERE monitoring.is_enabled IS TRUE
                          AND monitoring.monitor_bandwidth IS TRUE
                          AND telemetry.timestamp >= :lookback_start
                          AND telemetry.timestamp < :day_end
                          AND telemetry.if_in_octets IS NOT NULL
                          AND telemetry.if_out_octets IS NOT NULL
                    ), deltas AS (
                        SELECT
                            nas_id,
                            interface_index,
                            timestamp,
                            CASE
                                WHEN if_in_octets >= LAG(if_in_octets) OVER (
                                    PARTITION BY nas_id, interface_index
                                    ORDER BY timestamp
                                ) THEN if_in_octets - LAG(if_in_octets) OVER (
                                    PARTITION BY nas_id, interface_index
                                    ORDER BY timestamp
                                )
                                ELSE 0
                            END AS bytes_in,
                            CASE
                                WHEN if_out_octets >= LAG(if_out_octets) OVER (
                                    PARTITION BY nas_id, interface_index
                                    ORDER BY timestamp
                                ) THEN if_out_octets - LAG(if_out_octets) OVER (
                                    PARTITION BY nas_id, interface_index
                                    ORDER BY timestamp
                                )
                                ELSE 0
                            END AS bytes_out,
                            throughput_in_bps,
                            throughput_out_bps,
                            bandwidth_utilization_pct
                        FROM samples
                    )
                    SELECT
                        nas_id,
                        interface_index,
                        COALESCE(SUM(bytes_in), 0)::bigint AS total_in,
                        COALESCE(SUM(bytes_out), 0)::bigint AS total_out,
                        COALESCE(AVG(throughput_in_bps), 0) / 1000000.0 AS avg_in_mbps,
                        COALESCE(AVG(throughput_out_bps), 0) / 1000000.0 AS avg_out_mbps,
                        COALESCE(MAX(throughput_in_bps), 0) / 1000000.0 AS peak_in_mbps,
                        COALESCE(MAX(throughput_out_bps), 0) / 1000000.0 AS peak_out_mbps,
                        COALESCE(AVG(bandwidth_utilization_pct), 0) AS avg_util,
                        COALESCE(MAX(bandwidth_utilization_pct), 0) AS peak_util,
                        COUNT(*)::int AS sample_count,
                        MIN(timestamp) AS first_sample_at,
                        MAX(timestamp) AS last_sample_at
                    FROM deltas
                    WHERE timestamp >= :day_start
                    GROUP BY nas_id, interface_index
                    """,
                ),
                {
                    "lookback_start": lookback_start,
                    "day_start": day_start,
                    "day_end": day_end,
                },
            )

            for row in daily_result.fetchall():
                sample_count = int(row.sample_count or 0)
                if sample_count == 0:
                    continue

                key = (int(row.nas_id), int(row.interface_index))
                stats = monthly_rows.setdefault(
                    key,
                    {
                        "total_in": 0,
                        "total_out": 0,
                        "weighted_avg_in": 0.0,
                        "weighted_avg_out": 0.0,
                        "weighted_avg_util": 0.0,
                        "peak_in": 0.0,
                        "peak_out": 0.0,
                        "peak_util": 0.0,
                        "sample_count": 0,
                        "first_sample_at": row.first_sample_at,
                        "last_sample_at": row.last_sample_at,
                    },
                )
                stats["total_in"] += int(row.total_in or 0)
                stats["total_out"] += int(row.total_out or 0)
                stats["weighted_avg_in"] += float(row.avg_in_mbps or 0) * sample_count
                stats["weighted_avg_out"] += float(row.avg_out_mbps or 0) * sample_count
                stats["weighted_avg_util"] += float(row.avg_util or 0) * sample_count
                stats["peak_in"] = max(stats["peak_in"], float(row.peak_in_mbps or 0))
                stats["peak_out"] = max(stats["peak_out"], float(row.peak_out_mbps or 0))
                stats["peak_util"] = max(stats["peak_util"], float(row.peak_util or 0))
                stats["sample_count"] += sample_count
                stats["first_sample_at"] = min(stats["first_sample_at"], row.first_sample_at)
                stats["last_sample_at"] = max(stats["last_sample_at"], row.last_sample_at)

            day_start += timedelta(days=1)

        for (nas_id, interface_index), stats in monthly_rows.items():
            sample_count = stats["sample_count"]
            await session.execute(
                text(
                    """
                    INSERT INTO nas_interface_monthly_stats (
                        nas_id, interface_index, interface_name, year, month,
                        total_bytes_in, total_bytes_out,
                        avg_throughput_in_mbps, avg_throughput_out_mbps,
                        peak_throughput_in_mbps, peak_throughput_out_mbps,
                        avg_utilization_pct, peak_utilization_pct, sample_count,
                        first_sample_at, last_sample_at, source, computed_at
                    ) VALUES (
                        :nas_id, :interface_index,
                        (SELECT interface_name FROM nas_interface_monitoring
                         WHERE nas_id = :nas_id AND interface_index = :interface_index LIMIT 1),
                        :year, :month, :total_in, :total_out, :avg_in, :avg_out,
                        :peak_in, :peak_out, :avg_util, :peak_util, :sample_count,
                        :first_sample_at, :last_sample_at, 'counter_delta', NOW()
                    )
                    ON CONFLICT (nas_id, interface_index, year, month)
                    DO UPDATE SET
                        interface_name = EXCLUDED.interface_name,
                        total_bytes_in = EXCLUDED.total_bytes_in,
                        total_bytes_out = EXCLUDED.total_bytes_out,
                        avg_throughput_in_mbps = EXCLUDED.avg_throughput_in_mbps,
                        avg_throughput_out_mbps = EXCLUDED.avg_throughput_out_mbps,
                        peak_throughput_in_mbps = EXCLUDED.peak_throughput_in_mbps,
                        peak_throughput_out_mbps = EXCLUDED.peak_throughput_out_mbps,
                        avg_utilization_pct = EXCLUDED.avg_utilization_pct,
                        peak_utilization_pct = EXCLUDED.peak_utilization_pct,
                        sample_count = EXCLUDED.sample_count,
                        first_sample_at = EXCLUDED.first_sample_at,
                        last_sample_at = EXCLUDED.last_sample_at,
                        source = EXCLUDED.source,
                        computed_at = EXCLUDED.computed_at
                    """,
                ),
                {
                    "nas_id": nas_id,
                    "interface_index": interface_index,
                    "year": year,
                    "month": month,
                    "total_in": stats["total_in"],
                    "total_out": stats["total_out"],
                    "avg_in": round(stats["weighted_avg_in"] / sample_count, 2),
                    "avg_out": round(stats["weighted_avg_out"] / sample_count, 2),
                    "peak_in": round(stats["peak_in"], 2),
                    "peak_out": round(stats["peak_out"], 2),
                    "avg_util": round(stats["weighted_avg_util"] / sample_count, 2),
                    "peak_util": round(stats["peak_util"], 2),
                    "sample_count": sample_count,
                    "first_sample_at": stats["first_sample_at"],
                    "last_sample_at": stats["last_sample_at"],
                },
            )
            updated_count += 1

    return {"buckets_refreshed": updated_count}
