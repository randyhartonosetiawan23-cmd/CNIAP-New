"""
Traffic Analytics API Router.

[NETWORK INTELLIGENCE] Provides endpoints for traffic analysis,
top domains, and bandwidth consumers.
"""

from typing import Annotated

from app.db.session import get_session
from app.domains.traffic.schemas import TrafficAnalyticsSummary
from app.domains.traffic.services.analytics_service import traffic_service
from fastapi import APIRouter, Depends, Query
from sqlmodel.ext.asyncio.session import AsyncSession

router = APIRouter(prefix="/traffic", tags=["Network Intelligence"])


@router.get("/summary")
async def get_traffic_summary(
    session: Annotated[AsyncSession, Depends(get_session)],
    hours: Annotated[
        int, Query(ge=1, le=168, description="Time range in hours (max 7 days)")
    ] = 24,
) -> TrafficAnalyticsSummary:
    """
    Get aggregated traffic analytics.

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
) -> list[dict]:
    """
    Get top visited domains from DNS logs.

    Requires dns_analytics feature to be enabled.
    """
    return await traffic_service.get_top_domains(session, hours, limit)


@router.get("/top-talkers")
async def get_top_talkers(
    session: Annotated[AsyncSession, Depends(get_session)],
    hours: Annotated[int, Query(ge=1, le=168)] = 24,
    limit: Annotated[int, Query(ge=1, le=100)] = 10,
) -> list[dict]:
    """
    Get top bandwidth consumers from RADIUS accounting.
    """
    return await traffic_service.get_top_talkers(session, hours, limit)


@router.get("/netflow/recent")
async def get_recent_netflow_logs(
    session: Annotated[AsyncSession, Depends(get_session)],
    limit: Annotated[int, Query(ge=1, le=1000)] = 50,
) -> list[dict]:
    """
    [VERIFICATION] Get recent NetFlow logs.
    """
    return await traffic_service.get_recent_flows(session, limit)


@router.get("/chart")
async def get_traffic_chart(
    session: Annotated[AsyncSession, Depends(get_session)],
    hours: Annotated[int, Query(ge=1, le=168)] = 24,
) -> list[dict]:
    """
    Get traffic chart data (aggregated by hour).
    Returns list of {time: "HH:MM", in: bytes, out: bytes}.
    """
    return await traffic_service.get_traffic_chart(session, hours)
