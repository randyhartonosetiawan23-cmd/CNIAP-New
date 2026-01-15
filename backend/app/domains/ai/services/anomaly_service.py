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

import os
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
from sqlmodel.ext.asyncio.session import AsyncSession
from structlog import get_logger

from app.db.session import get_session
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

logger = get_logger("ai.anomaly")

# Rust engine URL (default localhost:8090)
RUST_ENGINE_URL = os.getenv("RUST_ENGINE_URL", "http://localhost:8090")


class AnomalyDetectionService:
    """
    [ENTERPRISE] AI Anomaly Detection Service.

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

    async def _fetch_rust_data(self) -> dict | None:
        """Fetch real-time data from Rust engine."""
        try:
            async with httpx.AsyncClient(timeout=5.0, headers=self.headers) as client:
                # Fetch collector status
                collectors_resp = await client.get(
                    f"{RUST_ENGINE_URL}/api/v1/collectors/status"
                )
                collectors = (
                    collectors_resp.json()
                    if collectors_resp.status_code == 200
                    else None
                )

                # Fetch predictions
                predictions_resp = await client.get(
                    f"{RUST_ENGINE_URL}/api/v1/predictions"
                )
                predictions = (
                    predictions_resp.json()
                    if predictions_resp.status_code == 200
                    else None
                )

                # Fetch cache stats
                cache_resp = await client.get(f"{RUST_ENGINE_URL}/api/v1/cache/stats")
                cache = cache_resp.json() if cache_resp.status_code == 200 else None

                # [NEW] Fetch recent anomalies from Rust (Shared Detector)
                anomalies_resp = await client.get(
                    f"{RUST_ENGINE_URL}/api/v1/anomalies/recent"
                )
                recent_anomalies = (
                    anomalies_resp.json()
                    if anomalies_resp.status_code == 200
                    else {"anomalies": []}
                )

                return {
                    "collectors": collectors,
                    "predictions": predictions,
                    "cache": cache,
                    "recent_anomalies": recent_anomalies,
                    "source": "rust_engine",
                }
        except Exception as e:
            logger.warning("Rust engine unavailable, using demo mode", error=str(e))
            return None

    async def analyze_security_posture(self) -> SecurityEarlyWarning:
        """Analyze security posture using real or mock data."""
        anomalies: list[AnomalyEvent] = []

        # Try to get real data from Rust engine
        rust_data = await self._fetch_rust_data()

        # 1. Get Time Context (The "Clock")
        # Initialize TimeEngine on-the-fly (needs session)
        async for session in get_session():
            time_engine = TimeEngine(session)
            time_engine.get_context()
            break  # Use first session and exit

        if rust_data and rust_data.get("collectors"):
            # Use real data from Rust engine (Metrics + Predictions)
            # Fetch processed anomalies from DB (CQRS Pattern)
            async for session in get_session():
                cutoff = datetime.now(UTC) - timedelta(hours=24)
                from sqlmodel import select

                from app.domains.ai.models.ai_core_models import (
                    AnomalyEvent as AnomalyEventDB,
                )

                query = (
                    select(AnomalyEventDB)
                    .where(AnomalyEventDB.timestamp >= cutoff)
                    .order_by(AnomalyEventDB.timestamp.desc())
                )
                result = await session.execute(query)
                anomalies = list(result.scalars().all())
                break

            data_source = "hybrid_db_rust"
        else:
            # [STRICT] No Mock Data
            logger.error(
                "anomaly.rust.unavailable",
                msg="Rust Engine unreachable. Cannot perform anomaly detection.",
            )
            anomalies = []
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

    async def _analyze_real_data(
        self, rust_data: dict, time_context: Any
    ) -> list[AnomalyEvent]:
        """Analyze real data from Rust engine for anomalies."""
        anomalies: list[AnomalyEvent] = []
        collectors = rust_data.get("collectors", {})
        predictions = rust_data.get("predictions", {})
        cache = rust_data.get("cache", {})
        recent_anomalies_data = rust_data.get("recent_anomalies", {}).get(
            "anomalies", []
        )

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
                ra.get("severity", 3), AnomalySeverity.MEDIUM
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
            if mapped_severity in [AnomalySeverity.CRITICAL, AnomalySeverity.HIGH]:
                async for session in get_session():
                    await notification_service.create_notification(
                        session=session,
                        title=f"[{mapped_severity.upper()}] {event_type.replace('_', ' ').title()}",
                        message=narrative[:250]
                        + "...",  # Truncate for toast/notif preview
                        type=(
                            NotificationType.ALERT
                            if mapped_severity == AnomalySeverity.CRITICAL
                            else NotificationType.WARNING
                        ),
                        link="/dashboard/security",  # Deep link to security dashboard
                    )
                    break  # Single session usage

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
                )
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
                )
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
                    )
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
                    )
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


ai_anomaly_service = AnomalyDetectionService()
