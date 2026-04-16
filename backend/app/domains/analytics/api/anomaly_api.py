"""
Anomaly Detection API - CNIAP Enterprise v2.3.0
[DOMAIN] Network Analytics
[LAYER] API Router
[STATUS] Standardized (2026-01-25)

Purpose: Exposes AI-driven anomaly detection capabilities.
"""

from typing import TYPE_CHECKING, Annotated

from app.core.responses import StandardJSONResponse
from app.domains.analytics.schemas.analytics_schema import (
    AnomalySummaryResponse,
    AnomalyTrafficItem,
)
from app.domains.analytics.services.analytics_service import AnalyticsService
from fastapi import APIRouter, Query

from app.api import deps

if TYPE_CHECKING:
    pass

router = APIRouter()
analytics_service = AnalyticsService()


@router.get("/summary")
async def get_anomaly_summary(
    db: deps.SessionDep,
    current_user: deps.CurrentUserDep,
) -> StandardJSONResponse:
    """
    Get summary of recent network anomalies.
    """
    from app.domains.ai.services.anomaly_service import (
        ai_anomaly_service as anomaly_service,
    )

    stats = await anomaly_service.get_anomaly_summary(db)
    # Ensure list fields exist for strict schema
    summary = AnomalySummaryResponse(
        total=stats.get("total", 0),
        traffic_anomalies=stats.get("traffic_anomalies", 0),
        device_anomalies=stats.get("device_anomalies", 0),
        traffic=stats.get("traffic", []),
        devices=stats.get("devices", []),
    )
    return StandardJSONResponse(content=summary)


@router.get("/list")
async def list_traffic_anomalies(
    db: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    window_days: Annotated[int, Query(title="Analysis Window (Days)")] = 7,
) -> StandardJSONResponse:
    """
    List detailed traffic anomalies.
    """
    from app.domains.ai.services.anomaly_service import (
        ai_anomaly_service as anomaly_service,
    )

    anomalies = await anomaly_service.detect_traffic_anomalies(
        db,
        analysis_window_days=window_days,
    )
    data = [AnomalyTrafficItem(**a) for a in anomalies]
    return StandardJSONResponse(content=data)
