"""Analytics Aggregation API - CNIAP Enterprise v0.9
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
from fastapi import APIRouter, HTTPException, Query

router = APIRouter(tags=["Analytics"])


@router.get("/hourly")
async def get_hourly_stats(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    hours: Annotated[
        int,
        Query(ge=1, le=168, description="Number of hours to retrieve"),
    ] = 24,
) -> StandardJSONResponse:
    """Get hourly bandwidth and session statistics.

    Parameters
    ----------
    - hours: Number of hours to retrieve (1-168, default 24)

    Returns
    -------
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
        str | None,
        Query(description="Date in YYYY-MM-DD format (defaults to today)"),
    ] = None,
) -> StandardJSONResponse:
    """Get comprehensive daily summary statistics.

    Parameters
    ----------
    - target_date: Date in YYYY-MM-DD format (optional, defaults to today)

    Returns
    -------
    - Daily summary with total_sessions, unique_users, total_bandwidth_bytes,
      avg_session_time_seconds, peak_hour, and peak_sessions

    """
    aggregation_service = AggregationService()

    # Parse date or use today
    if target_date:
        try:
            parsed_date = datetime.strptime(target_date, "%Y-%m-%d").replace(
                tzinfo=datetime.timezone.utc,
            )
        except ValueError:
            raise HTTPException(
                status_code=422,
                detail="Invalid date format. Use YYYY-MM-DD (e.g. 2026-03-04)",
            ) from None
    else:
        parsed_date = datetime.now(tz=datetime.timezone.utc)

    summary = await aggregation_service.get_daily_summary(
        session,
        target_date=parsed_date,
    )
    return StandardJSONResponse(content=summary)


@router.get("/top-talkers")
async def get_top_talkers(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    start_time: Annotated[str, Query(description="Start time in ISO format")],
    end_time: Annotated[str, Query(description="End time in ISO format")],
    limit: Annotated[
        int,
        Query(ge=1, le=100, description="Number of top talkers to retrieve"),
    ] = 10,
) -> list[dict]:
    """Get top bandwidth consumers in a time range.

    Parameters
    ----------
    - start_time: Start time in ISO format (e.g., 2024-01-01T00:00:00Z)
    - end_time: End time in ISO format
    - limit: Number of top talkers (1-100, default 10)

    Returns
    -------
    - List of top talkers with rank, username, and total_bytes

    """
    aggregation_service = AggregationService()

    # Parse timestamps
    try:
        start_dt = datetime.fromisoformat(start_time)
        end_dt = datetime.fromisoformat(end_time)
    except ValueError:
        raise HTTPException(
            status_code=422,
            detail="Invalid timestamp format. Use ISO 8601 (e.g. 2026-03-04T00:00:00)",
        ) from None

    return await aggregation_service._get_top_talkers(
        session,
        start=start_dt,
        end=end_dt,
        limit=limit,
    )


@router.get("/bandwidth-by-user")
async def get_bandwidth_by_user(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    start_time: Annotated[str, Query(description="Start time in ISO format")],
    end_time: Annotated[str, Query(description="End time in ISO format")],
) -> list[dict]:
    """Get bandwidth breakdown by user for a time range.

    Parameters
    ----------
    - start_time: Start time in ISO format
    - end_time: End time in ISO format

    Returns
    -------
    - List of users with username, input_bytes, output_bytes, and total_bytes

    """
    from app.domains.radius.models import RadAcct
    from sqlmodel import func, select

    # Parse timestamps
    try:
        start_dt = datetime.fromisoformat(start_time)
        end_dt = datetime.fromisoformat(end_time)
    except ValueError:
        raise HTTPException(
            status_code=422,
            detail="Invalid timestamp format. Use ISO 8601 (e.g. 2026-03-04T00:00:00)",
        ) from None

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
            func.sum(RadAcct.acctinputoctets) + func.sum(RadAcct.acctoutputoctets),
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


@router.get("/traffic/trend")
async def get_traffic_trend(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    start_time: Annotated[str, Query(description="Start time in ISO format")],
    end_time: Annotated[str, Query(description="End time in ISO format")],
    # [2026-05-03] Antigravity
    # CHANGE  : Replaced deprecated `regex=` with `pattern=` in Query()
    # REASON  : FastAPI deprecation warning — `regex` removed in favour of Pydantic v2 `pattern`
    # IMPACT  : /analytics/traffic/trend endpoint validation
    # REF     : FastAPI migration guide — Pydantic v2 compat
    interval: Annotated[
        str, Query(description="Granularity (1h, 1d, 1w, 1mo, 1y)", pattern="^(1h|1d|1w|1mo|1y)$"),
    ] = "1d",
    nas_ip: Annotated[str | None, Query(description="Filter by NAS IP")] = None,
    username: Annotated[str | None, Query(description="Filter by username")] = None,
) -> StandardJSONResponse:
    """Get traffic trend (download/upload) grouped by time bucket.

    Parameters
    ----------
    - start_time: Start time in ISO format
    - end_time: End time in ISO format
    - interval: Time bucket interval (1h, 1d, 1w, 1mo, 1y)
    - nas_ip: Optional filter for specific NAS
    - username: Optional filter for specific user

    Returns
    -------
    - Time-series data of traffic trends
    """
    aggregation_service = AggregationService()

    try:
        start_dt = datetime.fromisoformat(start_time)
        end_dt = datetime.fromisoformat(end_time)
    except ValueError:
        raise HTTPException(
            status_code=422,
            detail="Invalid timestamp format. Use ISO 8601 (e.g. 2026-03-04T00:00:00)",
        ) from None

    trend_data = await aggregation_service.get_traffic_trend(
        session,
        start=start_dt,
        end=end_dt,
        interval=interval,
        nas_ip=nas_ip,
        username=username,
    )
    return StandardJSONResponse(content=trend_data)


@router.get("/summary")
async def get_period_summary(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    start_time: Annotated[str, Query(description="Start time in ISO format")],
    end_time: Annotated[str, Query(description="End time in ISO format")],
    nas_ip: Annotated[str | None, Query(description="Filter by NAS IP")] = None,
    username: Annotated[str | None, Query(description="Filter by username")] = None,
) -> StandardJSONResponse:
    """Get aggregated summary for a specific time period.

    [2026-05-07] Antigravity
    CHANGE  : New summary endpoint for reporting.
    REASON  : Support AnalyticsReportWidget in dashboard.
    """
    aggregation_service = AggregationService()

    try:
        start_dt = datetime.fromisoformat(start_time.replace("Z", "+00:00"))
        end_dt = datetime.fromisoformat(end_time.replace("Z", "+00:00"))
    except ValueError:
        raise HTTPException(
            status_code=422,
            detail="Invalid timestamp format. Use ISO 8601 (e.g. 2026-03-04T00:00:00Z)",
        ) from None

    summary = await aggregation_service.get_period_summary(
        session,
        start=start_dt,
        end=end_dt,
        nas_ip=nas_ip,
        username=username,
    )
    return StandardJSONResponse(content=summary)
