"""
Zabbix Alert Consumer.

Consumes Zabbix alerts from RabbitMQ (published by Go Engine)
and persists them as MonitoringAlert records.

Queue: go.zabbix.alerts
Exchange: cniap.direct
Routing Key: go.zabbix.alerts
"""

import asyncio
import contextlib
import json
from datetime import UTC, datetime

import aio_pika
from structlog import get_logger

from app.core.config import settings
from app.core.db import get_async_session
from app.core.rabbitmq import get_rabbitmq_ssl_context
from app.core.websocket import notify_zabbix_problem
from app.domains.observability.models.monitoring_model import (
    AlertSeverity,
    AlertSource,
    AlertStatus,
    MonitoringAlert,
)

logger = get_logger("observability.zabbix_consumer")

# Zabbix severity mapping (numeric string → AlertSeverity)
ZABBIX_SEVERITY_MAP: dict[str, AlertSeverity] = {
    "0": AlertSeverity.INFO,  # Not classified
    "1": AlertSeverity.INFO,  # Information
    "2": AlertSeverity.WARNING,  # Warning
    "3": AlertSeverity.MEDIUM,  # Average
    "4": AlertSeverity.HIGH,  # High
    "5": AlertSeverity.CRITICAL,  # Disaster
    # String-based (from Go Engine normalization)
    "info": AlertSeverity.INFO,
    "warning": AlertSeverity.WARNING,
    "high": AlertSeverity.HIGH,
    "critical": AlertSeverity.CRITICAL,
}


class ZabbixAlertConsumer:
    """
    Consumes Zabbix alerts from go.zabbix.alerts RabbitMQ queue
    and persists them as MonitoringAlert records in the database.
    """

    def __init__(self) -> None:
        self.url = settings.rabbitmq_url
        self._connection: aio_pika.RobustConnection | None = None
        self._is_running = False
        self._consume_task: asyncio.Task | None = None
        self.queue_name = "go.zabbix.alerts"
        self.exchange_name = "cniap.direct"
        self.routing_key = "go.zabbix.alerts"

    async def start(self) -> None:
        """Start the background consumer."""
        if self._is_running:
            return

        self._is_running = True
        self._consume_task = asyncio.create_task(self._consume_loop())
        logger.info("zabbix_alert_consumer.started")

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
        logger.info("zabbix_alert_consumer.stopped")

    async def _consume_loop(self) -> None:
        """Main consumption loop with reconnection logic."""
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
                    await channel.set_qos(prefetch_count=10)

                    # Declare exchange (idempotent)
                    exchange = await channel.declare_exchange(
                        self.exchange_name,
                        type=aio_pika.ExchangeType.DIRECT,
                        durable=True,
                    )

                    # Declare queue
                    queue = await channel.declare_queue(
                        self.queue_name,
                        durable=True,
                    )

                    # Bind queue to exchange
                    await queue.bind(exchange, routing_key=self.routing_key)

                    logger.info(
                        "zabbix_alert_consumer.listening",
                        queue=self.queue_name,
                    )

                    # Process messages
                    async with queue.iterator() as queue_iter:
                        async for message in queue_iter:
                            async with message.process():
                                await self._process_message(message.body)

            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.exception("zabbix_alert_consumer.connection_error", error=str(e))
                await asyncio.sleep(5)  # Backoff before reconnect

    async def _process_message(self, body: bytes) -> None:
        """
        Process a single Zabbix alert message from Go Engine.

        Go Engine payload format:
        {
            "alerts": [
                {
                    "eventid": "...", "hostname": "...",
                    "description": "...", "severity": "4",
                    "clock": "1709312400", ...
                }
            ],
            "count": 3,
            "timestamp": "2026-03-01T12:00:00Z"
        }
        """
        try:
            payload = json.loads(body)

            alerts = payload.get("alerts", [])
            batch_ts = payload.get("timestamp", datetime.now(UTC).isoformat())

            if not alerts:
                return

            persisted = 0
            skipped = 0

            async with get_async_session() as session:
                for alert in alerts:
                    event_id = str(alert.get("eventid", ""))
                    if not event_id:
                        skipped += 1
                        continue

                    # Upsert: check if already exists by external_id
                    from sqlmodel import select

                    existing = (
                        (
                            await session.execute(
                                select(MonitoringAlert).where(
                                    MonitoringAlert.source == AlertSource.ZABBIX,
                                    MonitoringAlert.external_id == event_id,
                                ),
                            )
                        )
                        .scalars()
                        .first()
                    )

                    if existing:
                        # Update existing alert (severity/status may change)
                        existing.updated_at = datetime.now(UTC)
                        session.add(existing)
                        skipped += 1
                        continue

                    # Map severity
                    raw_severity = str(alert.get("severity", "0"))
                    severity = ZABBIX_SEVERITY_MAP.get(
                        raw_severity,
                        AlertSeverity.INFO,
                    )

                    # Parse timestamp
                    clock = alert.get("clock", "")
                    try:
                        ts = (
                            datetime.fromtimestamp(int(clock), tz=UTC)
                            if clock
                            else datetime.now(UTC)
                        )
                    except ValueError, TypeError:
                        ts = datetime.now(UTC)

                    hostname = alert.get("hostname", alert.get("host", "unknown"))
                    description = alert.get("description", alert.get("name", ""))

                    record = MonitoringAlert(
                        source=AlertSource.ZABBIX,
                        external_id=event_id,
                        host=hostname,
                        host_ip=alert.get("ip", None),
                        severity=severity,
                        title=description[:500] if description else "Zabbix Alert",
                        description=description,
                        status=AlertStatus.ACTIVE,
                        triggered_at=ts,
                        details=alert,
                    )

                    session.add(record)
                    persisted += 1

                    # Push real-time notification to WS clients
                    await notify_zabbix_problem(
                        problem_id=event_id,
                        host=hostname,
                        trigger=description[:200] if description else "Zabbix Alert",
                        severity=severity.value,
                    )

                    # [NEW] Forward to Correlation Engine for reactive remediation
                    try:
                        from app.domains.observability.services.correlation_service import (
                            EventSource,
                            RawEvent,
                            correlation_service,
                        )

                        raw_event = RawEvent(
                            id=event_id,
                            source=EventSource.ZABBIX,
                            timestamp=ts,
                            event_type="generic_alert",  # Will be refined by mapper
                            severity=int(raw_severity) if raw_severity.isdigit() else 0,
                            host=hostname,
                            host_ip=alert.get("ip"),
                            message=description,
                            metadata=alert,
                        )
                        await correlation_service.ingest_event(raw_event)
                        # Optionally trigger correlation immediately for high severity
                        if (int(raw_severity) if raw_severity.isdigit() else 0) >= 4:
                            await correlation_service.correlate_events()

                    except Exception as corr_err:
                        logger.warning(
                            "zabbix_alert_consumer.correlation_failed",
                            error=str(corr_err),
                        )

                if persisted > 0:
                    await session.commit()

            logger.info(
                "zabbix_alert_consumer.processed",
                batch_ts=batch_ts,
                total=len(alerts),
                persisted=persisted,
                skipped=skipped,
            )

        except Exception as e:
            logger.exception("zabbix_alert_consumer.process_failed", error=str(e))


# Module-level singleton
zabbix_alert_consumer = ZabbixAlertConsumer()
