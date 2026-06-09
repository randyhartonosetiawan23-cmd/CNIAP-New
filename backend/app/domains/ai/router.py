"""AI & Automation Router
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

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from structlog import get_logger

from app.api import deps
from app.core.rate_limit import get_rate_limit_dependencies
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
# Request / Response Models
# ==============================================================================


class ResolveRequest(BaseModel):
    """Body for the resolve-anomaly endpoint.

    When ``false_positive=True`` the event is marked as a false positive and
    per-IP feedback is recorded in the AnomalyFeedback store (Req 14.1).
    """

    false_positive: bool = False


# ==============================================================================
# Internal helpers
# ==============================================================================


async def _record_false_positive_feedback(session: Any, source_ip: str) -> None:
    """Record a false-positive label for a source IP in the AnomalyFeedback store.

    Increments false_positive_count for the IP.  Sets allow_listed=True when the
    count reaches the threshold (3 reports).

    Req 14.3: per-IP allow-listing at threshold.
    """
    from sqlmodel import select

    from app.domains.ai.models.ai_core_models import AnomalyFeedback

    ALLOW_LIST_THRESHOLD = 3

    existing = await session.execute(
        select(AnomalyFeedback).where(AnomalyFeedback.source_ip == source_ip)
    )
    feedback = existing.scalar_one_or_none()

    if feedback is None:
        feedback = AnomalyFeedback(
            source_ip=source_ip,
            false_positive_count=1,
            allow_listed=False,
            updated_at=datetime.now(UTC),
        )
        session.add(feedback)
    else:
        feedback.false_positive_count += 1
        feedback.updated_at = datetime.now(UTC)
        if feedback.false_positive_count >= ALLOW_LIST_THRESHOLD:
            feedback.allow_listed = True
        session.add(feedback)


# ==============================================================================
# AI System Status Endpoints
# ==============================================================================


@router.get(
    "/status",
    dependencies=[Depends(deps.PermissionChecker(Permission.ANALYTICS_READ))],
)
async def get_ai_status() -> dict[str, Any]:
    """Get quick AI system status for dashboard header.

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
    """Run comprehensive AI analysis across all components.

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
async def get_security_warnings(session: deps.SessionDep) -> SecurityEarlyWarning:
    """Get AI-detected early warnings:
    - Port scans
    - Traffic spikes
    - Auth failures
    - New devices
    """
    try:
        return await ai_anomaly_service.analyze_security_posture(session=session)
    except Exception as e:
        logger.debug("ai.security_warnings.failed", error=str(e))
        # [SECURITY] Return empty warning instead of 500 error
        return SecurityEarlyWarning(anomalies=[], risk_score=0, active_threats=0)


@router.get(
    "/forecast/growth",
    dependencies=[Depends(deps.PermissionChecker(Permission.REPORT_READ))],
)
async def get_growth_forecast() -> list[ForecastMetric]:
    """Get long-term growth trends and baseline deviations.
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
    summary="Security Posture (Widget Alias)",
    description="Alias of `/ai/security/early-warning` — returns security posture data in the shape expected by the SecurityPostureWidget frontend component.",
    tags=["AI & Automation"],
)
async def get_security_posture_alias(session: deps.SessionDep) -> SecurityEarlyWarning:
    """Widget-compatible alias for AI security posture. Delegates to /ai/security/early-warning."""
    return await get_security_warnings(session)


@router.get(
    "/forecasts",
    dependencies=[Depends(deps.PermissionChecker(Permission.REPORT_READ))],
    summary="Forecasts (Widget Alias)",
    description="Alias of `/ai/forecast/growth` — returns list of ForecastMetric in the shape expected by the AiForecaster frontend component.",
    tags=["AI & Automation"],
)
async def get_forecasts_alias() -> list[ForecastMetric]:
    """Widget-compatible alias for AI growth forecasts. Delegates to /ai/forecast/growth."""
    return await get_growth_forecast()


@router.get(
    "/insights",
    dependencies=[Depends(deps.PermissionChecker(Permission.REPORT_READ))],
)
async def get_ai_insights(session: deps.SessionDep) -> list[AIInsight]:
    """Get AI-generated insights combining anomalies and forecasts.

    Returns actionable insights for:
    - Detected anomalies requiring attention
    - Capacity predictions with recommendations
    - Performance optimization suggestions
    """
    from app.domains.ai.ml.networks import ONNX_AVAILABLE

    engine_type = "onnx" if ONNX_AVAILABLE else "torch"

    try:
        insights: list[AIInsight] = []

        # 1. Analyze security anomalies
        security = await ai_anomaly_service.analyze_security_posture(session=session)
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
                        engine=engine_type,
                    )
                    for anomaly in security.anomalies[:5]
                ],
            )

        # 2. Get forecasts (Combined Long-Term + Short-Term Rust Predictions)
        GROWTH_THRESHOLD_PERCENT = 10
        forecasts = await forecasting_service.get_growth_forecast()

        # Add long-term forecasts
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
                    engine=engine_type,
                )
                for forecast in forecasts
                if forecast.is_growth
                and forecast.trend_percentage > GROWTH_THRESHOLD_PERCENT
            ],
        )

        # 2b. [NEW] Add Short-Term Rust Holt-Winters Predictions
        try:
            # [COMPAT] Using top-level ai_anomaly_service
            rust_data = await ai_anomaly_service._fetch_rust_data()
            if rust_data and rust_data.get("predictions"):
                rust_preds = rust_data["predictions"].get("predictions", [])
                for rp in rust_preds:
                    if (
                        rp.get("predicted_flows", 0) > 40000
                    ):  # Threshold for "High Traffic" alert
                        insights.append(
                            AIInsight(
                                id=f"rust-pred-{rp.get('timestamp')}",
                                type="prediction",
                                title="Data-Plane Traffic Alert",
                                description=f"Rust Engine predicts spike to {rp.get('predicted_flows'):,} flows. Engine: Holt-Winters (HW).",
                                confidence=0.92,
                                timestamp=rp.get("timestamp"),
                                engine="rust_hw",
                            ),
                        )
        except Exception as e:
            logger.debug("ai.insights.rust_preds_failed", error=str(e))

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
                    engine="heuristic",
                ),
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
        RecommendationCategory | None,
        Query(description="Filter by category"),
    ] = None,
    priority: Annotated[
        RecommendationPriority | None,
        Query(description="Filter by priority"),
    ] = None,
    status: Annotated[
        RecommendationStatus | None,
        Query(description="Filter by status"),
    ] = None,
    limit: Annotated[
        int,
        Query(ge=1, le=100, description="Maximum number of results"),
    ] = 20,
) -> list[dict[str, Any]]:
    """Get AI-generated recommendations.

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
async def generate_recommendations(session: deps.SessionDep) -> dict[str, Any]:
    """Manually trigger recommendation generation.

    This analyzes current system state and generates new recommendations.
    Normally recommendations are generated automatically during full analysis.
    """
    try:
        # Build context from current state
        from app.domains.ai.services.recommendation_engine import RecommendationContext

        security = await ai_anomaly_service.analyze_security_posture(session=session)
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
    current_user: deps.CurrentUserDep,
) -> dict[str, Any]:
    """Update the status of a recommendation.

    Valid transitions:
    - new → acknowledged, in_progress, dismissed
    - acknowledged → in_progress, dismissed
    - in_progress → completed, dismissed
    """
    try:
        # [AUTH] User extracted from JWT token via dependency injection
        # Actual user logged via JWT dependency for audit trailing
        updated = await recommendation_engine.update_status(
            recommendation_id,
            status,
            by_user=current_user.username,
        )
        if updated:
            return {"success": True, "id": recommendation_id, "status": status.value}
        raise HTTPException(
            status_code=404,
            detail=f"Recommendation {recommendation_id} not found",
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("ai.recommendations.update.failed", error=str(e))
        raise HTTPException(
            status_code=500,
            detail="Failed to update recommendation status",
        ) from e


@router.get(
    "/recommendations/summary",
    dependencies=[Depends(deps.PermissionChecker(Permission.ANALYTICS_READ))],
)
async def get_recommendations_summary() -> dict[str, Any]:
    """Get a summary of recommendations by category and priority.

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
    """Get AI system performance statistics.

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
        raise HTTPException(
            status_code=503,
            detail="Performance monitoring module not available",
        ) from None
    except Exception as e:
        logger.exception("ai.performance.stats.failed", error=str(e))
        raise HTTPException(
            status_code=500,
            detail="Failed to retrieve performance stats",
        ) from e


# ==============================================================================
# Anomaly History Endpoints
# ==============================================================================


@router.get(
    "/anomalies/history",
    dependencies=[
        Depends(deps.PermissionChecker(Permission.SECURITY_READ)),
        *get_rate_limit_dependencies("global"),
    ],
)
async def get_anomaly_history(
    session: deps.SessionDep,
    hours: Annotated[
        int,
        Query(ge=1, le=168, description="Look-back window in hours (max 7 days)"),
    ] = 24,
    severity: Annotated[
        str | None,
        Query(description="Filter by severity: low, medium, high, critical"),
    ] = None,
    limit: Annotated[
        int,
        Query(ge=1, le=200, description="Maximum number of events"),
    ] = 50,
) -> dict[str, Any]:
    """Get historical anomaly events persisted by the RabbitMQ consumer.

    Events are enriched by the ForensicIntelligenceEngine with:
    - Narrative explanations
    - Contextual severity scores
    - Recommended actions

    Use `hours` to control the look-back window (1-168 hours).
    """
    try:
        from datetime import timedelta

        from sqlmodel import select

        from app.domains.ai.models.ai_core_models import AnomalyEvent as AnomalyEventDB
        from app.domains.ai.schemas import AnomalySeverity

        cutoff = datetime.now(UTC) - timedelta(hours=hours)
        query = select(AnomalyEventDB).where(AnomalyEventDB.timestamp >= cutoff)
        if severity:
            try:
                sev = AnomalySeverity(severity.lower())
                query = query.where(AnomalyEventDB.severity == sev)
            except ValueError:
                pass  # Invalid severity string — ignore filter

        query = query.order_by(AnomalyEventDB.timestamp.desc()).limit(limit)
        result = await session.execute(query)
        events = result.scalars().all()

        return {
            "total": len(events),
            "hours": hours,
            "events": [
                {
                    "id": str(e.id),
                    "timestamp": e.timestamp.isoformat(),
                    "type": e.type,
                    "severity": e.severity.value if e.severity else "unknown",
                    "description": e.description,
                    "affected_entity": e.affected_entity,
                    "confidence_score": e.confidence_score,
                    "action_taken": e.action_taken,
                    "is_resolved": e.is_resolved,
                    "source": e.source,
                    "narrative_report": e.narrative_report,
                }
                for e in events
            ],
        }
    except Exception as e:
        logger.exception("ai.anomaly_history.failed", error=str(e))
        return {"total": 0, "hours": hours, "events": []}


@router.patch(
    "/anomalies/{anomaly_id}/resolve",
    dependencies=[
        Depends(deps.PermissionChecker(Permission.SECURITY_WRITE)),
        *get_rate_limit_dependencies("write"),
    ],
)
async def resolve_anomaly(
    anomaly_id: str,
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    body: ResolveRequest = ResolveRequest(),
) -> dict[str, Any]:
    """Mark a persisted anomaly as resolved.

    Resolved anomalies are excluded from active_threats count
    and future action_required calculations.

    When ``body.false_positive=True`` the event is also labelled as a false
    positive and per-IP feedback is recorded in the AnomalyFeedback store
    (incrementing ``false_positive_count``; setting ``allow_listed=True`` once
    the count reaches the threshold of 3). Req 14.1, 14.3.
    """
    try:
        import uuid

        from sqlmodel import select

        from app.domains.ai.models.ai_core_models import AnomalyEvent as AnomalyEventDB

        query = select(AnomalyEventDB).where(
            AnomalyEventDB.id == uuid.UUID(anomaly_id),
        )
        result = await session.execute(query)
        event = result.scalar_one_or_none()

        if not event:
            raise HTTPException(
                status_code=404,
                detail=f"Anomaly {anomaly_id} not found",
            )

        event.is_resolved = True
        event.action_taken = f"resolved_by:{current_user.username}"

        if body.false_positive:
            event.is_false_positive = True
            await _record_false_positive_feedback(session, event.affected_entity)

        session.add(event)
        await session.commit()

        logger.info(
            "anomaly.resolved",
            id=anomaly_id,
            by_user=current_user.username,
            false_positive=body.false_positive,
        )
        return {
            "success": True,
            "id": anomaly_id,
            "resolved_by": current_user.username,
            "false_positive": body.false_positive,
        }

    except HTTPException:
        raise
    except ValueError:
        raise HTTPException(
            status_code=422,
            detail="Invalid anomaly ID format — must be a valid UUID",
        ) from None
    except Exception as e:
        logger.exception("ai.anomaly_resolve.failed", error=str(e))
        raise HTTPException(status_code=500, detail="Failed to resolve anomaly") from e


# ==============================================================================
# ML Model Management Endpoints
# ==============================================================================


@router.get(
    "/models/status",
    dependencies=[
        Depends(deps.PermissionChecker(Permission.SYSTEM_READ)),
        *get_rate_limit_dependencies("global"),
    ],
)
async def get_model_status() -> dict[str, Any]:
    """Get status of ML models (IsolationForest, LOF, LSTM, Autoencoder).

    Returns:
    - Whether persistent models are trained and available
    - Model version and loading metadata per model type
    - Tier 1 (stateless fallback) vs Tier 2/3 (persistent models) status

    """
    try:
        from app.domains.ai.ml.inference_service import ml_inference_service

        status = ml_inference_service.get_status()
        return {
            "tier1_active": True,  # IsolationForest fallback always available
            "tier2_active": ml_inference_service.has_persistent_models,
            "persistent_models_available": ml_inference_service.has_persistent_models,
            **status,
        }
    except Exception as e:
        logger.exception("ai.model_status.failed", error=str(e))
        return {
            "tier1_active": True,
            "tier2_active": False,
            "persistent_models_available": False,
            "error": str(e),
        }


@router.post(
    "/models/train",
    dependencies=[
        Depends(deps.PermissionChecker(Permission.SYSTEM_MAINTENANCE)),
        *get_rate_limit_dependencies("strict"),
    ],
)
async def trigger_model_training() -> dict[str, Any]:
    """Trigger ML model retraining pipeline.

    Training phases:
    1. Tier 2: IsolationForest + LOF (from recent sessions)
    2. Tier 3: LSTM Traffic Forecasting (from flow data)
    3. Tier 3: LSTM Anomaly Autoencoder (from anomaly patterns)

    This is an async background operation — response is immediate.
    Check `/ai/models/status` for training completion.
    """
    try:
        import asyncio

        from app.domains.ai.ml.training_service import ml_training_service

        if ml_training_service.is_training:
            return {
                "success": False,
                "status": "already_running",
                "message": "Training pipeline is already in progress.",
            }

        # Fire-and-forget background training
        async def _train() -> None:
            try:
                await ml_training_service.run_full_training_pipeline(max_hours=2)
                logger.info("ai.model_training.completed")
            except Exception as train_err:
                logger.exception("ai.model_training.failed", error=str(train_err))

        task = asyncio.create_task(_train())
        task.add_done_callback(lambda t: t.exception() if not t.cancelled() else None)

        return {
            "success": True,
            "status": "training_started",
            "message": "Model training initiated in background. Check /ai/models/status for updates.",
        }
    except Exception as e:
        logger.exception("ai.model_train.failed", error=str(e))
        raise HTTPException(
            status_code=500,
            detail="Failed to initiate model training",
        ) from e


# ==============================================================================
# AI Reasoning Engine Endpoints
# ==============================================================================


@router.post(
    "/reasoning/analyze",
    dependencies=[
        Depends(deps.PermissionChecker(Permission.SECURITY_READ)),
        *get_rate_limit_dependencies("write"),
    ],
)
async def run_reasoning_analysis(
    signals: list[dict[str, Any]],
) -> dict[str, Any]:
    """Run the hybrid Reasoning Engine on a set of signals.

    Accepts signals from any source (RADIUS, Zabbix, Syslog) and returns
    correlated hypotheses with confidence scores and recommended actions.

    Signal format:
    ```json
    {
        "source": "radius",
        "severity": "warning",
        "entity_id": "user@example.com",
        "message": "Authentication failure",
        "timestamp": "2026-03-01T12:00:00Z"
    }
    ```
    """
    try:
        from app.domains.ai.reasoning_engine import ReasoningEngine, Signal

        engine = ReasoningEngine()
        parsed_signals = []
        for s in signals:
            try:
                parsed_signals.append(
                    Signal(
                        source=s.get("source", "unknown"),
                        severity=s.get("severity", "info"),
                        entity_id=s.get("entity_id", "unknown"),
                        message=s.get("message", ""),
                        timestamp=datetime.fromisoformat(
                            s.get("timestamp", datetime.now(UTC).isoformat()),
                        ),
                        metadata=s.get("metadata", {}),
                    ),
                )
            except Exception as e:
                logger.debug("ai.reasoning.signal_parse_failed", error=str(e))
                continue  # Skip malformed signals

        hypotheses = engine.analyze(parsed_signals)

        return {
            "signals_processed": len(parsed_signals),
            "hypotheses": [
                {
                    "confidence_score": h.confidence_score,
                    "summary": h.summary,
                    "root_cause_candidate": h.root_cause_candidate,
                    "recommended_action": h.recommended_action,
                    "risk_level": h.risk_level,
                    "contributing_signals_count": len(h.contributing_signals),
                }
                for h in hypotheses
            ],
        }
    except Exception as e:
        logger.exception("ai.reasoning.analyze.failed", error=str(e))
        return {"signals_processed": 0, "hypotheses": [], "error": str(e)}


# ==============================================================================
# Widget-Compatible Aliases
# ==============================================================================
# [COMPAT] These endpoints return shapes expected by frontend widget components


@router.get(
    "/anomalies/recent",
    dependencies=[Depends(deps.PermissionChecker(Permission.SECURITY_READ))],
    summary="Recent Anomaly Alerts (Widget)",
    description="Returns the last N anomaly events in `{ alerts: [...] }` shape expected by the **AnomalyAlertWidget** dashboard component. Sourced from `anomaly_events` table, last 24 hours.",
    tags=["AI & Automation"],
    responses={
        200: {
            "description": "List of recent anomaly alerts",
            "content": {
                "application/json": {
                    "example": {
                        "alerts": [
                            {
                                "id": "uuid",
                                "timestamp": "2026-03-04T10:00:00Z",
                                "severity": "high",
                                "type": "bandwidth_spike",
                                "message": "Anomaly detected",
                                "source": "ai-engine",
                                "acknowledged": False,
                            },
                        ],
                    },
                },
            },
        },
    },
)
async def get_recent_anomalies(
    session: deps.SessionDep,
    limit: Annotated[int, Query(ge=1, le=50, description="Max alerts to return")] = 10,
) -> dict[str, Any]:
    """Widget-compatible endpoint for AnomalyAlertWidget.
    Returns `{ alerts: [...] }` shape from the last 24 hours of anomaly_events.
    """
    try:
        from datetime import timedelta

        from sqlmodel import select

        from app.domains.ai.models.ai_core_models import AnomalyEvent as AnomalyEventDB

        cutoff = datetime.now(UTC) - timedelta(hours=24)
        query = (
            select(AnomalyEventDB)
            .where(AnomalyEventDB.timestamp >= cutoff)
            .order_by(AnomalyEventDB.timestamp.desc())
            .limit(limit)
        )
        result = await session.execute(query)
        events = result.scalars().all()

        alerts = [
            {
                "id": str(e.id),
                "timestamp": e.timestamp.isoformat(),
                "severity": e.severity.value if e.severity else "info",
                "type": e.type or "unknown",
                "message": e.description or f"Anomaly detected: {e.type}",
                "source": e.source or "ai-engine",
                "acknowledged": bool(e.is_resolved),
            }
            for e in events
        ]
        return {"alerts": alerts}
    except Exception as e:
        logger.warning("ai.anomalies.recent.failed", error=str(e))
        return {"alerts": []}


@router.get(
    "/predictions/trend",
    dependencies=[Depends(deps.PermissionChecker(Permission.REPORT_READ))],
    summary="Trend Predictions (Widget)",
    description="Returns `{ forecasts: [...] }` in camelCase shape expected by the **TrendForecastWidget** dashboard component. Each item includes `metric`, `currentValue`, `predictedValue`, `trend`, `confidence`, and optional `alertMessage`.",
    tags=["AI & Automation"],
    responses={
        200: {
            "description": "Trend forecasts for dashboard widget",
            "content": {
                "application/json": {
                    "example": {
                        "forecasts": [
                            {
                                "metric": "bandwidth_usage",
                                "currentValue": 85.2,
                                "predictedValue": 94.1,
                                "predictedTime": "2026-03-11T10:00:00Z",
                                "trend": "increasing",
                                "confidence": 0.82,
                                "alert": True,
                                "alertMessage": "Capacity review recommended",
                            },
                        ],
                    },
                },
            },
        },
    },
)
async def get_predictions_trend() -> dict[str, Any]:
    """Widget-compatible endpoint for TrendForecastWidget.
    Returns `{ forecasts: [...] }` with camelCase fields and trend direction.
    Sourced from forecasting_service.get_growth_forecast().
    """
    try:
        from datetime import timedelta

        metrics = await forecasting_service.get_growth_forecast()
        now = datetime.now(UTC)

        forecasts = [
            {
                "metric": m.metric_name,
                "currentValue": m.current_value,
                "predictedValue": m.predicted_value,
                "predictedTime": (now + timedelta(days=7)).isoformat(),
                "trend": (
                    "increasing"
                    if m.is_growth and m.trend_percentage > 2
                    else "decreasing"
                    if not m.is_growth and m.trend_percentage < -2
                    else "stable"
                ),
                "confidence": 0.82,
                "alert": m.is_growth and abs(m.trend_percentage) > 15,
                "alertMessage": (
                    f"{m.metric_name} growing {m.trend_percentage:.1f}% — capacity review recommended"
                    if m.is_growth and abs(m.trend_percentage) > 15
                    else None
                ),
            }
            for m in metrics
        ]
        return {"forecasts": forecasts}
    except Exception as e:
        logger.warning("ai.predictions.trend.failed", error=str(e))
        return {"forecasts": []}
