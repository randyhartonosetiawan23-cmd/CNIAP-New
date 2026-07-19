"""[2026-07-17] CNIAP-NAS-DAILY-LEDGER-V2
CHANGE  : Durable daily byte ledger aggregation service.
REASON  : Monthly totals must survive raw retention; daily = atomic unit of truth.
IMPACT  : nas_interface_daily_usage_v2, monthly aggregation, CSV export, SLA.
REF     : ADR-001-nas-read-model-v2-daily-ledger
"""

from __future__ import annotations

import structlog
from datetime import UTC, datetime, timedelta
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

logger = structlog.get_logger("nas.daily_ledger")

# Grace period: 4 hours after midnight UTC before finalizing a day
_FINALIZATION_GRACE_HOURS = 4

# Expected samples per day at 5-minute intervals
_EXPECTED_SAMPLES_PER_DAY = 288

# 32-bit counter max
_COUNTER_32_BIT_MAX = 2**32


def _day_start(value: datetime) -> datetime:
    """Return midnight UTC of the given day."""
    return value.replace(hour=0, minute=0, second=0, microsecond=0)


def _is_finalizable(day_bucket: datetime, now: datetime) -> bool:
    """Check if a day is past the grace period and can be finalized."""
    grace_end = day_bucket + timedelta(days=1, hours=_FINALIZATION_GRACE_HOURS)
    return now >= grace_end


async def compute_daily_ledger(
    session: AsyncSession,
    *,
    target_date: datetime | None = None,
    finalize: bool = True,
) -> dict[str, int]:
    """Compute and upsert daily byte ledger for all monitored interfaces.

    For each (nas_id, interface_index, day):
    1. Read raw telemetry samples for the day (+ lookback day for first delta).
    2. Compute byte deltas with counter reset/wrap detection.
    3. Upsert into nas_interface_daily_usage_v2.
    4. Optionally finalize past-day rows (set finalized_at).

    Returns summary dict with counts.
    """
    effective_now = target_date or datetime.now(UTC)
    if effective_now.tzinfo is None:
        effective_now = effective_now.replace(tzinfo=UTC)

    target_day = _day_start(effective_now)

    # Process current day and yesterday (for cross-midnight deltas)
    days_to_process = [target_day]
    if target_day.day > 1 or target_day.month > 1:
        days_to_process.insert(0, target_day - timedelta(days=1))
    else:
        # Edge case: Jan 1 -> process Dec 31 of previous year
        days_to_process.insert(0, target_day - timedelta(days=1))

    upserted = 0
    finalized = 0

    for day_start in days_to_process:
        day_end = day_start + timedelta(days=1)
        lookback_start = day_start - timedelta(days=1)

        # Aggregate raw telemetry into daily buckets
        result = await session.execute(
            text("""
                WITH samples AS (
                    SELECT
                        t.nas_id,
                        t.interface_index,
                        t.timestamp,
                        t.if_in_octets,
                        t.if_out_octets,
                        t.throughput_in_bps,
                        t.throughput_out_bps,
                        t.bandwidth_utilization_pct
                    FROM nas_interface_telemetry AS t
                    INNER JOIN nas_interface_monitoring AS m
                        ON m.nas_id = t.nas_id
                       AND m.interface_index = t.interface_index
                    WHERE m.is_enabled IS TRUE
                      AND m.monitor_bandwidth IS TRUE
                      AND t.timestamp >= :lookback_start
                      AND t.timestamp < :day_end
                      AND t.if_in_octets IS NOT NULL
                      AND t.if_out_octets IS NOT NULL
                ),
                deltas AS (
                    SELECT
                        nas_id,
                        interface_index,
                        timestamp,
                        if_in_octets,
                        if_out_octets,
                        CASE
                            WHEN if_in_octets >= LAG(if_in_octets) OVER (
                                PARTITION BY nas_id, interface_index ORDER BY timestamp
                            ) THEN if_in_octets - LAG(if_in_octets) OVER (
                                PARTITION BY nas_id, interface_index ORDER BY timestamp
                            )
                            ELSE 0
                        END AS bytes_in_delta,
                        CASE
                            WHEN if_out_octets >= LAG(if_out_octets) OVER (
                                PARTITION BY nas_id, interface_index ORDER BY timestamp
                            ) THEN if_out_octets - LAG(if_out_octets) OVER (
                                PARTITION BY nas_id, interface_index ORDER BY timestamp
                            )
                            ELSE 0
                        END AS bytes_out_delta,
                        -- Detect 32-bit counter wrap
                        CASE
                            WHEN if_in_octets < LAG(if_in_octets) OVER (
                                PARTITION BY nas_id, interface_index ORDER BY timestamp
                            )
                            AND (LAG(if_in_octets) OVER (
                                PARTITION BY nas_id, interface_index ORDER BY timestamp
                            ) - if_in_octets) > :counter_32_max_half
                            THEN 1
                            ELSE 0
                        END AS in_wrap,
                        CASE
                            WHEN if_out_octets < LAG(if_out_octets) OVER (
                                PARTITION BY nas_id, interface_index ORDER BY timestamp
                            )
                            AND (LAG(if_out_octets) OVER (
                                PARTITION BY nas_id, interface_index ORDER BY timestamp
                            ) - if_out_octets) > :counter_32_max_half
                            THEN 1
                            ELSE 0
                        END AS out_wrap,
                        -- Detect reset (throughput drops to near-zero then recovers)
                        CASE
                            WHEN LAG(throughput_in_bps) OVER (
                                PARTITION BY nas_id, interface_index ORDER BY timestamp
                            ) > 0
                            AND throughput_in_bps = 0
                            THEN 1
                            ELSE 0
                        END AS reset_detected,
                        throughput_in_bps,
                        throughput_out_bps,
                        bandwidth_utilization_pct
                    FROM samples
                )
                SELECT
                    nas_id,
                    interface_index,
                    -- Only count samples within the target day
                    COALESCE(SUM(CASE WHEN timestamp >= :day_start THEN bytes_in_delta ELSE 0 END), 0)::bigint AS total_in,
                    COALESCE(SUM(CASE WHEN timestamp >= :day_start THEN bytes_out_delta ELSE 0 END), 0)::bigint AS total_out,
                    COALESCE(AVG(CASE WHEN timestamp >= :day_start THEN throughput_in_bps END), 0) AS avg_in_bps,
                    COALESCE(AVG(CASE WHEN timestamp >= :day_start THEN throughput_out_bps END), 0) AS avg_out_bps,
                    COALESCE(MAX(CASE WHEN timestamp >= :day_start THEN throughput_in_bps END), 0) AS peak_in_bps,
                    COALESCE(MAX(CASE WHEN timestamp >= :day_start THEN throughput_out_bps END), 0) AS peak_out_bps,
                    COALESCE(AVG(CASE WHEN timestamp >= :day_start THEN bandwidth_utilization_pct END), 0) AS avg_util,
                    COALESCE(MAX(CASE WHEN timestamp >= :day_start THEN bandwidth_utilization_pct END), 0) AS peak_util,
                    COUNT(CASE WHEN timestamp >= :day_start THEN 1 END)::int AS sample_count,
                    SUM(CASE WHEN timestamp >= :day_start THEN in_wrap ELSE 0 END)::int AS wrap_count,
                    SUM(CASE WHEN timestamp >= :day_start THEN reset_detected ELSE 0 END)::int AS reset_count,
                    MIN(CASE WHEN timestamp >= :day_start THEN timestamp END) AS first_sample_at,
                    MAX(CASE WHEN timestamp >= :day_start THEN timestamp END) AS last_sample_at
                FROM deltas
                GROUP BY nas_id, interface_index
            """),
            {
                "lookback_start": lookback_start,
                "day_start": day_start,
                "day_end": day_end,
                "counter_32_max_half": _COUNTER_32_BIT_MAX // 2,
            },
        )

        for row in result.fetchall():
            sample_count = int(row.sample_count or 0)
            if sample_count == 0:
                continue

            nas_id = int(row.nas_id)
            iface_idx = int(row.interface_index)

            # Determine quality state
            coverage_pct = (sample_count / _EXPECTED_SAMPLES_PER_DAY) * 100
            if coverage_pct >= 90:
                quality = "complete"
            elif coverage_pct >= 50:
                quality = "partial"
            else:
                quality = "sparse"

            # Coverage in seconds (assuming ~5-min intervals)
            coverage_sec = sample_count * 300

            # Finalize if past grace period
            finalization = None
            if finalize and _is_finalizable(day_start, effective_now):
                finalization = effective_now

            await session.execute(
                text("""
                    INSERT INTO nas_interface_daily_usage_v2 (
                        nas_id, interface_index, day_bucket,
                        total_bytes_in, total_bytes_out,
                        avg_throughput_in_bps, avg_throughput_out_bps,
                        peak_throughput_in_bps, peak_throughput_out_bps,
                        avg_utilization_pct, peak_utilization_pct,
                        sample_count, expected_samples, coverage_seconds,
                        first_sample_at, last_sample_at,
                        reset_count, wrap_count,
                        quality_state, calculation_version, source,
                        finalized_at
                    ) VALUES (
                        :nas_id, :interface_index, :day_bucket,
                        :total_in, :total_out,
                        :avg_in_bps, :avg_out_bps,
                        :peak_in_bps, :peak_out_bps,
                        :avg_util, :peak_util,
                        :sample_count, :expected_samples, :coverage_sec,
                        :first_sample_at, :last_sample_at,
                        :reset_count, :wrap_count,
                        :quality, 'v1', 'raw_telemetry',
                        :finalized_at
                    )
                    ON CONFLICT (nas_id, interface_index, day_bucket)
                    DO UPDATE SET
                        total_bytes_in = EXCLUDED.total_bytes_in,
                        total_bytes_out = EXCLUDED.total_bytes_out,
                        avg_throughput_in_bps = EXCLUDED.avg_throughput_in_bps,
                        avg_throughput_out_bps = EXCLUDED.avg_throughput_out_bps,
                        peak_throughput_in_bps = EXCLUDED.peak_throughput_in_bps,
                        peak_throughput_out_bps = EXCLUDED.peak_throughput_out_bps,
                        avg_utilization_pct = EXCLUDED.avg_utilization_pct,
                        peak_utilization_pct = EXCLUDED.peak_utilization_pct,
                        sample_count = EXCLUDED.sample_count,
                        coverage_seconds = EXCLUDED.coverage_seconds,
                        first_sample_at = EXCLUDED.first_sample_at,
                        last_sample_at = EXCLUDED.last_sample_at,
                        reset_count = EXCLUDED.reset_count,
                        wrap_count = EXCLUDED.wrap_count,
                        quality_state = EXCLUDED.quality_state,
                        source = EXCLUDED.source,
                        finalized_at = COALESCE(EXCLUDED.finalized_at, nas_interface_daily_usage_v2.finalized_at)
                """),
                {
                    "nas_id": nas_id,
                    "interface_index": iface_idx,
                    "day_bucket": day_start,
                    "total_in": int(row.total_in or 0),
                    "total_out": int(row.total_out or 0),
                    "avg_in_bps": round(float(row.avg_in_bps or 0), 2),
                    "avg_out_bps": round(float(row.avg_out_bps or 0), 2),
                    "peak_in_bps": round(float(row.peak_in_bps or 0), 2),
                    "peak_out_bps": round(float(row.peak_out_bps or 0), 2),
                    "avg_util": round(float(row.avg_util or 0), 2),
                    "peak_util": round(float(row.peak_util or 0), 2),
                    "sample_count": sample_count,
                    "expected_samples": _EXPECTED_SAMPLES_PER_DAY,
                    "coverage_sec": coverage_sec,
                    "first_sample_at": row.first_sample_at,
                    "last_sample_at": row.last_sample_at,
                    "reset_count": int(row.reset_count or 0),
                    "wrap_count": int(row.wrap_count or 0),
                    "quality": quality,
                    "finalized_at": finalization,
                },
            )
            upserted += 1

    # Finalize previous days that aren't finalized yet
    if finalize:
        finalize_result = await session.execute(
            text("""
                UPDATE nas_interface_daily_usage_v2
                SET finalized_at = :now
                WHERE finalized_at IS NULL
                  AND day_bucket < :cutoff
            """),
            {
                "now": effective_now,
                "cutoff": _day_start(effective_now),
            },
        )
        finalized = finalize_result.rowcount

    await session.commit()

    logger.info(
        "daily_ledger.compute_complete",
        target_date=str(target_day),
        upserted=upserted,
        finalized=finalized,
    )

    return {"upserted": upserted, "finalized": finalized}


async def compute_monthly_from_daily(
    session: AsyncSession,
    *,
    year: int,
    month: int,
) -> dict[str, int]:
    """Compute monthly stats from finalized daily ledger.

    Monthly total = SUM(daily.total_bytes_in/out).
    This NEVER reads raw telemetry — only finalized daily rows.
    """
    result = await session.execute(
        text("""
            INSERT INTO nas_interface_monthly_stats (
                nas_id, interface_index, interface_name,
                year, month,
                total_bytes_in, total_bytes_out,
                avg_throughput_in_mbps, avg_throughput_out_mbps,
                peak_throughput_in_mbps, peak_throughput_out_mbps,
                avg_utilization_pct, peak_utilization_pct,
                sample_count,
                first_sample_at, last_sample_at,
                source, computed_at
            )
            SELECT
                d.nas_id,
                d.interface_index,
                (SELECT m.interface_name FROM nas_interface_monitoring m
                 WHERE m.nas_id = d.nas_id AND m.interface_index = d.interface_index
                 LIMIT 1) AS interface_name,
                :year,
                :month,
                SUM(d.total_bytes_in)::bigint,
                SUM(d.total_bytes_out)::bigint,
                AVG(d.avg_throughput_in_bps) / 1000000.0,
                AVG(d.avg_throughput_out_bps) / 1000000.0,
                MAX(d.peak_throughput_in_bps) / 1000000.0,
                MAX(d.peak_throughput_out_bps) / 1000000.0,
                AVG(d.avg_utilization_pct),
                MAX(d.peak_utilization_pct),
                SUM(d.sample_count),
                MIN(d.first_sample_at),
                MAX(d.last_sample_at),
                'daily_ledger_v1',
                NOW()
            FROM nas_interface_daily_usage_v2 d
            WHERE d.finalized_at IS NOT NULL
              AND EXTRACT(YEAR FROM d.day_bucket)::integer = :year
              AND EXTRACT(MONTH FROM d.day_bucket)::integer = :month
            GROUP BY d.nas_id, d.interface_index
            ON CONFLICT (nas_id, interface_index, year, month)
            DO UPDATE SET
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
        """),
        {"year": year, "month": month},
    )
    await session.commit()

    updated = result.rowcount
    logger.info(
        "monthly_from_daily.complete",
        year=year,
        month=month,
        rows_updated=updated,
    )
    return {"rows_updated": updated}
