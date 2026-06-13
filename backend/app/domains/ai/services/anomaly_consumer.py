import asyncio
import contextlib
import json
from datetime import UTC, datetime, timedelta

import aio_pika
from sqlalchemy.exc import IntegrityError
from sqlmodel import select
from structlog import get_logger

from app.core.config import settings
from app.core.db import get_async_session
from app.core.rabbitmq import get_rabbitmq_ssl_context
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


class AnomalyConsumer:
    """Consumes anomalies from RabbitMQ (pushed by Rust Engine)
    and processes them via Forensic Engine for persistence/action.
    """

    def __init__(self) -> None:
        self.url = settings.rabbitmq_url
        self._connection: aio_pika.RobustConnection | None = None
        self._channel: aio_pika.RobustChannel | None = None
        self.queue_name = "ai_anomaly_processor"
        self.exchange_name = "campus.events"
        self.routing_key = "rust.anomaly.detected"
        self._is_running = False
        self._consume_task = None
        self.forensic_engine = ForensicIntelligenceEngine()

    async def start(self) -> None:
        """Start the background consumer."""
        if self._is_running:
            return

        self._is_running = True
        self._consume_task = asyncio.create_task(self._consume_loop())
        logger.info("anomaly_consumer.started")

    async def stop(self) -> None:
        """Stop the background consumer."""
        self._is_running = False
        if self._connection:
            await self._connection.close()
        if self._consume_task:
            self._consume_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._consume_task
        logger.info("anomaly_consumer.stopped")

    async def _consume_loop(self) -> None:
        """Main consumption loop with reconnection logic."""
        while self._is_running:
            try:
                ssl_context = get_rabbitmq_ssl_context()
                connection = await aio_pika.connect_robust(
                    self.url,
                    ssl_context=ssl_context,
                )
                async with connection:
                    channel = await connection.channel()

                    # Declare exchange (idempotent)
                    exchange = await channel.declare_exchange(
                        self.exchange_name,
                        type=aio_pika.ExchangeType.TOPIC,
                        durable=True,
                    )

                    # Declare queue
                    queue = await channel.declare_queue(self.queue_name, durable=True)

                    # Bind queue
                    await queue.bind(exchange, routing_key=self.routing_key)

                    logger.info("anomaly_consumer.listening", queue=self.queue_name)

                    # Process messages
                    async with queue.iterator() as queue_iter:
                        async for message in queue_iter:
                            async with message.process():
                                await self._process_message(message.body)

            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.exception("anomaly_consumer.error", error=str(e))
                await asyncio.sleep(5)  # Backoff before reconnect

    async def _process_message(self, body: bytes) -> None:
        """Process a single anomaly message."""
        try:
            raw_payload = json.loads(body)
            payload = raw_payload.get("payload", raw_payload) if isinstance(raw_payload, dict) else {}
            logger.info("anomaly_consumer.received", payload=payload)

            # 1. Map to ForensicContext
            # Payload format from Rust:
            # { "anomaly_type": "...", "src_ip": "...", "description": "...", "severity": int, ... }

            anomaly_type_str = payload.get("anomaly_type", "Unknown")
            # Map string to Enum (simple mapping)
            # Enhanced Mapping Logic
            # Rust Types: VolumeAnomaly, PortAnomaly, ProtocolAnomaly, RateBurstAnomaly, SeasonalAnomaly, ScanPattern
            if "Volume" in anomaly_type_str:
                atype = (
                    AnomalyType.DATA_EXFILTRATION
                )  # High volume → Potential Exfiltration
            elif "Port" in anomaly_type_str:
                atype = (
                    AnomalyType.PORT_SCAN
                )  # Unusual high-port activity → Port Scan signal
            elif "Protocol" in anomaly_type_str:
                atype = AnomalyType.GENERIC  # Tunneling / covert channel
            elif "Burst" in anomaly_type_str or "Seasonal" in anomaly_type_str:
                atype = AnomalyType.TRAFFIC_SPIKE
            elif "Scan" in anomaly_type_str:
                atype = AnomalyType.PORT_SCAN
            elif "Brute" in anomaly_type_str:
                atype = AnomalyType.BRUTE_FORCE
            else:
                atype = AnomalyType.GENERIC

            ctx = ForensicContext(
                incident_id=payload.get("event_id"),  # Use Rust ID if available
                username="System",
                ip_address=payload.get("src_ip", "unknown"),
                anomaly_type=atype,
                activity_count=1,
                data_volume_mb=float(payload.get("bytes", 0)) / 1_000_000,
                timestamp=datetime.now(UTC),
            )

            # 2. Analyze (Get Logic + Narrative)
            report = self.forensic_engine.analyze(ctx)

            # 3. Persist to Postgres
            async with get_async_session() as session:
                event = AnomalyEvent(
                    id=report.incident_id,
                    timestamp=report.timestamp,
                    type=anomaly_type_str,  # Store raw Rust type
                    severity=self._map_severity(report.severity.level.value),
                    description=payload.get("description", report.summary),
                    affected_entity=payload.get("src_ip", "unknown"),
                    confidence_score=report.severity.confidence,
                    narrative_report=report.narrative,
                    source="rust_engine",
                    raw_event_id=payload.get("event_id"),
                    # Future: action_taken=...
                )
                # Fingerprint dedup (Req 10.3, 10.4, 11.2, 11.3)
                fp = payload.get("fingerprint")
                if fp:
                    existing = await session.execute(
                        select(AnomalyEvent).where(
                            AnomalyEvent.fingerprint == fp,
                            AnomalyEvent.is_resolved.is_(False),
                            AnomalyEvent.timestamp >= datetime.now(UTC) - timedelta(seconds=DEDUP_WINDOW),
                        )
                    )
                    if existing.scalar_one_or_none():
                        logger.debug("anomaly_consumer.fingerprint_dedup", fingerprint=fp)
                        return  # suppress duplicate — skip WS notification and action executor
                event.fingerprint = fp

                try:
                    session.add(event)
                    await session.commit()
                except IntegrityError:
                    logger.debug("anomaly_consumer.already_persisted", id=str(event.id))
                    await session.rollback()
                    return

                logger.info("anomaly_consumer.persisted", id=str(event.id))

                # Push real-time notification to WS clients
                await notify_alert(
                    alert_id=str(event.id),
                    severity=event.severity.value if event.severity else "medium",
                    title=f"Anomaly: {anomaly_type_str}",
                    message=payload.get("description", report.summary)[:300],
                )

                # 4. Execute Automated Actions (Policy Engine Integration)
                from app.domains.ai.services.action_executor import action_executor

                executed_count = await action_executor.execute_actions(
                    report.actions,
                    session,
                )
                logger.info("anomaly_consumer.actions_executed", count=executed_count)

        except Exception as e:
            logger.exception("anomaly_consumer.process_failed", error=str(e))

    def _map_severity(self, level: str) -> AnomalySeverity:
        try:
            return AnomalySeverity(level)
        except Exception:
            return AnomalySeverity.MEDIUM


anomaly_consumer = AnomalyConsumer()
