from datetime import UTC, datetime

from app.api import deps
from app.domains.ai.schemas import AIInsight, ForecastMetric, SecurityEarlyWarning
from app.domains.ai.services.anomaly_service import ai_anomaly_service
from app.domains.ai.services.forecasting_service import forecasting_service
from app.domains.identity.models.auth_types_model import Permission
from fastapi import APIRouter, Depends

router = APIRouter(prefix="/ai", tags=["AI & Automation"])


@router.get(
    "/security/early-warning",
    dependencies=[Depends(deps.PermissionChecker(Permission.SECURITY_READ))],
)
async def get_security_warnings() -> SecurityEarlyWarning:
    """
    Get AI-detected early warnings:
    - Port scans
    - Traffic spikes
    - Auth failures
    - New devices
    """
    try:
        return await ai_anomaly_service.analyze_security_posture()
    except Exception:
        # [SECURITY] Return empty warning instead of 500 error
        return SecurityEarlyWarning(anomalies=[], risk_score=0, active_threats=0)


@router.get(
    "/forecast/growth",
    dependencies=[Depends(deps.PermissionChecker(Permission.REPORT_READ))],
)
async def get_growth_forecast() -> list[ForecastMetric]:
    """
    Get long-term growth trends and baseline deviations.
    """
    try:
        return await forecasting_service.get_growth_forecast()
    except Exception:
        # [SECURITY] Return empty list instead of 500 error
        return []


# ==============================================================================
# Frontend-Compatible Aliases
# ==============================================================================
# [COMPAT] These endpoints match frontend aiApi.ts expectations


@router.get(
    "/security-posture",
    dependencies=[Depends(deps.PermissionChecker(Permission.SECURITY_READ))],
    include_in_schema=False,  # Hide from OpenAPI (use /security/early-warning)
)
async def get_security_posture_alias() -> SecurityEarlyWarning:
    """[ALIAS] Frontend compatibility for /ai/security-posture."""
    return await get_security_warnings()


@router.get(
    "/forecasts",
    dependencies=[Depends(deps.PermissionChecker(Permission.REPORT_READ))],
    include_in_schema=False,  # Hide from OpenAPI (use /forecast/growth)
)
async def get_forecasts_alias() -> list[ForecastMetric]:
    """[ALIAS] Frontend compatibility for /ai/forecasts."""
    return await get_growth_forecast()


@router.get(
    "/insights",
    dependencies=[Depends(deps.PermissionChecker(Permission.REPORT_READ))],
)
async def get_ai_insights() -> list[AIInsight]:
    """
    Get AI-generated insights combining anomalies and forecasts.

    Returns actionable insights for:
    - Detected anomalies requiring attention
    - Capacity predictions with recommendations
    - Performance optimization suggestions
    """
    try:
        insights: list[AIInsight] = []

        # 1. Get security warnings and convert to insights
        security = await ai_anomaly_service.analyze_security_posture()
        for anomaly in security.anomalies[:5]:  # Limit to top 5
            insights.append(
                AIInsight(
                    id=anomaly.id,
                    type="anomaly",
                    title=f"{anomaly.severity.value.upper()}: {anomaly.type.replace('_', ' ').title()}",
                    description=anomaly.description,
                    confidence=anomaly.confidence_score,
                    timestamp=anomaly.timestamp.isoformat(),
                )
            )

        # 2. Get forecasts and generate recommendations
        forecasts = await forecasting_service.get_growth_forecast()
        for forecast in forecasts:
            if forecast.is_growth and forecast.trend_percentage > 10:
                insights.append(
                    AIInsight(
                        id=f"forecast-{forecast.metric_name.lower().replace(' ', '-')}",
                        type="prediction",
                        title=f"{forecast.metric_name} Growing",
                        description=f"Predicted {forecast.trend_percentage:.1f}% growth. Current: {forecast.current_value:.1f}, Predicted: {forecast.predicted_value:.1f}",
                        confidence=0.85,
                        timestamp=datetime.now(UTC).isoformat(),
                    )
                )

        # 3. Add general recommendations based on risk score
        if security.risk_score > 50:
            insights.append(
                AIInsight(
                    id="recommendation-security-review",
                    type="recommendation",
                    title="Security Review Recommended",
                    description=f"Risk score is {security.risk_score}/100. Review active threats and consider additional monitoring.",
                    confidence=0.9,
                    timestamp=datetime.now(UTC).isoformat(),
                )
            )

        return insights

    except Exception:
        # [SECURITY] Return empty list instead of 500 error
        return []
