"""NAS Status Change Consumer - CNIAP Enterprise v1.0
Purpose: Consumes nas.status_changed.v1 events from NATS JetStream (Phase 2 push)
and feeds them into the outage detection pipeline.

This replaces the 60s polling cycle for real-time state transition detection.
The consumer writes to the same Redis canonical channels that Phase 1 reads from,
and records NasStatusEvent entries for the outage detection pipeline.
"""

# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Preserve outage-pipeline failures for JetStream retry and commit only after lifecycle processing.
# REASON      : Swallowed failures and an early commit acknowledged incomplete events as successful or duplicate work.
# RISK        : Retry volume may increase while a persistent incident-processing fault remains active.
# MITIGATION  : Existing max-delivery and dead-letter handling bounds retries; revert this source hunk before deployment if required.
# TESTING     : Focused consumer regressions verify propagation and commit ordering.
# APPROVAL    : Pending repository review; no deployment authorized.
# REF         : NAS-OUTAGE-NATS-RETRY-INTEGRITY-2026-09-21
# ============================================================

from __future__ import annotations

import asyncio
import contextlib
import json
from datetime import UTC, datetime
from typing import Any

from structlog import get_logger

from app.core.nats import nats_manager

logger = get_logger("observability.nas_status_consumer")


class NasStatusConsumer:
    """Consumes nas.status_changed.v1 events from NATS JetStream
    and feeds them into the outage detection pipeline.
    """

    SUBJECT = "nas.status_changed.v1"
    DURABLE = "backend_nas_status_processor"
    STREAM = "TELEMETRY"  # Reuse existing TELEMETRY stream

    def __init__(self) -> None:
        self._is_running = False
        self._consume_task: asyncio.Task | None = None

    async def start(self) -> None:
        """Start the NAS status change consumer."""
        if self._is_running:
            return
        self._is_running = True
        self._consume_task = asyncio.create_task(self._run())
        logger.info("nas_status_consumer.started", subject=self.SUBJECT)

    async def stop(self) -> None:
        """Stop the consumer."""
        self._is_running = False
        if self._consume_task:
            self._consume_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._consume_task
        logger.info("nas_status_consumer.stopped")

    async def _run(self) -> None:
        """Main consumption loop with auto-reconnect."""
        while self._is_running:
            try:
                await nats_manager.connect()

                sub = await nats_manager.subscribe_jetstream(
                    self.SUBJECT,
                    cb=self._handle_jetstream_msg,
                    durable=self.DURABLE,
                    stream=self.STREAM,
                    manual_ack=True,
                )

                logger.info(
                    "nas_status_consumer.subscribed",
                    subject=self.SUBJECT,
                    durable=self.DURABLE,
                )

                while self._is_running:
                    await asyncio.sleep(1)

                if sub is not None:
                    await sub.unsubscribe()

            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.exception("nas_status_consumer.error", error=str(e))
                await asyncio.sleep(5)

    async def _handle_jetstream_msg(self, msg: Any) -> None:
        """Callback for durable JetStream messages."""
        try:
            await self._process_event(msg)
            await msg.ack()
        except Exception as e:
            logger.warning(
                "nas_status_consumer.process_failed",
                error=str(e),
                subject=getattr(msg, "subject", None),
                num_delivered=getattr(
                    getattr(msg, "metadata", None),
                    "num_delivered",
                    None,
                ),
            )
            max_deliver = 5
            num_delivered = getattr(getattr(msg, "metadata", None), "num_delivered", 0)
            if num_delivered is not None and num_delivered >= max_deliver:
                dlq_subject = "nas.status_changed.dead_letter"
                with contextlib.suppress(Exception):
                    await msg.term()
                with contextlib.suppress(Exception):
                    await nats_manager.nc.publish(dlq_subject, msg.data)
                logger.exception(
                    "nas_status_consumer.dead_letter",
                    subject=getattr(msg, "subject", None),
                    dlq_subject=dlq_subject,
                )
            else:
                with contextlib.suppress(Exception):
                    await msg.nak()

    async def _process_event(self, msg: Any) -> None:
        """Process a nas.status_changed.v1 event."""
        data = json.loads(msg.data.decode())

        # Unwrap envelope
        payload = data.get("payload", data)
        if not isinstance(payload, dict):
            logger.warning("nas_status_consumer.invalid_payload", data=data)
            return

        nas_id = payload.get("nas_id")
        signal_source = payload.get("signal_source", "icmp")
        previous_state = payload.get("previous_state", "unknown")
        new_state = payload.get("new_state", "unknown")
        reason_code = payload.get("reason_code", "")
        confidence = payload.get("confidence", 0.9)
        observed_at_str = payload.get("observed_at")

        if nas_id is None:
            logger.warning("nas_status_consumer.missing_nas_id", data=payload)
            return

        # Parse observed_at
        if observed_at_str:
            try:
                observed_at = datetime.fromisoformat(
                    observed_at_str.replace("Z", "+00:00"),
                )
            except ValueError, TypeError:
                observed_at = datetime.now(UTC)
        else:
            observed_at = datetime.now(UTC)

        logger.info(
            "nas_status_consumer.received",
            nas_id=nas_id,
            signal=signal_source,
            previous=previous_state,
            new=new_state,
            reason=reason_code,
        )

        # Feed into outage detection pipeline
        await self._feed_outage_pipeline(
            nas_id=nas_id,
            signal_source=signal_source,
            previous_state=previous_state,
            new_state=new_state,
            reason_code=reason_code,
            confidence=confidence,
            observed_at=observed_at,
            evidence=payload.get("evidence"),
        )

    async def _feed_outage_pipeline(
        self,
        nas_id: int,
        signal_source: str,
        previous_state: str,
        new_state: str,
        reason_code: str,
        confidence: float,
        observed_at: datetime,
        evidence: Any,
    ) -> None:
        """Feed a state transition into the outage detection pipeline.

        This does two things:
        1. Records the NasStatusEvent (same as Phase 1 TransitionDetector.record_transitions)
        2. Triggers IncidentManager to open/update/close incidents
        """
        try:
            from sqlalchemy import select

            from app.db.session import AsyncSessionLocal
            from app.domains.observability.models.nas_outage_model import (
                NasStatusEvent,
            )
            from app.domains.observability.services.nas_outage_service import (
                _compute_fingerprint,
                nas_outage_service,
            )

            async with AsyncSessionLocal() as session:
                # 1. Compute fingerprint for dedup
                fingerprint = _compute_fingerprint(
                    nas_id,
                    signal_source,
                    previous_state,
                    new_state,
                    observed_at,
                )

                # Check for duplicate
                existing = await session.execute(
                    select(NasStatusEvent).where(
                        NasStatusEvent.event_fingerprint == fingerprint,
                    ),
                )
                if existing.scalars().first():
                    logger.debug(
                        "nas_status_consumer.duplicate",
                        fingerprint=fingerprint,
                    )
                    return

                # 2. Record status event
                event = NasStatusEvent(
                    nas_id=nas_id,
                    signal_source=signal_source,
                    previous_state=previous_state,
                    new_state=new_state,
                    observed_at=observed_at,
                    reason_code=reason_code,
                    confidence=confidence,
                    evidence_json=evidence or {},
                    event_fingerprint=fingerprint,
                )
                session.add(event)
                # 3. Process the lifecycle before committing the event. A failure
                # must leave the transition retryable instead of a false duplicate.
                await nas_outage_service.incident_manager.process_transition(
                    nas_id=nas_id,
                    signal_source=signal_source,
                    previous_state=previous_state,
                    new_state=new_state,
                    observed_at=observed_at,
                    reason_code=reason_code,
                    confidence=confidence,
                    evidence=evidence or {},
                    session=session,
                )

                await session.commit()

                logger.info(
                    "nas_status_consumer.event_recorded",
                    nas_id=nas_id,
                    signal=signal_source,
                    fingerprint=fingerprint[:16],
                )

        except Exception as e:
            logger.exception(
                "nas_status_consumer.pipeline_error",
                nas_id=nas_id,
                error=str(e),
            )
            raise


# Module-level singleton
nas_status_consumer = NasStatusConsumer()
