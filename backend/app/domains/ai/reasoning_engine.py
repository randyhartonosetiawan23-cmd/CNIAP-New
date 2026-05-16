"""AI Reasoning Engine (Operational Intelligence Layer)
Purpose: Correlate disparate signals (Zabbix, Radius, Logs) to form actionable hypotheses.
"""

import asyncio
from datetime import datetime
from typing import TYPE_CHECKING, Any

from pydantic import BaseModel

from app.domains.ai.services.anomaly_service import (
    ai_anomaly_service as anomaly_service,
)

if TYPE_CHECKING:
    pass

# Risk Thresholds
HIGH_RISK_THRESHOLD = 0.7
MEDIUM_RISK_THRESHOLD = 0.5
CRITICAL_RISK_THRESHOLD = 0.9
CRITICAL_CONFIDENCE_THRESHOLD = 0.85


class Signal(BaseModel):
    source: str  # "zabbix", "radius", "syslog"
    severity: str  # "info", "warning", "critical"
    entity_id: str
    message: str
    timestamp: datetime
    metadata: dict[str, Any] = {}  # Added for ML context


class Hypothesis(BaseModel):
    confidence_score: float  # 0.0 to 1.0
    summary: str
    root_cause_candidate: str
    recommended_action: str
    contributing_signals: list[Signal]
    risk_level: str = "medium"  # low, medium, high, critical


class ReasoningEngine:
    """Hybrid Reasoning Engine (Phase 2 AI).
    Combines Heuristics (Rule-based) with ML Anomaly Detection (IsolationForest).
    """
    def __init__(self) -> None:
        self._background_tasks: set[asyncio.Task] = set()

    def is_active(self) -> bool:
        """Check if reasoning engine is active."""
        return True

    def analyze(self, signals: list[Signal]) -> list[Hypothesis]:
        """Legacy Heuristic Analysis (Phase 1)."""
        hypotheses = []

        # 1. Access Point Flapping Correlation
        radius_fails = [
            s
            for s in signals
            if s.source == "radius" and "failure" in s.message.lower()
        ]
        ap_issues = [
            s
            for s in signals
            if s.source == "zabbix" and "latency" in s.message.lower()
        ]

        if radius_fails and ap_issues:
            for ap in ap_issues:
                matches = [r for r in radius_fails if ap.entity_id in r.message]
                if matches:
                    hypotheses.append(
                        Hypothesis(
                            confidence_score=0.85,
                            summary=f"Auth failures likely caused by AP latency on {ap.entity_id}",
                            root_cause_candidate=ap.entity_id,
                            recommended_action="Check AP uplink and RF interference.",
                            contributing_signals=[ap, *matches],
                            risk_level="medium",
                        ),
                    )

        # 2. Switch Down Root Cause
        down_signals = [s for s in signals if "down" in s.message.lower()]
        if len(down_signals) > 3:
            hypotheses.append(
                Hypothesis(
                    confidence_score=0.75,
                    summary="Multiple devices down implies upstream switch execution failure.",
                    root_cause_candidate="Upstream Aggregation Switch",
                    recommended_action="Verify upstream switch status via Console.",
                    contributing_signals=down_signals,
                    risk_level="high",
                ),
            )

        return hypotheses

    async def analyze_with_ml(
        self,
        signals: list[Signal],
        usage_data: list[dict[str, Any]] | None = None,
    ) -> list[Hypothesis]:
        """Phase 2: Hybrid Analysis.
        Combines deterministic signals with probabilistic ML anomalies.
        """
        # 1. Run Heuristics first
        hypotheses = self.analyze(signals)

        # 2. Process AI signals from Orchestrator (if any)
        ai_signals = [s for s in signals if s.source == "ai_ml"]
        for sig in ai_signals:
            confidence = 0.7
            if sig.severity == "critical":
                confidence = 0.95
            elif sig.severity == "high":
                confidence = 0.85

            hyp = Hypothesis(
                confidence_score=confidence,
                summary=f"AI Alert: {sig.message}",
                root_cause_candidate=sig.entity_id,
                recommended_action="Remediate & Investigate",
                contributing_signals=[sig],
                risk_level=sig.severity,
            )
            hypotheses.append(hyp)

            # Trigger active defense for critical AI alerts
            if sig.severity == "critical" and confidence > CRITICAL_CONFIDENCE_THRESHOLD:
                task = asyncio.create_task(self.trigger_remediation(hyp))
                self._background_tasks.add(task)
                task.add_done_callback(self._background_tasks.discard)

        # 3. Run ML Anomaly Detection on raw usage data (if provided)
        if not usage_data:
            return hypotheses

        anomalies = anomaly_service.detect_anomalies(
            usage_data,
            features=["bytes_total", "duration_seconds", "packets_total"],
        )

        for anomaly in anomalies:
            if not anomaly.is_anomaly:
                continue

            # Correlate: Is this anomalous user also failing auth?
            # Check Radius signals for this entity_id
            user_signals = [
                s
                for s in signals
                if s.entity_id == anomaly.entity_id and s.source == "radius"
            ]

            # Base confidence from ML score (range roughly -0.5 to -0.01 for anomalies)
            # Normalize score: lower score = higher confidence of anomaly
            # Typical IF score: -0.2 is very anomalous, -0.01 is borderline.
            # We map -0.2 -> 0.9 confidence, -0.01 -> 0.6 confidence.
            raw_score = anomaly.score
            ml_confidence = 0.6
            if raw_score < -0.1:
                ml_confidence = 0.8
            if raw_score < -0.2:
                ml_confidence = 0.95

            # Boost confidence if we have corroborating signals
            if user_signals:
                ml_confidence = min(0.99, ml_confidence + 0.1)
                summary = f"Security Alert: Anomaly with Auth Failures for {anomaly.entity_id}"
                action = "Immediate Account Lockout & Investigation"
                risk = "critical"
            else:
                summary = f"Behavioral Anomaly Detected for {anomaly.entity_id}"
                action = "Review Usage Logs"
                risk = "medium" if ml_confidence < HIGH_RISK_THRESHOLD else "high"

            hyp = Hypothesis(
                confidence_score=ml_confidence,
                summary=summary + f" (Score: {raw_score:.3f})",
                root_cause_candidate=anomaly.entity_id,
                recommended_action=action,
                contributing_signals=user_signals,
                risk_level=risk,
            )
            hypotheses.append(hyp)

            # [PHASE 5] AUTOMATED REMEDIATION
            # If critical risk and high confidence, trigger Active Defense.
            if risk == "critical" and ml_confidence > CRITICAL_CONFIDENCE_THRESHOLD:
                # Store task reference to avoid GC issues (RUF006)
                # Task is intentionally fire-and-forget but needs reference
                task = asyncio.create_task(self.trigger_remediation(hyp))
                self._background_tasks.add(task)
                task.add_done_callback(self._background_tasks.discard)

        return hypotheses

    async def trigger_remediation(self, hypothesis: Hypothesis) -> None:
        """Execute automated remediation based on reasoning.
        """
        if not hypothesis.confidence_score > CRITICAL_CONFIDENCE_THRESHOLD:
            return

        from structlog import get_logger

        from app.core.db import get_async_session
        from app.domains.radius.services.radius_coa_service import radius_coa_service

        log = get_logger("ai.remediation")
        username = hypothesis.root_cause_candidate

        log.warning(
            "remediation.triggered",
            target=username,
            reason=hypothesis.summary,
            confidence=hypothesis.confidence_score,
        )

        try:
            async with get_async_session() as session:
                # 1. Disconnect User (PoD)
                count = await radius_coa_service.disconnect_user(session, username)

                log.info(
                    "remediation.executed",
                    target=username,
                    action="disconnect_user",
                    sessions_terminated=count,
                )

                # 2. (Future) Lock Account via radius_service.update_user(suspended=True)

        except Exception:
            log.exception("remediation.failed", target=username)


reasoning_engine = ReasoningEngine()
