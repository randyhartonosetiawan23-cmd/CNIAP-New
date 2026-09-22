"""AI Anomaly Detection Service - CNIAP Enterprise v2.

[SECURE SDLC] AI-powered security threat detection with Rust Engine integration.
[OWASP A04:2021] Insecure Design - Detects anomalous patterns proactively.
[ZERO TRUST] Assume breach - continuous monitoring and verification.

Architecture Role:
    This service acts as the "Security Brain" - aggregating signals from:
    1. Rust Engine (real-time flow anomalies via EWMA)
    2. Time Context (academic calendar awareness)
    3. ForensicIntelligenceEngine (explainable severity & narrative generation)

Integration Flow:
    Rust Engine ──(HTTP)──→ Python (this service) ──→ Dashboard
                              ↓
                         Notification Service
                              ↓
                         User Alerts

Data Sources:
    - /api/v1/anomalies/recent (Rust) - EWMA-detected traffic anomalies
    - /api/v1/predictions (Rust) - Holt-Winters capacity forecasts
    - TimeEngine (Python) - Academic period context

Security Notes:
    - Falls back to demo mode if Rust unavailable (graceful degradation)
    - All anomalies logged for audit trail
    - High severity alerts trigger notifications
"""

# ============================================================
# CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Use the canonical Rust collector-status route.
# REASON      : The AI read path requested the legacy route while the Rust API
#               defines /api/v1/collectors as canonical.
# RISK        : Older Rust deployments without the compatibility alias could
#               temporarily fail this optional AI signal.
# MITIGATION  : Rust retains the legacy alias during rollout; failures already
#               degrade to the existing demo/DB-only mode.
# TESTING     : Required: anomaly read-path tests and backend Ruff/mypy checks.
# APPROVAL    : Pending repository review.
# REF         : CNIAP-COLLECTOR-ROUTE-COMPAT-2026-08-29
# ============================================================

import os
import uuid
from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING, Any

import httpx
from structlog import get_logger

from app.domains.academic.services.time_engine import TimeEngine
from app.domains.ai.schemas import AnomalyEvent, AnomalySeverity, SecurityEarlyWarning
from app.domains.analytics.services.forensic_engine import (
    AnomalyType,
    ForensicContext,
    ForensicIntelligenceEngine,
    SeverityLevel,
)
from app.domains.observability.models.notification import NotificationType
from app.domains.observability.services.notification_service import notification_service

if TYPE_CHECKING:
    from sqlmodel.ext.asyncio.session import AsyncSession

logger = get_logger("ai.anomaly")

# Rust engine URL (default localhost:8090)
RUST_ENGINE_URL = os.getenv("RUST_ENGINE_URL", "http://localhost:8090")


class AnomalyDetectionService:
    """[ENTERPRISE] AI Anomaly Detection Service.

    Enhanced to fetch real data from Rust Engine:
    - Traffic anomalies from NetFlow analysis
    - Predictions from Holt-Winters model
    - Cache statistics for performance insights

    Falls back to demo mode if Rust engine unavailable.

    Now uses ForensicIntelligenceEngine for:
    - Explainable severity calculation
    - Structured report generation
    - Action plan with trace
    """

    def __init__(self) -> None:
        # Enterprise forensic engine for explainable severity and reports
        self.forensic_engine = ForensicIntelligenceEngine()
        from app.core.config import settings

        self.headers = {
            "Content-Type": "application/json",
        }
        if settings.INTERNAL_API_KEY:
            self.headers["X-API-Key"] = settings.INTERNAL_API_KEY.get_secret_value()

    def _map_to_anomaly_type(self, rust_type: str) -> AnomalyType:
        """Map Rust anomaly type string to ForensicEngine AnomalyType enum."""
        rust_type_map: dict[str, AnomalyType] = {
            "ScanPattern": AnomalyType.PORT_SCAN,
            "RateBurstAnomaly": AnomalyType.TRAFFIC_SPIKE,
            "SeasonalAnomaly": AnomalyType.TRAFFIC_SPIKE,
            "BruteForce": AnomalyType.BRUTE_FORCE,
            "DataExfiltration": AnomalyType.DATA_EXFILTRATION,
        }
        return rust_type_map.get(rust_type, AnomalyType.GENERIC)

    # [DATE: 2026-09-22] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Isolate Rust endpoint failures during the read-only AI pull.
    # REASON  : A slow prediction query discarded healthy collector and anomaly data.
    # IMPACT  : FastAPI AI degradation path and Rust Engine observability.
    # REF     : CNIAP-RUST-PREDICTION-DEGRADATION-2026-09-22
    async def _fetch_rust_data(self) -> dict | None:
        """Fetch available real-time data from Rust without cascading failures."""
        try:
            async with httpx.AsyncClient(timeout=5.0, headers=self.headers) as client:

                async def _get_json(
                    endpoint: str,
                    fallback: dict[str, object] | None = None,
                ) -> dict[str, object] | None:
                    try:
                        response = await client.get(f"{RUST_ENGINE_URL}{endpoint}")
                    except Exception as exc:
                        logger.warning(
                            "rust_engine.endpoint_failed",
                            endpoint=endpoint,
                            error=str(exc),
                        )
                        return fallback

                    if response.status_code != 200:
                        logger.warning(
                            "rust_engine.endpoint_unhealthy",
                            endpoint=endpoint,
                            status_code=response.status_code,
                        )
                        return fallback

                    try:
                        payload = response.json()
                    except ValueError as exc:
                        logger.warning(
                            "rust_engine.endpoint_invalid_json",
                            endpoint=endpoint,
                            error=str(exc),
                        )
                        return fallback

                    return payload if isinstance(payload, dict) else fallback

                collectors = await _get_json("/api/v1/collectors")
                predictions = await _get_json("/api/v1/predictions")
                cache = await _get_json("/api/v1/cache/stats")
                recent_anomalies = await _get_json(
                    "/api/v1/anomalies/recent",
                    {"anomalies": []},
                )

                return {
                    "collectors": collectors,
                    "predictions": predictions,
                    "cache": cache,
                    "recent_anomalies": recent_anomalies,
                    "source": "rust_engine",
                }
        except Exception as exc:
            logger.info("rust_engine.client_unavailable", reason=str(exc))
            return None

    async def analyze_security_posture(
        self,
        session: AsyncSession | None = None,
    ) -> SecurityEarlyWarning:
        """Analyze security posture using Rust real-time data + DB-persisted anomalies.

        Flow:
            1. Fetch Rust engine data (collectors, predictions, recent_anomalies)
            2. Get Time Context for contextual severity scoring
            3a. If Rust available → process recent_anomalies via ForensicEngine (fresh signals)
            3b. If session → merge DB-persisted anomalies (from RabbitMQ consumer)
            3c. If Rust unavailable → DB-only fallback for continuity

        This dual-path ensures real-time Rust signals AND persisted consumer events
        are both reflected in the security posture.
        """
        # 1. Fetch Rust engine data (connects all sensor layers)
        rust_data = await self._fetch_rust_data()

        # 2. Get Time Context (academic calendar awareness for contextual severity)
        time_context = None
        if session:
            try:
                time_engine = TimeEngine(session)
                time_context = await time_engine.get_context()
            except Exception as e:
                logger.warning("anomaly.time_context_failed", error=str(e))

        anomalies: list[AnomalyEvent] = []

        if rust_data:
            # 3a. Process Rust's recent_anomalies via ForensicEngine (primary signal)
            rust_anomalies = await self._analyze_real_data(
                rust_data,
                time_context,
                session,
            )
            anomalies.extend(rust_anomalies)

            # 3b. Merge DB-persisted anomalies (written by RabbitMQ consumer)
            if session:
                db_anomalies = await self._fetch_db_anomalies(session)
                known_ids = {a.id for a in anomalies}
                for db_a in db_anomalies:
                    if db_a.id not in known_ids:
                        anomalies.append(db_a)
                        known_ids.add(db_a.id)

            data_source = "hybrid_rust_forensic" if rust_anomalies else "db_fallback"
        # 3c. Rust unavailable — DB-only continuity
        elif session:
            anomalies = await self._fetch_db_anomalies(session)
            data_source = "db_only"
        else:
            logger.error(
                "anomaly.unavailable",
                msg="Rust Engine unreachable and no DB session. Cannot perform detection.",
            )
            data_source = "unavailable"

        # Calculate risk score based on anomalies
        risk_score = self._calculate_risk_score(anomalies)

        logger.info(
            "Security posture analyzed",
            source=data_source,
            anomaly_count=len(anomalies),
            risk_score=risk_score,
        )

        return SecurityEarlyWarning(
            anomalies=anomalies,
            risk_score=risk_score,
            active_threats=len([a for a in anomalies if a.action_required]),
        )

    async def _fetch_db_anomalies(
        self,
        session: AsyncSession,
        hours: int = 24,
    ) -> list[AnomalyEvent]:
        """Fetch persisted anomalies from DB (written by RabbitMQ consumer) and convert to schema."""
        try:
            from sqlmodel import select

            from app.domains.ai.models.ai_core_models import (
                AnomalyEvent as AnomalyEventDB,
            )

            cutoff = datetime.now(UTC) - timedelta(hours=hours)
            query = (
                select(AnomalyEventDB)
                .where(AnomalyEventDB.timestamp >= cutoff)
                .order_by(AnomalyEventDB.timestamp.desc())
                .limit(50)
            )
            result = await session.execute(query)
            events = result.scalars().all()
            return [self._db_to_schema(e) for e in events]
        except Exception as e:
            logger.exception("anomaly.db_fetch_failed", error=str(e))
            return []

    def _db_to_schema(self, db_event: Any) -> AnomalyEvent:
        """Convert DB AnomalyEvent model to schema AnomalyEvent for API responses."""
        return AnomalyEvent(
            id=str(db_event.id),
            timestamp=db_event.timestamp,
            type=db_event.type,
            severity=db_event.severity,
            description=db_event.description,
            affected_entity=db_event.affected_entity,
            confidence_score=db_event.confidence_score,
            # action_required: computed from severity + resolution state
            action_required=(
                db_event.severity in [AnomalySeverity.CRITICAL, AnomalySeverity.HIGH]
                and not db_event.is_resolved
            ),
            narrative_report=db_event.narrative_report,
        )

    async def _analyze_real_data(
        self,
        rust_data: dict,
        time_context: Any,
        session: AsyncSession | None = None,
    ) -> list[AnomalyEvent]:
        """Analyze real data from Rust engine for anomalies.

        READ-ONLY path: this method builds ``AnomalyEvent`` *schema* objects
        (``app.domains.ai.schemas``) for live security-posture display only.
        It does NOT create or persist any ``AnomalyEvent`` ORM/DB rows.

        AnomalyEvent DB rows are written exclusively by ``anomaly_consumer.py``
        (the RabbitMQ push path), which is the single authoritative writer
        (Req 11.1).  The DB read path (``_fetch_db_anomalies``) is unchanged
        (Req 11.4).

        The ``session`` parameter is retained here solely for
        ``notification_service.create_notification()`` — a legitimate write for
        user alerts that is unrelated to AnomalyEvent persistence.
        """
        anomalies: list[AnomalyEvent] = []
        collectors = rust_data.get("collectors") or {}
        predictions = rust_data.get("predictions") or {}
        cache = rust_data.get("cache") or {}
        recent_anomalies = rust_data.get("recent_anomalies") or {}
        recent_anomalies_data = recent_anomalies.get("anomalies") or []

        # 1. Process Anomalies detected by Rust Engine (The "Senses")
        for ra in recent_anomalies_data:
            # Map Rust AnomalyType to Python logic
            severity_map = {
                1: AnomalySeverity.LOW,
                2: AnomalySeverity.LOW,
                3: AnomalySeverity.MEDIUM,
                4: AnomalySeverity.HIGH,
                5: AnomalySeverity.CRITICAL,
            }
            mapped_severity = severity_map.get(
                ra.get("severity", 3),
                AnomalySeverity.MEDIUM,
            )

            # Map Types
            a_type = ra.get("anomaly_type")
            if a_type == "ScanPattern":
                event_type = "port_scan"
                desc = f"[RUST] {ra.get('description')}"
                req_action = True
            elif a_type == "RateBurstAnomaly":
                event_type = "traffic_spike"
                desc = f"[RUST] {ra.get('description')}"
                req_action = False
            elif a_type == "SeasonalAnomaly":
                event_type = "behavioral_anomaly"
                desc = f"[RUST] {ra.get('description')}"
                req_action = False
            else:
                event_type = "network_anomaly"
                desc = f"[RUST] {ra.get('description')}"
                req_action = False

            # Create ForensicContext for enterprise forensic engine
            # [ARCHITECTURAL_NOTE] Data Flow: Rust (Signal) -> ForensicEngine (Context) -> Report
            forensic_ctx = ForensicContext(
                username="Network-System",
                user_role="System",
                device_name="Rust-Engine-Sensor",
                device_mac="00:00:00:00:00:00",
                ip_address=ra.get("src_ip", "unknown"),
                location_building="Core Network",
                location_ap="Switch-Distribution",
                anomaly_type=self._map_to_anomaly_type(a_type),
                activity_count=1,
                data_volume_mb=float(ra.get("bytes", 0)) / 1_000_000,
                timestamp=datetime.now(UTC),
                duration_seconds=60,
                baseline_avg=10.0,
                deviation_percent=100.0,
                # Time context fields (flattened from TimeContext)
                is_night_shift=time_context.is_night_shift if time_context else False,
                is_holiday=(
                    time_context.day_type == "Holiday" if time_context else False
                ),
                is_exam_period=(
                    time_context.day_type == "Exam Day" if time_context else False
                ),
                day_type=time_context.day_type if time_context else "Normal",
                # Enterprise integration fields
                radius_session_id=None,
                zabbix_trigger_id=ra.get("event_id"),
            )

            # Generate structured report with explainable severity
            structured_report = self.forensic_engine.analyze(forensic_ctx)

            # Extract severity with trace for audit
            severity_result = structured_report.severity
            narrative = structured_report.narrative

            # Map to AnomalySeverity enum
            if severity_result.level == SeverityLevel.CRITICAL:
                mapped_severity = AnomalySeverity.CRITICAL
            elif severity_result.level == SeverityLevel.HIGH:
                mapped_severity = AnomalySeverity.HIGH
            elif severity_result.level == SeverityLevel.MEDIUM:
                mapped_severity = AnomalySeverity.MEDIUM
            else:
                mapped_severity = AnomalySeverity.LOW

            # Log severity decision trace for audit
            logger.info(
                "anomaly.severity.calculated",
                anomaly_type=event_type,
                severity=severity_result.level.value,
                score=severity_result.score,
                confidence=severity_result.confidence,
                factors=[f.name for f in severity_result.factors],
            )

            # [NOTIFICATION] Persist Critical/High Alerts
            # Closing the loop: AI Signal -> User Alert
            if session and mapped_severity in [
                AnomalySeverity.CRITICAL,
                AnomalySeverity.HIGH,
            ]:
                await notification_service.create_notification(
                    session=session,
                    title=f"[{mapped_severity.upper()}] {event_type.replace('_', ' ').title()}",
                    message=narrative[:250] + "...",  # Truncate for toast/notif preview
                    type=(
                        NotificationType.ALERT
                        if mapped_severity == AnomalySeverity.CRITICAL
                        else NotificationType.WARNING
                    ),
                    link="/dashboard/security",  # Deep link to security dashboard
                )

            anomalies.append(
                AnomalyEvent(
                    id=structured_report.incident_id,
                    timestamp=datetime.now(UTC),
                    type=event_type,
                    severity=mapped_severity,
                    description=desc,
                    affected_entity=ra.get("src_ip", "unknown"),
                    confidence_score=severity_result.confidence,
                    action_required=req_action,
                    narrative_report=narrative,
                ),
            )

        # Check for traffic anomalies based on packet counts
        total_packets = (
            collectors.get("netflow", {}).get("packets_received", 0)
            + collectors.get("sflow", {}).get("packets_received", 0)
            + collectors.get("ipfix", {}).get("packets_received", 0)
        )

        # Anomaly: Very high packet rate (simulating detection)
        if total_packets > 100000:
            anomalies.append(
                AnomalyEvent(
                    id=str(uuid.uuid4()),
                    timestamp=datetime.now(UTC),
                    type="traffic_spike",
                    severity=AnomalySeverity.MEDIUM,
                    description=f"High traffic volume detected: {total_packets:,} flows ingested",
                    affected_entity="Network Core",
                    confidence_score=0.85,
                    action_required=False,
                ),
            )

        # Check cache hit ratio for performance issues
        if cache:
            hits = cache.get("mac_cache", {}).get("hits", 0)
            misses = cache.get("mac_cache", {}).get("misses", 0)
            if misses > 0 and hits / (hits + misses) < 0.5:
                anomalies.append(
                    AnomalyEvent(
                        id=str(uuid.uuid4()),
                        timestamp=datetime.now(UTC),
                        type="performance_issue",
                        severity=AnomalySeverity.LOW,
                        description=f"Low cache hit rate: {hits / (hits + misses) * 100:.1f}%",
                        affected_entity="Cache Layer",
                        confidence_score=0.75,
                        action_required=False,
                    ),
                )

        # Check predictions for capacity issues
        if predictions and predictions.get("predictions"):
            pred_list = predictions["predictions"]
            # Check if any prediction exceeds threshold
            high_predictions = [
                p for p in pred_list if p.get("predicted_flows", 0) > 50000
            ]
            if len(high_predictions) > 3:
                anomalies.append(
                    AnomalyEvent(
                        id=str(uuid.uuid4()),
                        timestamp=datetime.now(UTC),
                        type="capacity_warning",
                        severity=AnomalySeverity.MEDIUM,
                        description="Predicted high traffic in upcoming hours",
                        affected_entity="Network Capacity",
                        confidence_score=0.70,
                        action_required=False,
                    ),
                )

        return anomalies

    # [REMOVED] _generate_demo_anomalies
    # Strict "No Mock Data" Policy enforced.

    def _calculate_risk_score(self, anomalies: list[AnomalyEvent]) -> int:
        """Calculate overall risk score based on anomalies."""
        base_score = 10  # Minimum baseline

        for anomaly in anomalies:
            if anomaly.severity == AnomalySeverity.CRITICAL:
                base_score += 30
            elif anomaly.severity == AnomalySeverity.HIGH:
                base_score += 20
            elif anomaly.severity == AnomalySeverity.MEDIUM:
                base_score += 10
            else:
                base_score += 5

        return min(100, base_score)

    async def detect_traffic_anomalies(
        self,
        session: AsyncSession,
        *,
        analysis_window_days: int = 7,
    ) -> list[dict]:
        """Fetch historical anomalies from database."""
        try:
            from sqlmodel import select

            from app.domains.ai.models.ai_core_models import (
                AnomalyEvent as AnomalyEventDB,
            )

            cutoff = datetime.now(UTC) - timedelta(days=analysis_window_days)
            query = (
                select(AnomalyEventDB)
                .where(AnomalyEventDB.timestamp >= cutoff)
                .order_by(AnomalyEventDB.timestamp.desc())
            )
            result = await session.execute(query)
            events = result.scalars().all()

            return [event.model_dump() for event in events]
        except Exception as e:
            logger.exception("anomaly.history_fetch_failed", error=str(e))
            return []

    async def detect_device_anomalies(
        self,
        session: AsyncSession,
        *,
        analysis_window_hours: int = 24,
    ) -> list[dict]:
        """[COMPATIBILITY] Detect device anomalies."""
        return []

    async def get_anomaly_summary(self, session: AsyncSession) -> dict[str, Any]:
        """[COMPATIBILITY] Get anomaly summary."""
        # Use existing analyze_security_posture logic
        report = await self.analyze_security_posture()

        # Transform SecurityEarlyWarning to legacy dict format
        return {
            "traffic_anomalies": len(report.anomalies),
            "device_anomalies": 0,
            "total": len(report.anomalies),
            "traffic": [a.model_dump() for a in report.anomalies[:10]],
            "devices": [],
        }

    def detect_anomalies(
        self,
        usage_data: list[dict[str, Any]],
        features: list[str] | None = None,
    ) -> list[Any]:
        """[UPGRADED] Anomaly detection using persistent ML models.

        Priority:
            1. Persistent IsolationForest+LOF from MLInferenceService (Tier 2)
            2. Fallback: stateless IsolationForest (legacy behavior)

        :param usage_data: List of dicts with metrics.
        :param features: List of feature names to use.
        """
        if not usage_data:
            return []

        if features is None:
            features = ["bytes_total", "duration_seconds", "packets_total"]

        import polars as pl

        # Convert to Polars DataFrame (migrated from pandas)
        df = pl.DataFrame(usage_data)

        # Handle missing columns
        for f in features:
            if f not in df.columns:
                df = df.with_columns(pl.lit(0.0).alias(f))

        X = df.select(features).to_numpy()

        # [TIER 2] Try persistent ensemble models first
        try:
            from app.domains.ai.ml.inference_service import ml_inference_service

            if ml_inference_service.has_persistent_models:
                ensemble_results = ml_inference_service.detect_anomalies_persistent(X)

                results = []
                for i, er in enumerate(ensemble_results):
                    results.append(
                        AnomalyResult(
                            data=usage_data[i],
                            is_anomaly=er["is_anomaly"],
                            score=er["ensemble_score"],
                        ),
                    )

                logger.info(
                    "anomaly.detect.persistent_models",
                    samples=len(results),
                    anomalies=sum(1 for r in results if r.is_anomaly),
                    model_version=ensemble_results[0].get("model_version")
                    if ensemble_results
                    else None,
                )
                return results
        except Exception as e:
            logger.warning("anomaly.detect.persistent_fallback", error=str(e))

        # [FALLBACK] Stateless IsolationForest (legacy)
        from sklearn.ensemble import IsolationForest

        model = IsolationForest(
            n_estimators=100,
            contamination=0.05,
            random_state=42,
        )
        preds = model.fit_predict(X)
        scores = model.decision_function(X)

        results = []
        for i, (pred, score) in enumerate(zip(preds, scores, strict=False)):
            results.append(
                AnomalyResult(
                    data=usage_data[i],
                    is_anomaly=bool(pred == -1),
                    score=float(score),
                ),
            )

        return results


class AnomalyResult:
    """Result of anomaly detection on a single data point.

    Supports two construction patterns:
        1. From dict (internal detect_anomalies): AnomalyResult(data={...}, is_anomaly=True, score=-0.5)
        2. From kwargs (direct/test):             AnomalyResult(entity_id="x", is_anomaly=True, score=-0.5)
    """

    def __init__(
        self,
        data: dict | None = None,
        *,
        is_anomaly: bool = False,
        score: float = 0.0,
        **kwargs: Any,
    ) -> None:
        if data is not None:
            self.__dict__.update(data)
        if kwargs:
            self.__dict__.update(kwargs)
        self.is_anomaly = is_anomaly
        self.score = score
        # Ensure entity_id exists (fallback to username or ip)
        if not getattr(self, "entity_id", None):
            self.entity_id = (
                (data or {}).get("entity_id")
                or (data or {}).get("username")
                or (data or {}).get("ip_address", "unknown")
            )


ai_anomaly_service = AnomalyDetectionService()
