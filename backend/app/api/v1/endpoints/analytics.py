from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from structlog import get_logger

from app.api.deps import SessionDep
from app.core.middleware.feature_guard import FeatureGuard
from app.domains.analytics.schemas.analytics_schema import (
    TopUserResponse,
    UsageBySiteResponse,
    UsageTrendResponse,
)
from app.domains.analytics.services.analytics_service import analytics_service

router = APIRouter()
logger = get_logger("api.analytics")


@router.get(
    "/dashboard/summary",
    summary="Get Dashboard Summary Stats",
    dependencies=[Depends(FeatureGuard("ml_traffic"))],
)
async def get_dashboard_summary(
    session: SessionDep,
) -> dict[str, Any]:
    """
    [DASHBOARD] Real-time summary statistics.

    Returns:
    - active_sessions: Currently connected users
    - today_sessions: Total sessions today
    - today_bytes: Total bandwidth today
    - today_users: Unique users today
    - data_source: 'real' or 'sample'
    """
    try:
        data = await analytics_service.get_dashboard_summary(session)
        return {"status": "success", "data": data}
    except Exception as e:
        logger.exception("analytics.dashboard_summary.failed", error=str(e))
        return {"status": "success", "data": {}}


@router.get(
    "/executive/summary",
    summary="Get Executive Dashboard Summary",
    dependencies=[Depends(FeatureGuard("ml_traffic"))],
)
async def get_executive_dashboard_summary(
    session: SessionDep,
) -> dict[str, Any]:
    """
    [EXECUTIVE] C-Level Unified View.
    Aggregates:
    - Overall Health Score
    - Infrastructure Status (Zabbix/Topology)
    - Security & Compliance (AI)
    """
    try:
        from app.domains.analytics.services.dashboard_service import dashboard_service

        data = await dashboard_service.get_executive_summary(session)
        return {"status": "success", "data": data}
    except Exception as e:
        logger.exception("analytics.executive_summary.failed", error=str(e))
        return {"status": "success", "data": {}}


@router.get("/usage/sites", summary="Get Bandwidth Usage per Site")
async def get_usage_by_site(
    session: SessionDep,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
) -> dict[str, Any]:
    """
    [KPI] Usage per Building (Site).
    Returns list of sites with total upload/download bytes.
    """
    data = await analytics_service.get_usage_by_site(session, start_date, end_date)
    return {"status": "success", "data": [UsageBySiteResponse(**d) for d in data]}


@router.get("/usage/trends", summary="Get Usage Trends (Time Series)")
async def get_usage_trends(
    session: SessionDep,
    period: Annotated[
        str, Query(enum=["hour", "day", "week", "month", "year"])
    ] = "day",
    limit: Annotated[int, Query(ge=1, le=365)] = 30,
) -> dict[str, Any]:
    """
    [KPI] Usage Trends over time.

    Period options:
    - hour: Hourly aggregation (last N hours)
    - day: Daily aggregation (last N days)
    - week: Weekly aggregation (last N weeks)
    - month: Monthly aggregation (last N months)
    - year: Yearly aggregation (last N years)
    """
    data = await analytics_service.get_usage_trends(session, period, limit)
    return {"status": "success", "data": [UsageTrendResponse(**d) for d in data]}


@router.get("/usage/top-users", summary="Get Top Heavy Hitters")
async def get_top_users(
    session: SessionDep,
    limit: Annotated[int, Query(ge=1, le=100)] = 10,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
) -> dict[str, Any]:
    """
    [KPI] Top Users by Bandwidth.
    """
    data = await analytics_service.get_top_users(session, limit, start_date, end_date)
    return {"status": "success", "data": [TopUserResponse(**d) for d in data]}


# =============================================================================
# HIERARCHICAL ANALYTICS (Pyramid Drill-Down)
# =============================================================================


@router.get(
    "/hierarchy/site/{site_id}", summary="Get Site Hierarchy with Floor Breakdown"
)
async def get_site_hierarchy(
    session: SessionDep,
    site_id: int,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
) -> dict[str, Any]:
    """
    [DRILL-DOWN] Get site-level usage with floor-by-floor breakdown.

    Use this as the first level of the pyramid view.
    Click on a floor to drill down to room level.
    """
    data = await analytics_service.get_site_hierarchy(
        session, site_id, start_date, end_date
    )
    return {"status": "success", "data": data}


@router.get(
    "/hierarchy/floor/{site_id}/{floor_number}",
    summary="Get Floor Usage with Room Breakdown",
)
async def get_floor_usage(
    session: SessionDep,
    site_id: int,
    floor_number: int,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
) -> dict[str, Any]:
    """
    [DRILL-DOWN] Get floor-level usage with room-by-room breakdown.

    Second level of the pyramid view.
    Click on a room to drill down to device level.
    """
    data = await analytics_service.get_floor_usage(
        session, site_id, floor_number, start_date, end_date
    )
    return {"status": "success", "data": data}


@router.get("/hierarchy/room/{room_id}", summary="Get Room Usage with Device Breakdown")
async def get_room_usage(
    session: SessionDep,
    room_id: int,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
) -> dict[str, Any]:
    """
    [DRILL-DOWN] Get room-level usage with device-by-device breakdown.

    Third level of the pyramid view.
    Shows individual NAS/AP devices and their usage.
    """
    data = await analytics_service.get_room_usage(
        session, room_id, start_date, end_date
    )
    return {"status": "success", "data": data}


# =============================================================================
# ANOMALY DETECTION ENDPOINTS
# =============================================================================


@router.get(
    "/anomaly/summary",
    summary="Get Anomaly Detection Summary",
    dependencies=[Depends(FeatureGuard("ml_traffic"))],
)
async def get_anomaly_summary(
    session: SessionDep,
) -> dict[str, Any]:
    """
    [ML] Get summary of detected anomalies.

    Returns traffic and device anomaly counts with top 10 details.
    """
    try:
        from app.domains.ai.services.anomaly_service import (
            ai_anomaly_service as anomaly_service,
        )

        data = await anomaly_service.get_anomaly_summary(session)
        return {"status": "success", "data": data}
    except Exception as e:
        # [SECURITY] Return empty data instead of 500 error
        logger.exception("analytics.anomaly_summary.failed", error=str(e))
        return {"status": "success", "data": {}}


@router.get(
    "/anomaly/traffic",
    summary="Detect Traffic Anomalies",
    dependencies=[Depends(FeatureGuard("ml_traffic"))],
)
async def detect_traffic_anomalies(
    session: SessionDep,
    window_days: Annotated[int, Query(ge=1, le=30)] = 7,
) -> dict[str, Any]:
    """
    [ML] Detect user traffic anomalies using Z-Score analysis.

    Compares current usage to historical baseline.
    Flags users with Z-Score > 3 (statistical outliers).
    """
    try:
        from app.domains.ai.services.anomaly_service import (
            ai_anomaly_service as anomaly_service,
        )

        anomalies = await anomaly_service.detect_traffic_anomalies(
            session, analysis_window_days=window_days
        )
        return {"status": "success", "count": len(anomalies), "data": anomalies}
    except Exception as e:
        # [SECURITY] Return empty data instead of 500 error
        logger.exception("analytics.traffic_anomalies.failed", error=str(e))
        return {"status": "success", "count": 0, "data": []}


@router.get(
    "/anomaly/devices",
    summary="Detect Device Anomalies",
    dependencies=[Depends(FeatureGuard("ml_traffic"))],
)
async def detect_device_anomalies(
    session: SessionDep,
    window_hours: Annotated[int, Query(ge=1, le=168)] = 24,
) -> dict[str, Any]:
    """
    [ML] Detect device bandwidth anomalies using Z-Score analysis.

    Analyzes DeviceMetrics for unusual speed patterns.
    Returns devices with abnormal download/upload speeds.
    """
    try:
        from app.domains.ai.services.anomaly_service import (
            ai_anomaly_service as anomaly_service,
        )

        anomalies = await anomaly_service.detect_device_anomalies(
            session, analysis_window_hours=window_hours
        )
        return {"status": "success", "count": len(anomalies), "data": anomalies}
    except Exception:
        # [SECURITY] Return empty data instead of 500 error
        return {"status": "success", "count": 0, "data": []}
