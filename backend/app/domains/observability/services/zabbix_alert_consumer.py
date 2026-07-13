"""Zabbix Alert Consumer.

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

# Zabbix severity mapping (numeric string -> AlertSeverity)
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

# Reverse map: AlertSeverity -> numeric int (for WebSocket notify)
SEVERITY_TO_INT: dict[AlertSeverity, int] = {
    AlertSeverity.INFO: 1,
    AlertSeverity.WARNING: 2,
    AlertSeverity.MEDIUM: 3,
    AlertSeverity.HIGH: 4,
    AlertSeverity.CRITICAL: 5,
}


def _unwrap_envelope(body: dict) -> tuple[dict, str]:
    """Unwrap Go Engine envelope format.

    Go Engine wraps all messages in:
        {"message_id": ..., "source": "go_engine", "destination": "fastapi",
         "message_type": "ZabbixAlerts", "timestamp": "...", "payload": {...}}

    Also handles bare payloads (no envelope) for backward compatibility.

    Returns:
        (inner_payload, batch_timestamp)
    """
    # Go Engine envelope: actual data is in "payload"
    if "payload" in body and isinstance(body["payload"], dict):
        inner = body["payload"]
        batch_ts = body.get(
            "timestamp", inner.get("timestamp", datetime.now(UTC).isoformat())
        )
        return inner, str(batch_ts)

    # Bare payload (no envelope) — legacy or direct publish
    return body, body.get("timestamp", datetime.now(UTC).isoformat())


def _extract_event_id(alert: dict) -> str:
    """Extract event ID from alert, accepting both Go and legacy field names.

    Go Engine sends: {"event_id": "12345", ...}
    Legacy/Zabbix raw: {"eventid": "12345", ...}
    """
    return str(alert.get("event_id") or alert.get("eventid") or "")


def _extract_hostname(alert: dict) -> str:
    """Extract hostname from alert, accepting multiple field names."""
    return str(
        alert.get("host") or alert.get("hostname") or alert.get("name") or "unknown"
    )


def _extract_description(alert: dict) -> str:
    """Extract description/trigger name from alert."""
    return str(alert.get("name") or alert.get("description") or "Zabbix Alert")


class ZabbixAlertConsumer:
    """Consumes Zabbix alerts from go.zabbix.alerts RabbitMQ queue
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
        """Process a single Zabbix alert message from Go Engine.

        Go Engine envelope format (published via cniap.direct):
        {
            "message_id": "...",
            "source": "go_engine",
            "destination": "fastapi",
            "message_type": "ZabbixAlerts",
            "timestamp": "2026-07-11T...",
            "payload": {
                "alerts": [
                    {
                        "event_id": "12345",
                        "name": "High CPU utilization",
                        "severity": 4,
                        "clock": 1709312400,
                        "host": "NAS-1",
                        "host_id": "10084",
                        "acknowledged": false
                    }
                ],
                "timestamp": "2026-07-11T..."
            }
        }
        """
        try:
            raw = json.loads(body)

            # Unwrap envelope (handles both Go-wrapped and bare payloads)
            payload, batch_ts = _unwrap_envelope(raw)

            alerts = payload.get("alerts", [])

            if not alerts:
                return

            persisted = 0
            skipped = 0

            async with get_async_session() as session:
                for alert in alerts:
                    # Accept both "event_id" (Go) and "eventid" (legacy)
                    event_id = _extract_event_id(alert)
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

                    # Map severity (accepts both int and string)
                    raw_severity = str(alert.get("severity", "0"))
                    severity = ZABBIX_SEVERITY_MAP.get(
                        raw_severity,
                        AlertSeverity.INFO,
                    )

                    # Parse timestamp (Go sends int epoch, legacy may send string)
                    clock = alert.get("clock", "")
                    try:
                        ts = (
                            datetime.fromtimestamp(int(clock), tz=UTC)
                            if clock
                            else datetime.now(UTC)
                        )
                    except (ValueError, TypeError):
                        ts = datetime.now(UTC)

                    hostname = _extract_hostname(alert)
                    description = _extract_description(alert)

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
                    # notify_zabbix_problem expects severity: int, not enum value
                    severity_int = SEVERITY_TO_INT.get(severity, 1)
                    await notify_zabbix_problem(
                        problem_id=event_id,
                        host=hostname,
                        trigger=description[:200] if description else "Zabbix Alert",
                        severity=severity_int,
                    )

                    # Forward to Correlation Engine for reactive remediation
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
                            event_type="generic_alert",
                            severity=int(raw_severity) if raw_severity.isdigit() else 0,
                            host=hostname,
                            host_ip=alert.get("ip"),
                            message=description,
                            metadata=alert,
                        )
                        await correlation_service.ingest_event(raw_event)
                        # Trigger correlation immediately for high severity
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
