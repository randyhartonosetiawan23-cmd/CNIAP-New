"""
Metrics API Endpoints.

Provides time-series metrics with aggregation by period (hour/day/week/month/year).
"""

from datetime import datetime
from typing import TYPE_CHECKING, Annotated, Any
from app.api.deps import CurrentUserDep, SessionDep

from fastapi import APIRouter, Query
from pydantic import BaseModel

from app.domains.observability.models.monitoring_model import PeriodType
from app.domains.observability.services.metrics_aggregation_service import (
    metrics_aggregation_service,
)


router = APIRouter()


# =============================================================================
# SCHEMAS
# =============================================================================


class SpeedStats(BaseModel):
    """Speed statistics."""

    min_bps: int
    max_bps: int
    avg_bps: float


class PeakInfo(BaseModel):
    """Peak speed information."""

    speed_bps: int
    occurred_at: datetime | None


class MetricsAggregateResponse(BaseModel):
    """Aggregated metrics response."""

    period: str
    period_start: datetime
    period_end: datetime

    # Traffic totals
    total_bytes_in: int
    total_bytes_out: int

    # Speed statistics
    speed_in: SpeedStats
    speed_out: SpeedStats

    # Peak info
    peak_download: PeakInfo
    peak_upload: PeakInfo

    # Client stats
    client_count_min: int | None
    client_count_max: int | None
    client_count_avg: float | None

    sample_count: int


class RealtimeMetricsResponse(BaseModel):
    """Real-time device metrics."""

    device_id: int
    timestamp: datetime
    speed_in_bps: int
    speed_out_bps: int
    bytes_in: int
    bytes_out: int
    client_count: int | None
    cpu_percent: float | None
    memory_percent: float | None


# =============================================================================
# ENDPOINTS
# =============================================================================


@router.get("/devices")
async def get_monitored_devices(
    session: SessionDep,
    current_user: CurrentUserDep,
) -> dict[str, Any]:
    """
    Get list of monitored devices with basic metrics info.

    Returns: List of devices with IDs, names, and basic stats.
    """
    from sqlalchemy import func, select

    from app.domains.observability.models.monitoring_model import MetricsAggregate
    from app.domains.radius.models import Nas

    # Get all devices that have metrics
    stmt = (
        select(
            MetricsAggregate.device_id,
            func.count(MetricsAggregate.id).label("sample_count"),
            func.max(MetricsAggregate.period_start).label("last_update"),
        )
        .group_by(MetricsAggregate.device_id)
        .order_by(MetricsAggregate.device_id)
    )

    result = await session.execute(stmt)
    rows = result.all()

    # Enrich with device info
    device_ids = [r.device_id for r in rows]
    if device_ids:
        nas_stmt = select(Nas).where(Nas.id.in_(device_ids))  # type: ignore[union-attr]
        nas_result = await session.execute(nas_stmt)
        nas_map = {n.id: n for n in nas_result.scalars().all()}
    else:
        nas_map = {}

    data = [
        {
            "device_id": r.device_id,
            "device_name": (
                nas_map.get(r.device_id, None) and nas_map[r.device_id].shortname
            )
            or f"Device-{r.device_id}",
            "device_ip": (
                nas_map.get(r.device_id, None) and str(nas_map[r.device_id].nasname)
            )
            or None,
            "sample_count": r.sample_count,
            "last_update": r.last_update,
        }
        for r in rows
    ]

    return {"status": "success", "count": len(data), "data": data}


@router.get("/{device_id}/aggregates")
async def get_metrics_aggregates(
    session: SessionDep,
    current_user: CurrentUserDep,
    device_id: int,
    period: Annotated[
        str,
        Query(enum=["hour", "day", "week", "month", "year"]),
    ] = "day",
    limit: Annotated[int, Query(ge=1, le=365)] = 30,
) -> dict[str, Any]:
    """
    Get aggregated metrics for a device.

    Returns: min/max/avg speed, peak times, traffic totals.
    """
    period_type = PeriodType(period)

    aggregates = await metrics_aggregation_service.get_aggregates(
        session,
        device_id,
        period_type,
        limit,
    )

    data = [
        MetricsAggregateResponse(
            period=agg.period_type.value,
            period_start=agg.period_start,
            period_end=agg.period_end,
            total_bytes_in=agg.total_bytes_in,
            total_bytes_out=agg.total_bytes_out,
            speed_in=SpeedStats(
                min_bps=agg.speed_in_min,
                max_bps=agg.speed_in_max,
                avg_bps=agg.speed_in_avg,
            ),
            speed_out=SpeedStats(
                min_bps=agg.speed_out_min,
                max_bps=agg.speed_out_max,
                avg_bps=agg.speed_out_avg,
            ),
            peak_download=PeakInfo(
                speed_bps=agg.speed_in_max,
                occurred_at=agg.peak_in_time,
            ),
            peak_upload=PeakInfo(
                speed_bps=agg.speed_out_max,
                occurred_at=agg.peak_out_time,
            ),
            client_count_min=agg.client_count_min,
            client_count_max=agg.client_count_max,
            client_count_avg=agg.client_count_avg,
            sample_count=agg.sample_count,
        )
        for agg in aggregates
    ]

    return {"status": "success", "period": period, "count": len(data), "data": data}


@router.get("/{device_id}/peaks")
async def get_peak_speeds(
    session: SessionDep,
    current_user: CurrentUserDep,
    device_id: int,
    period: Annotated[str, Query(enum=["hour", "day", "week", "month"])] = "day",
    limit: Annotated[int, Query(ge=1, le=90)] = 7,
) -> dict[str, Any]:
    """
    Get peak download/upload speeds for a device.

    Returns: peak speeds with timestamps for each period.
    """
    period_type = PeriodType(period)

    peaks = await metrics_aggregation_service.get_peak_speeds(
        session,
        device_id,
        period_type,
        limit,
    )

    return {
        "status": "success",
        "device_id": device_id,
        "period": period,
        "data": peaks,
    }


@router.get("/top-bandwidth")
async def get_top_bandwidth_devices(
    session: SessionDep,
    current_user: CurrentUserDep,
    period: Annotated[str, Query(enum=["hour", "day", "week", "month"])] = "day",
    limit: Annotated[int, Query(ge=1, le=100)] = 10,
) -> dict[str, Any]:
    """
    Get top devices by bandwidth usage.

    Returns: ranked list of devices with total bytes.
    """
    from sqlalchemy import func, select

    from app.domains.observability.models.monitoring_model import MetricsAggregate
    from app.domains.radius.models import Nas

    period_type = PeriodType(period)

    stmt = (
        select(  # type: ignore[call-overload]
            MetricsAggregate.device_id,
            func.sum(
                MetricsAggregate.total_bytes_in + MetricsAggregate.total_bytes_out,
            ).label("total_bytes"),
            func.max(MetricsAggregate.speed_in_max).label("peak_in"),
            func.max(MetricsAggregate.speed_out_max).label("peak_out"),
        )
        .where(MetricsAggregate.period_type == period_type)
        .group_by(MetricsAggregate.device_id)
        .order_by(
            func.sum(
                MetricsAggregate.total_bytes_in + MetricsAggregate.total_bytes_out,
            ).desc(),
        )
        .limit(limit)
    )

    result = await session.execute(stmt)
    rows = result.all()

    # Enrich with device names
    device_ids = [r.device_id for r in rows]
    if device_ids:
        # Nas.id is optional in model but required in DB.
        nas_stmt = select(Nas).where(Nas.id.in_(device_ids))  # type: ignore[union-attr]
        nas_result = await session.execute(nas_stmt)
        nas_map = {n.id: n for n in nas_result.scalars().all()}
    else:
        nas_map = {}

    data = [
        {
            "device_id": r.device_id,
            "device_name": (
                nas_map.get(r.device_id, None) and nas_map[r.device_id].shortname
            ),
            "device_ip": (
                nas_map.get(r.device_id, None) and str(nas_map[r.device_id].nasname)
            ),
            "total_bytes": r.total_bytes,
            "total_gb": round(r.total_bytes / (1024**3), 2) if r.total_bytes else 0,
            "peak_download_bps": r.peak_in,
            "peak_upload_bps": r.peak_out,
        }
        for r in rows
    ]

    return {"status": "success", "period": period, "data": data}


@router.get("/summary")
async def get_metrics_summary(
    session: SessionDep,
    current_user: CurrentUserDep,
) -> dict[str, Any]:
    """
    Get overall metrics summary.

    Returns: total bandwidth, device count, peak speeds across all devices.
    """
    from datetime import UTC, timedelta

    from sqlalchemy import func, select

    from app.domains.observability.models.monitoring_model import MetricsAggregate

    now = datetime.now(UTC)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    yesterday_start = today_start - timedelta(days=1)

    # Today's totals
    today_stmt = select(
        func.sum(MetricsAggregate.total_bytes_in).label("bytes_in"),
        func.sum(MetricsAggregate.total_bytes_out).label("bytes_out"),
        func.max(MetricsAggregate.speed_in_max).label("peak_in"),
        func.max(MetricsAggregate.speed_out_max).label("peak_out"),
        # Use distinct() with device_id for proper SQLAlchemy syntax
        func.count(func.distinct(MetricsAggregate.device_id)).label("device_count"),
    ).where(
        MetricsAggregate.period_type == PeriodType.HOUR,  # type: ignore[arg-type]
        MetricsAggregate.period_start >= today_start,  # type: ignore[arg-type]
    )

    today = (await session.execute(today_stmt)).one()

    # Yesterday's totals for comparison
    yesterday_stmt = select(
        func.sum(
            MetricsAggregate.total_bytes_in + MetricsAggregate.total_bytes_out,
        ).label("total"),
    ).where(
        MetricsAggregate.period_type == PeriodType.HOUR,  # type: ignore[arg-type]
        MetricsAggregate.period_start >= yesterday_start,  # type: ignore[arg-type]
        MetricsAggregate.period_start < today_start,  # type: ignore[arg-type]
    )

    yesterday = (await session.execute(yesterday_stmt)).scalar() or 0

    today_total = (today.bytes_in or 0) + (today.bytes_out or 0)
    change_percent = (
        ((today_total - yesterday) / yesterday * 100) if yesterday > 0 else 0
    )

    return {
        "status": "success",
        "data": {
            "today": {
                "total_bytes_in": today.bytes_in or 0,
                "total_bytes_out": today.bytes_out or 0,
                "total_gb": round(today_total / (1024**3), 2),
                "peak_download_bps": today.peak_in or 0,
                "peak_upload_bps": today.peak_out or 0,
                "device_count": today.device_count or 0,
            },
            "comparison": {
                "yesterday_total_bytes": yesterday,
                "change_percent": round(change_percent, 1),
            },
        },
    }
