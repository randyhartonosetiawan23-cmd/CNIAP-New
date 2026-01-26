"""
Analytics Aggregation API - Campus NMS vNext
[DOMAIN] Network Analytics
[LAYER] API Router
[STATUS] Standardized (2026-01-25)

Purpose: Provide aggregated statistics for the analytics dashboard.
"""

from datetime import datetime
from typing import Annotated

from app.api import deps
from app.core.responses import StandardJSONResponse
from app.domains.analytics.services.aggregation_service import AggregationService
from fastapi import APIRouter, Query

router = APIRouter(tags=["Analytics"])


@router.get("/hourly")
async def get_hourly_stats(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    hours: Annotated[
        int, Query(ge=1, le=168, description="Number of hours to retrieve")
    ] = 24,
) -> StandardJSONResponse:
    """
    Get hourly bandwidth and session statistics.

    Parameters:
    - hours: Number of hours to retrieve (1-168, default 24)

    Returns:
    - List of hourly statistics with period_start, period_end, session_count,
      unique_users, total_bandwidth, and top_talkers
    """
    aggregation_service = AggregationService()
    stats = await aggregation_service.get_hourly_stats(session, hours=hours)
    return StandardJSONResponse(content=stats)


@router.get("/daily")
async def get_daily_summary(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    target_date: Annotated[
        str | None, Query(description="Date in YYYY-MM-DD format (defaults to today)")
    ] = None,
) -> StandardJSONResponse:
    """
    Get comprehensive daily summary statistics.

    Parameters:
    - target_date: Date in YYYY-MM-DD format (optional, defaults to today)

    Returns:
    - Daily summary with total_sessions, unique_users, total_bandwidth_bytes,
      avg_session_time_seconds, peak_hour, and peak_sessions
    """
    aggregation_service = AggregationService()

    # Parse date or use today
    if target_date:
        try:
            parsed_date = datetime.strptime(target_date, "%Y-%m-%d").replace(
                tzinfo=datetime.timezone.utc
            )
        except ValueError:
            return {"error": "Invalid date format. Use YYYY-MM-DD"}
    else:
        parsed_date = datetime.now(tz=datetime.timezone.utc)

    summary = await aggregation_service.get_daily_summary(
        session, target_date=parsed_date
    )
    return StandardJSONResponse(content=summary)


@router.get("/top-talkers")
async def get_top_talkers(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    start_time: Annotated[str, Query(description="Start time in ISO format")],
    end_time: Annotated[str, Query(description="End time in ISO format")],
    limit: Annotated[
        int, Query(ge=1, le=100, description="Number of top talkers to retrieve")
    ] = 10,
) -> list[dict]:
    """
    Get top bandwidth consumers in a time range.

    Parameters:
    - start_time: Start time in ISO format (e.g., 2024-01-01T00:00:00Z)
    - end_time: End time in ISO format
    - limit: Number of top talkers (1-100, default 10)

    Returns:
    - List of top talkers with rank, username, and total_bytes
    """
    aggregation_service = AggregationService()

    # Parse timestamps
    try:
        start_dt = datetime.fromisoformat(start_time.replace("Z", "+00:00"))
        end_dt = datetime.fromisoformat(end_time.replace("Z", "+00:00"))
    except ValueError:
        return {"error": "Invalid timestamp format. Use ISO format"}

    talkers = await aggregation_service._get_top_talkers(
        session, start=start_dt, end=end_dt, limit=limit
    )
    return talkers


@router.get("/bandwidth-by-user")
async def get_bandwidth_by_user(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    start_time: Annotated[str, Query(description="Start time in ISO format")],
    end_time: Annotated[str, Query(description="End time in ISO format")],
) -> list[dict]:
    """
    Get bandwidth breakdown by user for a time range.

    Parameters:
    - start_time: Start time in ISO format
    - end_time: End time in ISO format

    Returns:
    - List of users with username, input_bytes, output_bytes, and total_bytes
    """
    from app.domains.radius.models import RadAcct
    from sqlmodel import func, select

    # Parse timestamps
    try:
        start_dt = datetime.fromisoformat(start_time.replace("Z", "+00:00"))
        end_dt = datetime.fromisoformat(end_time.replace("Z", "+00:00"))
    except ValueError:
        return {"error": "Invalid timestamp format. Use ISO format"}

    # Query bandwidth by user
    statement = (
        select(
            RadAcct.username,
            func.sum(RadAcct.acctinputoctets).label("input_bytes"),
            func.sum(RadAcct.acctoutputoctets).label("output_bytes"),
            (
                func.sum(RadAcct.acctinputoctets) + func.sum(RadAcct.acctoutputoctets)
            ).label("total_bytes"),
        )
        .where(RadAcct.acctstarttime >= start_dt)
        .where(RadAcct.acctstarttime <= end_dt)
        .group_by(RadAcct.username)
        .order_by(
            func.sum(RadAcct.acctinputoctets) + func.sum(RadAcct.acctoutputoctets)
        )
    )

    results = session.exec(statement).all()

    return [
        {
            "username": row.username,
            "input_bytes": row.input_bytes or 0,
            "output_bytes": row.output_bytes or 0,
            "total_bytes": row.total_bytes or 0,
        }
        for row in results
    ]
