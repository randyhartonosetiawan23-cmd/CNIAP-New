# [2026-05-16] engineer@sistem.id
# CHANGE  : Created TelemetryConsumer — RabbitMQ consumer for real-time NAS metrics
# REASON  : Eliminate dashboard staleness by broadcasting Go Engine telemetry to WebSocket
# IMPACT  : observability, websocket, frontend real-time updates
# REF     : NAS-STABILIZATION-2026
"""NAS Telemetry Event Consumer.

Consumes telemetry updates from RabbitMQ (published by Go Engine) and broadcasts
them to WebSocket clients in the 'monitoring' and 'dashboard' rooms.

Exchange: cniap.direct
Routing Key: go.telemetry.nas.update
"""

from __future__ import annotations

import asyncio
import contextlib
from datetime import UTC, datetime
import json
from typing import Any

import aio_pika
from structlog import get_logger

from app.core.config import settings
from app.core.rabbitmq import get_rabbitmq_ssl_context
from app.core.websocket import broadcast_event
from app.domains.radius.schemas.nas import NasRealtimeTelemetryEvent

logger = get_logger("observability.telemetry_consumer")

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



class TelemetryConsumer:
    """Consumes NAS telemetry updates from Go Engine RabbitMQ exchange
    and broadcasts them via WebSocket for real-time dashboard updates.
    """

    def __init__(self) -> None:
        self.url = settings.rabbitmq_url
        self._connection: aio_pika.RobustConnection | None = None
        self._is_running = False
        self._consume_task: asyncio.Task | None = None
        self.queue_name = "py.observability.telemetry.ws"
        self.exchange_name = "cniap.direct"
        self.routing_key = "go.telemetry.nas.update"

    async def start(self) -> None:
        """Start the background consumer."""
        if self._is_running:
            return
        self._is_running = True
        self._consume_task = asyncio.create_task(self._consume_loop())
        logger.info("telemetry_consumer.started")

    async def stop(self) -> None:
        """Stop the background consumer."""
        self._is_running = False
        if self._connection:
            with contextlib.suppress(Exception):
                await self._connection.close()
        if self._consume_task:
            self._consume_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._consume_task
        logger.info("telemetry_consumer.stopped")

    async def _consume_loop(self) -> None:
        """Main consumption loop with reconnection backoff."""
        while self._is_running:
            try:
                ssl_context = get_rabbitmq_ssl_context()
                connection = await aio_pika.connect_robust(
                    self.url,
                    ssl_context=ssl_context,
                )
                self._connection = connection

                async with connection:
                    channel = await connection.channel()
                    # High prefetch for telemetry as updates are frequent but lightweight
                    await channel.set_qos(prefetch_count=50)

                    # Declare exchange as DIRECT to match Go Engine's publisher pattern
                    exchange = await channel.declare_exchange(
                        self.exchange_name,
                        type=aio_pika.ExchangeType.DIRECT,
                        durable=True,
                    )

                    # Transient queue for WebSocket broadcasting (auto-delete on disconnect)
                    queue = await channel.declare_queue(
                        self.queue_name,
                        durable=True,
                    )

                    await queue.bind(exchange, routing_key=self.routing_key)

                    logger.info(
                        "telemetry_consumer.listening",
                        queue=self.queue_name,
                        routing_key=self.routing_key,
                    )

                    async with queue.iterator() as queue_iter:
                        async for message in queue_iter:
                            async with message.process():
                                await self._handle_event(message.body)

            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.exception(
                    "telemetry_consumer.connection_error", error=str(e),
                )
                await asyncio.sleep(5)  # Reconnect backoff

    async def _handle_event(self, body: bytes) -> None:
        """Process telemetry event and broadcast to WebSocket."""
        try:
            # Go Engine wraps everything in an envelope
            envelope: dict[str, Any] = json.loads(body)
            payload = envelope.get("payload", {})

            if not payload:
                return

            # [2026-05-16] engineer@sistem.id
            # CHANGE: Standardized telemetry broadcast format for NasDetailModal
            # REASON: Frontend useWebSocket expects 'metric.update' with specific fields
            normalized_payload = _normalize_metric_payload(
                payload,
                source="go_engine",
                channel="snmp",
                subject=self.routing_key,
            )
            await broadcast_event(
                "metric.update",
                normalized_payload,
                room="monitoring",
            )

            # Also broadcast to dashboard room for inventory list updates
            await broadcast_event(
                "metric.update",
                normalized_payload,
                room="dashboard",
            )

        except json.JSONDecodeError as e:
            logger.warning("telemetry_consumer.invalid_json", error=str(e))
        except Exception as e:
            logger.exception("telemetry_consumer.broadcast_failed", error=str(e))


# Module-level singleton
telemetry_consumer = TelemetryConsumer()
