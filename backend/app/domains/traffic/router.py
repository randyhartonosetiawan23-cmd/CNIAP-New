"""Traffic Analytics API Router.

[NETWORK INTELLIGENCE] Provides endpoints for traffic analysis,
top domains, and bandwidth consumers.
"""

# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve traffic summary endpoint type at runtime.
# REASON  : Pydantic 2.13 requires endpoint types while generating OpenAPI.
# IMPACT  : Traffic OpenAPI metadata; traffic HTTP contracts unchanged.
# REF     : none

from typing import TYPE_CHECKING, Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from structlog import get_logger

from app.db.session import get_session
from app.domains.traffic.schemas import TopDomainMetric, TrafficAnalyticsSummary
from app.domains.traffic.services.analytics_service import traffic_service

if TYPE_CHECKING:
    from sqlmodel.ext.asyncio.session import AsyncSession

router = APIRouter(prefix="/traffic", tags=["Network Intelligence"])
logger = get_logger("api.traffic")


@router.get("/summary")
async def get_traffic_summary(
    session: Annotated[AsyncSession, Depends(get_session)],
    hours: Annotated[
        int,
        Query(ge=1, le=168, description="Time range in hours (max 7 days)"),
    ] = 24,
) -> TrafficAnalyticsSummary:
    """Get aggregated traffic analytics.

    Returns:
    - **total_traffic_bytes**: Total bytes transferred
    - **active_users**: Unique users
    - **top_domains**: Top visited domains (from DNS logs)
    - **top_talkers**: Top bandwidth consumers (from RADIUS)

    Note: Data is aggregated hourly. Recent queries may take up to
    1 hour to appear in results.

    """
    return await traffic_service.get_summary(session, hours)


@router.get("/top-domains")
async def get_top_domains(
    session: Annotated[AsyncSession, Depends(get_session)],
    hours: Annotated[int, Query(ge=1, le=168)] = 24,
    limit: Annotated[int, Query(ge=1, le=100)] = 10,
) -> list[TopDomainMetric]:
    """Get top visited domains from DNS logs.

    Requires dns_analytics feature to be enabled.
    """
    return await traffic_service.get_top_domains(session, hours, limit)


@router.get("/top-talkers")
async def get_top_talkers(
    session: Annotated[AsyncSession, Depends(get_session)],
    hours: Annotated[int, Query(ge=1, le=168)] = 24,
    limit: Annotated[int, Query(ge=1, le=100)] = 10,
) -> list[dict]:
    """Get top bandwidth consumers from RADIUS accounting.
    """
    return await traffic_service.get_top_talkers(session, hours, limit)


@router.get("/netflow/recent")
async def get_recent_netflow_logs(
    session: Annotated[AsyncSession, Depends(get_session)],
    limit: Annotated[int, Query(ge=1, le=1000)] = 50,
) -> list[dict]:
    """[VERIFICATION] Get recent NetFlow logs.
    """
    return await traffic_service.get_recent_flows(session, limit)


@router.get("/chart")
async def get_traffic_chart(
    session: Annotated[AsyncSession, Depends(get_session)],
    hours: Annotated[int, Query(ge=1, le=168)] = 24,
) -> list[dict]:
    """Get traffic chart data (aggregated by hour).
    Returns list of {time: "HH:MM", in: bytes, out: bytes}.
    """
    return await traffic_service.get_traffic_chart(session, hours)


@router.get("/bandwidth")
async def get_bandwidth_trends(
    session: Annotated[AsyncSession, Depends(get_session)],
    period: Annotated[str, Query(description="Time range: 1h, 6h, 24h, 7d")] = "24h",
    interval: Annotated[str, Query(description="Bucket size: 1m, 5m, 15m, 1h")] = "1h",
) -> list[dict]:
    """Get bandwidth time-series trends.

    Returns list of {timestamp, bytes_in, bytes_out, flows} bucketed by interval.
    Data sourced from radacct accounting sessions.
    """
    from datetime import UTC, datetime, timedelta

    from sqlalchemy import func, select, text

    from app.domains.radius.models.radius_models import RadAcct

    # Parse period to hours
    period_hours = {"1h": 1, "6h": 6, "24h": 24, "7d": 168}.get(period, 24)
    since = datetime.now(UTC) - timedelta(hours=period_hours)

    # Parse interval to minutes for truncation
    interval_mins = {"1m": 1, "5m": 5, "15m": 15, "1h": 60}.get(interval, 60)

    try:
        stmt = (
            select(
                func.date_trunc(
                    "hour" if interval_mins >= 60 else "minute",
                    RadAcct.acctstarttime,
                ).label("bucket"),
                func.coalesce(func.sum(RadAcct.acctinputoctets), 0).label("bytes_in"),
                func.coalesce(func.sum(RadAcct.acctoutputoctets), 0).label("bytes_out"),
                func.count(RadAcct.radacctid).label("flows"),
            )
            .where(RadAcct.acctstarttime >= since)
            .group_by(text("bucket"))
            .order_by(text("bucket"))
        )

        result = await session.execute(stmt)
        rows = result.all()

        return [
            {
                "timestamp": row.bucket.isoformat() if row.bucket else None,
                "bytes_in": int(row.bytes_in or 0),
                "bytes_out": int(row.bytes_out or 0),
                "flows": int(row.flows or 0),
            }
            for row in rows
        ]
    except Exception as exc:
        logger.exception(
            "traffic.bandwidth.query_failed",
            period=period,
            interval=interval,
            error=str(exc),
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "error": "database_unavailable",
                "message": "Bandwidth data temporarily unavailable. The RADIUS accounting database may be unreachable.",
            },
            headers={"Retry-After": "15"},
        ) from exc


@router.get("/anomalies")
async def get_traffic_anomalies(
    session: Annotated[AsyncSession, Depends(get_session)],
    severity: Annotated[str | None, Query(description="Filter by severity")] = None,
    resolved: Annotated[
        bool | None,
        Query(description="Filter resolved status"),
    ] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> list[dict]:
    """Get traffic anomaly alerts.

    Returns recent anomaly detections from AI domain ordered by detection time.
    If the AI anomaly service is unavailable, returns empty list gracefully.
    """
    from datetime import UTC, datetime, timedelta

    from sqlalchemy import select

    try:
        from app.domains.ai.models.ai_core_models import AnomalyEvent

        since = datetime.now(UTC) - timedelta(days=7)
        stmt = (
            select(AnomalyEvent)
            .where(AnomalyEvent.timestamp >= since)
            .order_by(AnomalyEvent.timestamp.desc())
            .limit(limit)
        )

        if severity:
            stmt = stmt.where(AnomalyEvent.severity == severity)
        if resolved is not None:
            stmt = stmt.where(AnomalyEvent.is_resolved == resolved)

        result = await session.execute(stmt)
        events = result.scalars().all()

        return [
            {
                "id": str(e.id),
                "type": e.type,
                "severity": str(e.severity),
                "src_ip": e.affected_entity or "unknown",
                "details": e.description or "",
                "detected_at": e.timestamp.isoformat() if e.timestamp else None,
                "resolved": e.is_resolved,
            }
            for e in events
        ]
    except Exception as exc:
        # AI anomaly_events table may be empty or not yet populated — degrade gracefully.
        # Log at debug level to avoid noise in fresh deployments.
        logger.debug(
            "traffic.anomalies.degraded",
            reason="anomaly_events table may be empty or inaccessible",
            error=str(exc),
        )
        return []
