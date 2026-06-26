"""Anomaly Processor.

Processes anomaly events from NATS (forwarded by Rust Engine via JetStream)
and persists/deduplicates via Forensic Engine.
"""

import asyncio
import contextlib
from collections import deque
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

DEDUP_WINDOW = 300
_BATCH_INTERVAL = 2.0
_BATCH_MAX_SIZE = 100

forensic_engine = ForensicIntelligenceEngine()

_anomaly_batch: deque = deque()
_batch_flush_task = None


async def flush_anomaly_batch(max_items: int = _BATCH_MAX_SIZE) -> int:
    """Flush one batch of queued anomaly events.

    Returns number of successfully persisted events.
    """
    if not _anomaly_batch:
        return 0
    batch = []
    while _anomaly_batch and len(batch) < max_items:
        batch.append(_anomaly_batch.popleft())
    if not batch:
        return 0
    try:
        async with get_async_session() as session:
            valid_events = []
            for item in batch:
                fp = item.get("fingerprint")
                if fp:
                    already_in_batch = any(
                        v.get("fingerprint") == fp for v in valid_events
                    )
                    if already_in_batch:
                        continue
                    existing = await session.execute(
                        select(AnomalyEvent).where(
                            AnomalyEvent.fingerprint == fp,
                            AnomalyEvent.is_resolved.is_(False),
                            AnomalyEvent.timestamp >= datetime.now(UTC) - timedelta(seconds=DEDUP_WINDOW),
                        ),
                    )
                    if existing.scalar_one_or_none():
                        continue
                event = item["event"]
                event.fingerprint = fp
                session.add(event)
                valid_events.append(item)
            await session.commit()
            for item in valid_events:
                actions = item.get("action_data")
                if actions:
                    from app.domains.ai.services.action_executor import action_executor
                    await action_executor.execute_actions(actions, session)
                ws = item.get("ws_payload")
                if ws:
                    await notify_alert(**ws)
            if valid_events:
                logger.debug("anomaly_batch.flushed", count=len(valid_events), skipped=len(batch) - len(valid_events))
            return len(valid_events)
    except Exception as e:
        logger.exception("anomaly_batch.flush_failed", error=str(e), batch_size=len(batch))
        for item in batch:
            _anomaly_batch.appendleft(item)
        return 0


async def _flush_anomaly_batch():
    while True:
        await asyncio.sleep(_BATCH_INTERVAL)
        await flush_anomaly_batch()


def _ensure_flush_task():
    global _batch_flush_task
    if _batch_flush_task is None or _batch_flush_task.done():
        _batch_flush_task = asyncio.create_task(_flush_anomaly_batch())


def _map_severity(level: str) -> AnomalySeverity:
    try:
        return AnomalySeverity(level)
    except Exception:
        return AnomalySeverity.MEDIUM


class AnomalyConsumer:
    queue_name = "ai_anomaly_processor"
    exchange_name = "campus.events"

    def __init__(self) -> None:
        self._is_running = False
        self._connection = None
        self._channel = None
        self._consume_task = None
        self.forensic_engine = forensic_engine

    async def start(self) -> None:
        if self._is_running:
            return
        self._is_running = True
        self._consume_task = asyncio.create_task(self._consume_loop())

    async def stop(self) -> None:
        self._is_running = False
        if self._consume_task is not None:
            self._consume_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._consume_task
        if self._connection is not None:
            await self._connection.close()

    async def _consume_loop(self) -> None:
        while self._is_running:
            await asyncio.sleep(1)

    async def _process_message(self, body: bytes) -> None:
        await process_anomaly_message(body, forensic_engine_instance=self.forensic_engine)


async def process_anomaly_message(
    body: bytes,
    forensic_engine_instance = None,
) -> None:
    _ensure_flush_task()
    try:
        raw_payload = json.loads(body)
        payload = raw_payload.get("payload", raw_payload) if isinstance(raw_payload, dict) else {}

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

        engine = forensic_engine_instance or forensic_engine
        report = engine.analyze(ctx)
        if hasattr(report, "__await__"):
            report = await report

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
        ws_payload = {
            "alert_id": str(event.id),
            "severity": event.severity.value if event.severity else "medium",
            "title": f"Anomaly: {anomaly_type_str}",
            "message": payload.get("description", report.summary)[:300],
        } if fp else None

        action_data = report.actions if report.actions else None

        _anomaly_batch.append({
            "event": event,
            "fingerprint": fp,
            "ws_payload": ws_payload,
            "action_data": action_data,
        })

        logger.debug("anomaly_consumer.queued", type=anomaly_type_str, batch_size=len(_anomaly_batch))

    except Exception as e:
        logger.exception("anomaly_consumer.process_failed", error=str(e))