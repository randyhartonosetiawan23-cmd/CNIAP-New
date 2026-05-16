"""AI Orchestrator Service
=======================
Central coordinator for all AI/ML capabilities.

Provides a unified interface to:
- Anomaly Detection (Rust Engine + Python ML)
- Forecasting (Holt-Winters + Linear Regression)
- Recommendations (Rule-based Intelligence)
- Network Correlation (Cross-system Analysis)

Performance Optimizations:
- Parallel execution of independent analyses
- Result caching with TTL
- Lazy initialization of sub-services
- Resource limiting to prevent overload

This is the main entry point for AI-powered features.
"""

import asyncio
import time
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Self

from structlog import get_logger

from app.core.cache import cache
from app.domains.ai.reasoning_engine import Signal, reasoning_engine
from app.domains.ai.schemas import (
    AIInsight,
    AnomalyEvent,
    ForecastMetric,
    SecurityEarlyWarning,
)
from app.domains.ai.services.anomaly_service import ai_anomaly_service
from app.domains.ai.services.forecasting_service import forecasting_service
from app.domains.ai.services.recommendation_engine import (
    Recommendation,
    RecommendationContext,
    RecommendationPriority,
    recommendation_engine,
)

logger = get_logger("ai.orchestrator")

# Risk thresholds for AI analysis
CRITICAL_RISK_THRESHOLD = 80
HIGH_RISK_THRESHOLD = 60
MEDIUM_RISK_THRESHOLD = 40

# Performance utilities - import with fallback for graceful degradation
try:
    from app.domains.ai.performance import Timer as PerfTimer
    from app.domains.ai.performance import ai_limiter, perf_collector
except ImportError:
    # Fallback if performance module not available
    from contextlib import contextmanager

    @contextmanager
    def _dummy_timer(*args: Any, **kwargs: Any) -> Any:
        yield

    PerfTimer = _dummy_timer

    class DummyCollector:
        def record(self, *args: Any, **kwargs: Any) -> None:
            pass

    class DummyLimiter:
        async def __aenter__(self) -> Self:
            return self

        async def __aexit__(self, *args: object) -> None:
            pass

    perf_collector = DummyCollector()
    ai_limiter = DummyLimiter()


@dataclass
class AISystemStatus:
    """Overall AI system status."""

    is_healthy: bool
    anomaly_detection_active: bool
    forecasting_active: bool
    recommendation_active: bool
    correlation_active: bool
    rust_engine_connected: bool
    last_analysis: datetime | None
    active_anomalies: int
    pending_recommendations: int
    risk_score: int


@dataclass
class ComprehensiveAIReport:
    """Complete AI analysis report."""

    generated_at: datetime
    system_status: AISystemStatus
    security_posture: SecurityEarlyWarning
    forecasts: list[ForecastMetric]
    recommendations: list[Recommendation]
    insights: list[AIInsight]
    network_health_score: float
    risk_level: str  # low, medium, high, critical

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary for API response."""
        return {
            "generated_at": self.generated_at.isoformat(),
            "system_status": {
                "is_healthy": self.system_status.is_healthy,
                "anomaly_detection_active": self.system_status.anomaly_detection_active,
                "forecasting_active": self.system_status.forecasting_active,
                "recommendation_active": self.system_status.recommendation_active,
                "correlation_active": self.system_status.correlation_active,
                "rust_engine_connected": self.system_status.rust_engine_connected,
                "last_analysis": (
                    self.system_status.last_analysis.isoformat()
                    if self.system_status.last_analysis
                    else None
                ),
                "active_anomalies": self.system_status.active_anomalies,
                "pending_recommendations": self.system_status.pending_recommendations,
                "risk_score": self.system_status.risk_score,
            },
            "security_posture": {
                "anomalies": [a.model_dump() for a in self.security_posture.anomalies],
                "risk_score": self.security_posture.risk_score,
                "active_threats": self.security_posture.active_threats,
            },
            "forecasts": [f.model_dump() for f in self.forecasts],
            "recommendations": [r.to_dict() for r in self.recommendations],
            "insights": [i.model_dump() for i in self.insights],
            "network_health_score": self.network_health_score,
            "risk_level": self.risk_level,
        }


class AIOrchestrator:
    """Central AI Orchestration Service.

    Coordinates all AI/ML components to provide:
    - Unified analysis interface
    - Cross-component correlation
    - Intelligent prioritization
    - Actionable insights
    """

    CACHE_TTL = 60  # Cache results for 1 minute

    def __init__(self) -> None:
        self._last_analysis: datetime | None = None
        self._rust_connected = False

    async def get_system_status(self) -> AISystemStatus:
        """Get current AI system status."""
        # Check Rust engine connectivity
        try:
            import httpx

            from app.domains.ai.services.anomaly_service import RUST_ENGINE_URL

            async with httpx.AsyncClient(timeout=3.0) as client:
                resp = await client.get(f"{RUST_ENGINE_URL}/api/v1/health")
                self._rust_connected = resp.status_code == 200
        except Exception:
            self._rust_connected = False

        # Get active anomalies from Rust Engine (Real-time sensor)
        rust_active_anomalies = 0
        try:
            from app.domains.ai.services.anomaly_service import ai_anomaly_service

            security = await ai_anomaly_service.analyze_security_posture(
                session=None,
            )  # Quick check, no DB session needed for Rust sensors
            rust_active_anomalies = len(security.anomalies)
            risk_score = security.risk_score
        except Exception:
            risk_score = 0

        # Get pending recommendations count
        try:
            recs = await recommendation_engine.get_recommendations()
            pending_recs = len([r for r in recs if r.status.value == "new"])
        except Exception:
            pending_recs = 0

        return AISystemStatus(
            is_healthy=self._rust_connected or True,  # Can function without Rust
            anomaly_detection_active=True,
            forecasting_active=True,
            recommendation_active=True,
            correlation_active=True,
            rust_engine_connected=self._rust_connected,
            last_analysis=self._last_analysis,
            active_anomalies=rust_active_anomalies,
            pending_recommendations=pending_recs,
            risk_score=risk_score,
        )

    async def run_full_analysis(self) -> ComprehensiveAIReport:
        """Run comprehensive AI analysis across all components.

        This is the main entry point for dashboard/scheduled analysis.
        Results are cached to prevent excessive processing.

        Performance optimizations:
        - Parallel execution of independent analyses
        - Resource limiting to prevent overload
        - Result caching with 60s TTL
        """
        cache_key = "ai:full_analysis"

        # Check cache first (fast path)
        cached = await cache.get(cache_key)
        if cached:
            logger.debug("ai.analysis.cache_hit")
            perf_collector.record("ai.analysis", 0.1, success=True)
            return self._deserialize_report(cached)

        # Acquire resource limiter
        async with ai_limiter:
            start_time = time.perf_counter()
            logger.info("ai.analysis.starting")

            # Execute independent analyses in parallel for better performance
            security_task = asyncio.create_task(self._safe_security_analysis())
            forecast_task = asyncio.create_task(self._safe_forecast_analysis())
            correlation_task = asyncio.create_task(self._safe_correlation_analysis())

            # Wait for all analyses (with timeout)
            try:
                results = await asyncio.wait_for(
                    asyncio.gather(security_task, forecast_task, correlation_task),
                    timeout=30.0,  # 30 second timeout for full analysis
                )
                security_posture, forecasts, (network_health_score, correlations) = (
                    results
                )
            except TimeoutError:
                logger.warning("ai.analysis.timeout")
                security_posture = SecurityEarlyWarning(
                    anomalies=[],
                    risk_score=0,
                    active_threats=0,
                )
                forecasts = []
                network_health_score = 100.0
                correlations = []

            # Generate recommendations (depends on previous results)
            try:
                context = RecommendationContext(
                    anomalies=[a.model_dump() for a in security_posture.anomalies],
                    correlations=correlations,
                    forecasts=[f.model_dump() for f in forecasts],
                    network_health={"score": network_health_score},
                )
                recommendations = await recommendation_engine.generate_recommendations(
                    context,
                )
            except Exception as e:
                logger.exception("ai.recommendations.failed", error=str(e))
                recommendations = []

            # Generate insights (fast, in-memory operation)
            insights = await self._generate_insights(
                security_posture,
                forecasts,
                recommendations,
                network_health_score,
            )

            # [PHASE 2 INTEGRATION] AI Reasoning & Active Defense
            # Convert anomalies to signals and feed into reasoning engine for remediation
            try:
                ai_signals = []
                for anomaly in security_posture.anomalies:
                    ai_signals.append(Signal(
                        source="ai_ml",
                        severity=anomaly.severity,
                        entity_id=anomaly.username or anomaly.source_ip or "unknown",
                        message=anomaly.description,
                        timestamp=anomaly.timestamp,
                        metadata=anomaly.model_dump(),
                    ))

                if ai_signals:
                    # analyze_with_ml will trigger trigger_remediation (CoA) for criticals
                    await reasoning_engine.analyze_with_ml(ai_signals)
                    logger.info("ai.reasoning.signals_processed", count=len(ai_signals))
            except Exception as e:
                logger.exception("ai.reasoning.integration_failed", error=str(e))


            # Calculate overall risk level
            risk_level = self._calculate_risk_level(
                security_posture.risk_score,
                network_health_score,
                len(recommendations),
            )

            # Build report
            self._last_analysis = datetime.now(UTC)

            report = ComprehensiveAIReport(
                generated_at=self._last_analysis,
                system_status=await self.get_system_status(),
                security_posture=security_posture,
                forecasts=forecasts,
                recommendations=recommendations,
                insights=insights,
                network_health_score=network_health_score,
                risk_level=risk_level,
            )

            # Cache result
            await cache.set(cache_key, report.to_dict(), ttl=self.CACHE_TTL)

            elapsed_ms = (time.perf_counter() - start_time) * 1000
            perf_collector.record("ai.analysis", elapsed_ms, success=True)

            logger.info(
                "ai.analysis.completed",
                elapsed_ms=round(elapsed_ms, 2),
                anomalies=len(security_posture.anomalies),
                recommendations=len(recommendations),
                risk_level=risk_level,
            )

            return report

    async def _safe_security_analysis(self) -> SecurityEarlyWarning:
        """Execute security analysis with error handling."""
        try:
            from app.core.db import get_async_session

            with PerfTimer(perf_collector, "security_analysis"):
                async with get_async_session() as db:
                    return await ai_anomaly_service.analyze_security_posture(session=db)
        except Exception as e:
            logger.exception("ai.security_analysis.failed", error=str(e))
            return SecurityEarlyWarning(anomalies=[], risk_score=0, active_threats=0)

    async def _safe_forecast_analysis(self) -> list[ForecastMetric]:
        """Execute forecast analysis with error handling."""
        try:
            with PerfTimer(perf_collector, "forecast_analysis"):
                return await forecasting_service.get_growth_forecast()
        except Exception as e:
            logger.exception("ai.forecasting.failed", error=str(e))
            return []

    async def _safe_correlation_analysis(self) -> tuple[float, list[dict[str, Any]]]:
        """Execute correlation analysis with error handling."""
        try:
            with PerfTimer(perf_collector, "correlation_analysis"):
                from app.domains.observability.services.correlation_service import (
                    correlation_service,
                )

                health = await correlation_service.get_network_health()
                corr_events = await correlation_service.get_correlated_events()
                return health.score, [e.to_dict() for e in corr_events]
        except Exception as e:
            logger.warning("ai.correlation.failed", error=str(e))
            return 100.0, []

    async def _generate_insights(
        self,
        security: SecurityEarlyWarning,
        forecasts: list[ForecastMetric],
        recommendations: list[Recommendation],
        health_score: float,
    ) -> list[AIInsight]:
        """Generate human-readable insights from analysis results."""
        insights: list[AIInsight] = []
        now = datetime.now(UTC)

        # Insight from security posture
        if security.risk_score > 70:
            insights.append(
                AIInsight(
                    id="insight-security-high-risk",
                    type="anomaly",
                    title="Elevated Security Risk",
                    description=f"Security risk score is {security.risk_score}/100 with {security.active_threats} active threats requiring attention.",
                    confidence=0.95,
                    timestamp=now.isoformat(),
                ),
            )
        elif security.risk_score < 30:
            insights.append(
                AIInsight(
                    id="insight-security-healthy",
                    type="prediction",
                    title="Security Posture Healthy",
                    description="No significant security threats detected. System is operating within normal parameters.",
                    confidence=0.90,
                    timestamp=now.isoformat(),
                ),
            )

        # Insights from forecasts
        for forecast in forecasts:
            if forecast.is_growth and forecast.trend_percentage > 15:
                insights.append(
                    AIInsight(
                        id=f"insight-growth-{forecast.metric_name.lower().replace(' ', '-')}",
                        type="prediction",
                        title=f"{forecast.metric_name} Growth Alert",
                        description=f"Predicted {forecast.trend_percentage:.1f}% growth. Current: {forecast.current_value:.1f}, Predicted: {forecast.predicted_value:.1f}. Plan for capacity accordingly.",
                        confidence=0.80,
                        timestamp=now.isoformat(),
                    ),
                )

        # Insights from recommendations
        critical_recs = [
            r for r in recommendations if r.priority == RecommendationPriority.CRITICAL
        ]
        if critical_recs:
            insights.append(
                AIInsight(
                    id="insight-critical-actions",
                    type="recommendation",
                    title=f"{len(critical_recs)} Critical Action(s) Required",
                    description=f"There are {len(critical_recs)} critical recommendations requiring immediate attention. Review the recommendations panel for details.",
                    confidence=0.98,
                    timestamp=now.isoformat(),
                ),
            )

        # Network health insight
        if health_score < 70:
            insights.append(
                AIInsight(
                    id="insight-network-health",
                    type="anomaly",
                    title="Network Health Degraded",
                    description=f"Network health score is {health_score:.0f}/100. Multiple systems may be affected. Review correlated events for root cause.",
                    confidence=0.85,
                    timestamp=now.isoformat(),
                ),
            )

        return insights

    def _calculate_risk_level(
        self,
        security_risk: int,
        health_score: float,
        recommendation_count: int,
    ) -> str:
        """Calculate overall risk level."""
        # Weighted score
        weighted = (
            security_risk * 0.5
            + (100 - health_score) * 0.3
            + min(recommendation_count * 5, 50) * 0.2
        )

        if weighted >= CRITICAL_RISK_THRESHOLD:
            return "critical"
        if weighted >= HIGH_RISK_THRESHOLD:
            return "high"
        if weighted >= MEDIUM_RISK_THRESHOLD:
            return "medium"
        return "low"

    def _deserialize_report(self, data: dict[str, Any]) -> ComprehensiveAIReport:
        """Deserialize cached report data."""
        # Simplified deserialization - in production use proper Pydantic models
        from app.domains.ai.schemas import AnomalySeverity

        status_data = data.get("system_status", {})
        status = AISystemStatus(
            is_healthy=status_data.get("is_healthy", True),
            anomaly_detection_active=status_data.get("anomaly_detection_active", True),
            forecasting_active=status_data.get("forecasting_active", True),
            recommendation_active=status_data.get("recommendation_active", True),
            correlation_active=status_data.get("correlation_active", True),
            rust_engine_connected=status_data.get("rust_engine_connected", False),
            last_analysis=(
                datetime.fromisoformat(status_data["last_analysis"])
                if status_data.get("last_analysis")
                else None
            ),
            active_anomalies=status_data.get("active_anomalies", 0),
            pending_recommendations=status_data.get("pending_recommendations", 0),
            risk_score=status_data.get("risk_score", 0),
        )

        security_data = data.get("security_posture", {})
        anomalies = [
            AnomalyEvent(
                id=a["id"],
                timestamp=(
                    datetime.fromisoformat(a["timestamp"])
                    if isinstance(a["timestamp"], str)
                    else a["timestamp"]
                ),
                type=a["type"],
                severity=(
                    AnomalySeverity(a["severity"])
                    if isinstance(a["severity"], str)
                    else a["severity"]
                ),
                description=a["description"],
                affected_entity=a["affected_entity"],
                confidence_score=a["confidence_score"],
                action_required=a["action_required"],
                narrative_report=a.get("narrative_report"),
            )
            for a in security_data.get("anomalies", [])
        ]

        security = SecurityEarlyWarning(
            anomalies=anomalies,
            risk_score=security_data.get("risk_score", 0),
            active_threats=security_data.get("active_threats", 0),
        )

        forecasts = [ForecastMetric(**f) for f in data.get("forecasts", [])]

        insights = [AIInsight(**i) for i in data.get("insights", [])]

        return ComprehensiveAIReport(
            generated_at=datetime.fromisoformat(data["generated_at"]),
            system_status=status,
            security_posture=security,
            forecasts=forecasts,
            recommendations=[],  # Don't deserialize complex recommendations
            insights=insights,
            network_health_score=data.get("network_health_score", 100.0),
            risk_level=data.get("risk_level", "low"),
        )

    async def get_quick_status(self) -> dict[str, Any]:
        """Get quick AI status for dashboard header.
        Lightweight check without full analysis.
        """
        status = await self.get_system_status()

        # Add ML model status
        ml_status: dict[str, Any] = {}
        try:
            from app.domains.ai.ml.inference_service import ml_inference_service

            ml_status = ml_inference_service.get_status()
        except Exception:
            ml_status = {"models_loaded": False}

        return {
            "ai_active": status.is_healthy,
            "rust_connected": status.rust_engine_connected,
            "active_anomalies": status.active_anomalies,
            "pending_actions": status.pending_recommendations,
            "risk_score": status.risk_score,
            "last_analysis": (
                status.last_analysis.isoformat() if status.last_analysis else None
            ),
            "ml_models": ml_status,
        }

    async def get_lstm_forecast(self) -> dict[str, Any] | None:
        """[TIER 3] Get traffic forecast from LSTM model.

        Returns LSTM-based predictions if model is available,
        otherwise returns None (caller should fallback to linear trend).
        """
        try:
            from app.db.session import session_scope
            from app.domains.ai.ml.inference_service import ml_inference_service

            if not ml_inference_service.has_persistent_models:
                # Try loading models
                async with session_scope() as session:
                    await ml_inference_service.load_models(session)

            if ml_inference_service._traffic_lstm is None:
                return None

            # Get recent data for input sequence
            import numpy as np
            from sqlmodel import text

            from app.core.config import settings

            async with session_scope() as session:
                seq_len = settings.ML_LSTM_SEQUENCE_LENGTH

                stmt = text("""
                    SELECT
                        DATE(usage_date) as day,
                        SUM(upload_bytes + download_bytes) as bytes_total,
                        SUM(session_count) as session_count,
                        COUNT(DISTINCT username) as unique_users,
                        EXTRACT(DOW FROM usage_date) as day_of_week
                    FROM analytics_user_daily_usage
                    WHERE usage_date >= NOW() - INTERVAL ':days days'
                      AND is_finalized = true
                    GROUP BY DATE(usage_date), EXTRACT(DOW FROM usage_date)
                    ORDER BY day ASC
                    LIMIT :limit
                """)

                result = await session.execute(
                    stmt,
                    {"days": seq_len + 7, "limit": seq_len},
                )
                rows = result.fetchall()

            if len(rows) < seq_len:
                return None

            # Build feature array matching training format
            data = []
            for row in rows:
                dow = float(row[4] if row[4] is not None else 0)
                data.append(
                    [
                        float(row[1] or 0),
                        float(row[2] or 0),
                        float(row[3] or 0),
                        np.sin(2 * np.pi * dow / 7),
                        np.cos(2 * np.pi * dow / 7),
                        1.0 if dow in (0, 6) else 0.0,
                    ],
                )

            recent_data = np.array(data[-seq_len:], dtype=np.float32)
            return ml_inference_service.forecast_traffic(recent_data)

        except Exception as e:
            logger.warning("ai.orchestrator.lstm_forecast_failed", error=str(e))
            return None


# Singleton instance
ai_orchestrator = AIOrchestrator()
