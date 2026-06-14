"""Anomaly Processor.

Processes anomaly events from NATS (forwarded by Rust Engine via JetStream)
and persists/deduplicates via Forensic Engine.
"""

import json
from datetime import UTC, datetime, timedelta

from sqlalchemy.exc import IntegrityError
from sqlmodel import select
from structlog import get_logger

from app.core.db import get_async_session
from app.core.websocket import notify_alert
from app.domains.ai.models.ai_core_models import AnomalyEvent
from app.domains.ai.schemas import AnomalySeverity
from app.domains.analytics.services.forensic_engine import (
    AnomalyType,
    ForensicContext,
    ForensicIntelligenceEngine,
)

logger = get_logger("ai.consumer")

# Deduplication window in seconds — matches the Rust engine's default dedup_window (Req 10.4)
DEDUP_WINDOW = 300

forensic_engine = ForensicIntelligenceEngine()


def _map_severity(level: str) -> AnomalySeverity:
    try:
        return AnomalySeverity(level)
    except Exception:
        return AnomalySeverity.MEDIUM


async def process_anomaly_message(body: bytes) -> None:
    """Process a single anomaly message."""
    try:
        raw_payload = json.loads(body)
        payload = raw_payload.get("payload", raw_payload) if isinstance(raw_payload, dict) else {}
        logger.info("anomaly_consumer.received", payload=payload)

        # 1. Map to ForensicContext
        anomaly_type_str = payload.get("anomaly_type", "Unknown")
        if "Volume" in anomaly_type_str:
            atype = AnomalyType.DATA_EXFILTRATION
        elif "Port" in anomaly_type_str:
            atype = AnomalyType.PORT_SCAN
        elif "Protocol" in anomaly_type_str:
            atype = AnomalyType.GENERIC
        elif "Burst" in anomaly_type_str or "Seasonal" in anomaly_type_str:
            atype = AnomalyType.TRAFFIC_SPIKE
        elif "Scan" in anomaly_type_str:
            atype = AnomalyType.PORT_SCAN
        elif "Brute" in anomaly_type_str:
            atype = AnomalyType.BRUTE_FORCE
        else:
            atype = AnomalyType.GENERIC

        ctx = ForensicContext(
            incident_id=payload.get("event_id"),
            username="System",
            ip_address=payload.get("src_ip", "unknown"),
            anomaly_type=atype,
            activity_count=1,
            data_volume_mb=float(payload.get("bytes", 0)) / 1_000_000,
            timestamp=datetime.now(UTC),
        )

        report = forensic_engine.analyze(ctx)

        async with get_async_session() as session:
            event = AnomalyEvent(
                id=report.incident_id,
                timestamp=report.timestamp,
                type=anomaly_type_str,
                severity=_map_severity(report.severity.level.value),
                description=payload.get("description", report.summary),
                affected_entity=payload.get("src_ip", "unknown"),
                confidence_score=report.severity.confidence,
                narrative_report=report.narrative,
                source="rust_engine",
                raw_event_id=payload.get("event_id"),
            )
            fp = payload.get("fingerprint")
            if fp:
                existing = await session.execute(
                    select(AnomalyEvent).where(
                        AnomalyEvent.fingerprint == fp,
                        AnomalyEvent.is_resolved.is_(False),
                        AnomalyEvent.timestamp >= datetime.now(UTC) - timedelta(seconds=DEDUP_WINDOW),
                    ),
                )
                if existing.scalar_one_or_none():
                    logger.debug("anomaly_consumer.fingerprint_dedup", fingerprint=fp)
                    return
            event.fingerprint = fp

            try:
                session.add(event)
                await session.commit()
            except IntegrityError:
                logger.debug("anomaly_consumer.already_persisted", id=str(event.id))
                await session.rollback()
                return

            logger.info("anomaly_consumer.persisted", id=str(event.id))

            await notify_alert(
                alert_id=str(event.id),
                severity=event.severity.value if event.severity else "medium",
                title=f"Anomaly: {anomaly_type_str}",
                message=payload.get("description", report.summary)[:300],
            )

            from app.domains.ai.services.action_executor import action_executor

            executed_count = await action_executor.execute_actions(
                report.actions,
                session,
            )
            logger.info("anomaly_consumer.actions_executed", count=executed_count)

    except Exception as e:
        logger.exception("anomaly_consumer.process_failed", error=str(e))
