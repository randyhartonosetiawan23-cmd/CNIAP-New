"""NATS Telemetry Consumer - CNIAP Enterprise v1.0
Purpose: High-performance telemetry ingestion from NATS Jetstream for backend processing and WebSocket broadcasting.
"""

from __future__ import annotations

import asyncio
import contextlib
from datetime import UTC, datetime
import json
from typing import Any

from structlog import get_logger

from app.core.nats import nats_manager
from app.core.websocket import broadcast_event
from app.domains.radius.schemas.nas import NasRealtimeTelemetryEvent

logger = get_logger("observability.nats_telemetry_consumer")

# [2026-05-31] Codex
# CHANGE  : Normalize websocket telemetry payloads with additive contract metadata.
# REASON  : Realtime producers currently send partial payloads from multiple services, so backend fan-out needs a stable minimum shape without breaking legacy consumers.
# IMPACT  : WebSocket metric.update events gain explicit source/channel/timestamp metadata while preserving existing telemetry fields.
# REF     : docs/architecture/inter_service_contracts.md
def _normalize_metric_payload(payload: dict[str, Any], *, source: str, channel: str, subject: str | None = None) -> dict[str, Any]:
    normalized = dict(payload)
    normalized.setdefault("source", source)
    normalized.setdefault("channel", channel)
    normalized.setdefault("contract_version", "nas.telemetry.v1")
    normalized.setdefault("timestamp", datetime.now(UTC).isoformat())
    if subject:
        normalized.setdefault("subject", subject)
    event = NasRealtimeTelemetryEvent.model_validate(normalized)
    return event.model_dump(mode="json", exclude_none=True)



class NatsTelemetryConsumer:
    """Consumes NAS telemetry updates from NATS Jetstream
    and broadcasts them via WebSocket for real-time dashboard updates.
    """

    def __init__(self) -> None:
        self._is_running = False
        self._consume_task: asyncio.Task | None = None
        self.subject = "telemetry.>"

    async def start(self) -> None:
        """Start the NATS telemetry consumer."""
        if self._is_running:
            return
        self._is_running = True
        self._consume_task = asyncio.create_task(self._run())
        logger.info("nats_telemetry_consumer.started", subject=self.subject)

    async def stop(self) -> None:
        """Stop the NATS telemetry consumer."""
        self._is_running = False
        if self._consume_task:
            self._consume_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._consume_task
        logger.info("nats_telemetry_consumer.stopped")

    async def _run(self) -> None:
        """Main consumption loop."""
        while self._is_running:
            try:
                await nats_manager.connect()

                # Subscribe to all telemetry updates. Core NATS is sufficient here because
                # the payload is ephemeral and the WebSocket fan-out happens in-process.
                sub = await nats_manager.subscribe(self.subject, cb=self._handle_msg)

                while self._is_running:
                    await asyncio.sleep(1)

                if sub is not None:
                    await sub.unsubscribe()

            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.exception("nats_telemetry_consumer.error", error=str(e))
                await asyncio.sleep(5)  # Reconnect backoff

    async def _handle_msg(self, msg: Any) -> None:
        """Callback for incoming NATS messages."""
        try:
            subject = msg.subject
            data = json.loads(msg.data.decode())

            # 1. AI anomaly events (data plane)
            if subject.startswith("telemetry.anomaly.detected."):
                from app.domains.ai.services.anomaly_consumer import anomaly_consumer

                await anomaly_consumer._process_message(msg.data)

            # 2. Flow statistics (data plane)
            elif subject == "telemetry.flow.stats":
                from app.domains.analytics.services.flow_stats_consumer import flow_stats_consumer

                await flow_stats_consumer._process_message(msg.data)

            # 3. NAS telemetry updates
            elif ".update" in subject or ".trap" in subject:
                channel = "trap" if ".trap" in subject else "snmp"
                normalized_payload = _normalize_metric_payload(
                    data,
                    source="rust_engine",
                    channel=channel,
                    subject=subject,
                )
                await broadcast_event(
                    "metric.update",
                    normalized_payload,
                    room="monitoring",
                )
                await broadcast_event(
                    "metric.update",
                    normalized_payload,
                    room="dashboard",
                )

            # 4. Security Threats (from Sentinel)
            elif ".threat" in subject:
                logger.warning("sentinel.threat_detected", data=data)
                await broadcast_event(
                    "security.threat",
                    data,
                    room="monitoring",
                )
                await broadcast_event(
                    "security.threat",
                    data,
                    room="admin",
                )

            # 5. Topology Updates (from LLDP Crawler)
            elif ".topology" in subject:
                await broadcast_event(
                    "topology.update",
                    data,
                    room="monitoring",
                )

            # 6. eBPF Metrics (from XDP)
            elif "go.xdp.metrics" in subject:
                await broadcast_event(
                    "xdp.metrics",
                    data,
                    room="monitoring",
                )

        except Exception as e:
            logger.warning("nats_telemetry_consumer.process_failed", error=str(e))


# Module-level singleton
nats_telemetry_consumer = NatsTelemetryConsumer()
