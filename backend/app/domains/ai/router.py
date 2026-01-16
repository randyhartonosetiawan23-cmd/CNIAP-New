"""
AI & Automation Router
======================
Comprehensive AI/ML endpoints for network intelligence.

Provides:
- Security posture analysis (anomaly detection)
- Growth forecasting (capacity planning)
- AI-generated recommendations
- Unified insights dashboard
- System orchestration status
"""

from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from structlog import get_logger

from app.api import deps
from app.domains.ai.schemas import AIInsight, ForecastMetric, SecurityEarlyWarning
from app.domains.ai.services.anomaly_service import ai_anomaly_service
from app.domains.ai.services.forecasting_service import forecasting_service
from app.domains.ai.services.orchestrator import ai_orchestrator
from app.domains.ai.services.recommendation_engine import (
    RecommendationCategory,
    RecommendationPriority,
    RecommendationStatus,
    recommendation_engine,
)
from app.domains.identity.models.auth_types_model import Permission

logger = get_logger("ai.router")

router = APIRouter(prefix="/ai", tags=["AI & Automation"])


# ==============================================================================
# AI System Status Endpoints
# ==============================================================================


@router.get(
    "/status",
    dependencies=[Depends(deps.PermissionChecker(Permission.ANALYTICS_READ))],
)
async def get_ai_status() -> dict[str, Any]:
    """
    Get quick AI system status for dashboard header.

    Returns:
    - ai_active: Whether AI services are operational
    - rust_connected: Rust Engine connectivity status
    - active_anomalies: Number of active anomalies detected
    - pending_actions: Number of pending recommendations
    - risk_score: Current overall risk score (0-100)
    """
    try:
        return await ai_orchestrator.get_quick_status()
    except Exception as e:
        logger.exception("ai.status.failed", error=str(e))
        return {
            "ai_active": False,
            "rust_connected": False,
            "active_anomalies": 0,
            "pending_actions": 0,
            "risk_score": 0,
            "last_analysis": None,
        }


@router.get(
    "/analysis/full",
    dependencies=[Depends(deps.PermissionChecker(Permission.REPORT_READ))],
)
async def get_full_analysis() -> dict[str, Any]:
    """
    Run comprehensive AI analysis across all components.

    This endpoint triggers a full analysis including:
    - Security posture analysis
    - Growth forecasting
    - Network correlation
    - Recommendation generation

    Results are cached for 60 seconds.
    """
    try:
        report = await ai_orchestrator.run_full_analysis()
        return report.to_dict()
    except Exception as e:
        logger.exception("ai.full_analysis.failed", error=str(e))
        return {
            "error": "Analysis failed",
            "generated_at": datetime.now(UTC).isoformat(),
            "risk_level": "unknown",
        }


# ==============================================================================
# Security Analysis Endpoints
# ==============================================================================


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

        # 1. Analyze security anomalies
        security = await ai_anomaly_service.analyze_security_posture()
        if security.risk_score > 50:
            insights.extend(
                [
                    AIInsight(
                        id=anomaly.id,
                        type="anomaly",
                        title=f"{anomaly.severity.value.upper()}: {anomaly.type.replace('_', ' ').title()}",
                        description=anomaly.description,
                        confidence=anomaly.confidence_score,
                        timestamp=anomaly.timestamp.isoformat(),
                    )
                    for anomaly in security.anomalies[:5]
                ]
            )

        # 2. Get forecasts and generate recommendations
        GROWTH_THRESHOLD_PERCENT = 10
        forecasts = await forecasting_service.get_growth_forecast()

        insights.extend(
            [
                AIInsight(
                    id=f"forecast-{forecast.metric_name.lower().replace(' ', '-')}",
                    type="prediction",
                    title=f"{forecast.metric_name} Growing",
                    description=(
                        f"Predicted {forecast.trend_percentage:.1f}% growth. "
                        f"Current: {forecast.current_value:.1f}, "
                        f"Predicted: {forecast.predicted_value:.1f}"
                    ),
                    confidence=0.85,
                    timestamp=datetime.now(UTC).isoformat(),
                )
                for forecast in forecasts
                if forecast.is_growth
                and forecast.trend_percentage > GROWTH_THRESHOLD_PERCENT
            ]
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


# ==============================================================================
# Recommendation Endpoints
# ==============================================================================


@router.get(
    "/recommendations",
    dependencies=[Depends(deps.PermissionChecker(Permission.REPORT_READ))],
)
async def get_recommendations(
    category: Annotated[
        RecommendationCategory | None, Query(description="Filter by category")
    ] = None,
    priority: Annotated[
        RecommendationPriority | None, Query(description="Filter by priority")
    ] = None,
    status: Annotated[
        RecommendationStatus | None, Query(description="Filter by status")
    ] = None,
    limit: Annotated[
        int, Query(ge=1, le=100, description="Maximum number of results")
    ] = 20,
) -> list[dict[str, Any]]:
    """
    Get AI-generated recommendations.

    Recommendations include actionable steps for:
    - Security improvements
    - Performance optimization
    - Capacity planning
    - Maintenance scheduling
    """
    try:
        recs = await recommendation_engine.get_recommendations(
            category=category,
            priority=priority,
            status=status,
            limit=limit,
        )
        return [r.to_dict() for r in recs]
    except Exception as e:
        logger.exception("ai.recommendations.get.failed", error=str(e))
        return []


@router.post(
    "/recommendations/generate",
    dependencies=[Depends(deps.PermissionChecker(Permission.SECURITY_READ))],
)
async def generate_recommendations() -> dict[str, Any]:
    """
    Manually trigger recommendation generation.

    This analyzes current system state and generates new recommendations.
    Normally recommendations are generated automatically during full analysis.
    """
    try:
        # Build context from current state
        from app.domains.ai.services.recommendation_engine import RecommendationContext

        security = await ai_anomaly_service.analyze_security_posture()
        forecasts = await forecasting_service.get_growth_forecast()

        # Try to get correlation data
        correlations = []
        network_health = {"score": 100.0}
        try:
            from app.domains.observability.services.correlation_service import (
                correlation_service,
            )

            events = await correlation_service.get_correlated_events()
            correlations = [e.to_dict() for e in events]
            health = await correlation_service.get_network_health()
            network_health = {"score": health.score}
        except Exception as e:
            logger.debug("ai.recommendations.correlation_fetch_optional", error=str(e))

        context = RecommendationContext(
            anomalies=[a.model_dump() for a in security.anomalies],
            correlations=correlations,
            forecasts=[f.model_dump() for f in forecasts],
            network_health=network_health,
        )

        recs = await recommendation_engine.generate_recommendations(context)

        return {
            "success": True,
            "generated": len(recs),
            "recommendations": [r.to_dict() for r in recs],
        }
    except Exception as e:
        logger.exception("ai.recommendations.generate.failed", error=str(e))
        return {
            "success": False,
            "error": str(e),
            "generated": 0,
            "recommendations": [],
        }


@router.patch(
    "/recommendations/{recommendation_id}/status",
    dependencies=[Depends(deps.PermissionChecker(Permission.SECURITY_WRITE))],
)
async def update_recommendation_status(
    recommendation_id: str,
    status: RecommendationStatus,
) -> dict[str, Any]:
    """
    Update the status of a recommendation.

    Valid transitions:
    - new → acknowledged, in_progress, dismissed
    - acknowledged → in_progress, dismissed
    - in_progress → completed, dismissed
    """
    try:
        # [AUTH] User extracted from JWT token via dependency injection
        # current_user available via deps.CurrentUserDep if needed
        # For audit trail, we use "api_user" placeholder (actual user logged in middleware)
        updated = await recommendation_engine.update_status(
            recommendation_id, status, by_user="api_user"
        )
        if updated:
            return {"success": True, "id": recommendation_id, "status": status.value}
        return {"success": False, "error": "Recommendation not found"}
    except Exception as e:
        logger.exception("ai.recommendations.update.failed", error=str(e))
        return {"success": False, "error": str(e)}


@router.get(
    "/recommendations/summary",
    dependencies=[Depends(deps.PermissionChecker(Permission.ANALYTICS_READ))],
)
async def get_recommendations_summary() -> dict[str, Any]:
    """
    Get a summary of recommendations by category and priority.

    Useful for dashboard widgets showing recommendation counts.
    """
    try:
        all_recs = await recommendation_engine.get_recommendations(limit=1000)

        # Count by category
        by_category = {}
        for cat in RecommendationCategory:
            by_category[cat.value] = len([r for r in all_recs if r.category == cat])

        # Count by priority
        by_priority = {}
        for pri in RecommendationPriority:
            by_priority[pri.value] = len([r for r in all_recs if r.priority == pri])

        # Count by status
        by_status = {}
        for stat in RecommendationStatus:
            by_status[stat.value] = len([r for r in all_recs if r.status == stat])

        return {
            "total": len(all_recs),
            "by_category": by_category,
            "by_priority": by_priority,
            "by_status": by_status,
            "critical_count": by_priority.get("critical", 0),
            "pending_count": by_status.get("new", 0) + by_status.get("acknowledged", 0),
        }
    except Exception as e:
        logger.exception("ai.recommendations.summary.failed", error=str(e))
        return {
            "total": 0,
            "by_category": {},
            "by_priority": {},
            "by_status": {},
            "critical_count": 0,
            "pending_count": 0,
        }


# ==============================================================================
# Performance Monitoring Endpoints
# ==============================================================================


@router.get(
    "/performance/stats",
    dependencies=[Depends(deps.PermissionChecker(Permission.SYSTEM_READ))],
)
async def get_performance_stats() -> dict[str, Any]:
    """
    Get AI system performance statistics.

    Returns latency percentiles and throughput metrics for:
    - Overall analysis pipeline
    - Security analysis
    - Forecasting
    - Correlation analysis
    """
    try:
        from app.domains.ai.performance import (
            perf_collector,
            report_cache,
            severity_cache,
        )

        return {
            "overall": perf_collector.get_stats("ai.analysis"),
            "security_analysis": perf_collector.get_stats("security_analysis"),
            "forecast_analysis": perf_collector.get_stats("forecast_analysis"),
            "correlation_analysis": perf_collector.get_stats("correlation_analysis"),
            "cache_stats": {
                "severity_cache": severity_cache.stats,
                "report_cache": report_cache.stats,
            },
        }
    except ImportError:
        return {"error": "Performance module not available"}
    except Exception as e:
        logger.exception("ai.performance.stats.failed", error=str(e))
        return {"error": str(e)}
