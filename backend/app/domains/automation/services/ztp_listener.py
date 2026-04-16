"""
ZTP Event Listener.

[INTEGRATION] Consumes ZTP boot events from Go Engine via RabbitMQ.
Triggers Nornir provisioning workflows when new devices come online.
"""

import asyncio
import json

from aio_pika import IncomingMessage, connect_robust
from structlog import get_logger

from app.core.config import settings

logger = get_logger("automation.ztp_listener")


async def process_ztp_event(message: IncomingMessage) -> None:
    """
    Process a single ZTP boot event.
    """
    async with message.process():
        try:
            body = message.body.decode()
            data = json.loads(body)

            mac = data.get("mac")
            ip = data.get("ip")
            vendor = data.get("vendor")

            logger.info(
                "ztp.event.received",
                mac=mac,
                ip=ip,
                vendor=vendor,
                timestamp=data.get("timestamp"),
            )

            # Persist event for Visualization
            from datetime import UTC, datetime

            from app.core.db import async_session_factory
            from app.domains.automation.services.nornir_service import (
                get_nornir_service,
            )
            from app.domains.identity.models import (
                AuthEvent,
                AuthEventType,
            )

            async with async_session_factory() as session:
                # 1. Log Event
                event = AuthEvent(
                    username=f"ZTP:{mac}",  # Virtual username for ZTP events
                    event_type=AuthEventType.SYSTEM,
                    event_result="info",
                    event_message=f"New Device Booted: {ip} ({vendor})",
                    extra_data=data,
                    created_at=datetime.now(UTC),
                )
                session.add(event)
                await session.commit()

                # 2. Trigger Automation
                logger.info("ztp.workflow.starting", target=ip)
                nornir = await get_nornir_service(session)
                result = await nornir.provision_new_device(
                    ip=ip,
                    vendor=vendor or "cisco_ios",
                    mac=mac,
                )

                # 3. Log Result
                if result.get("success"):
                    logger.info("ztp.workflow.success", target=ip)
                else:
                    logger.error(
                        "ztp.workflow.failed",
                        target=ip,
                        error=result.get("error"),
                    )

            logger.info("ztp.event.processed", mac=mac)

        except Exception as e:
            logger.exception("ztp.event.processing_error", error=str(e))


async def start_ztp_listener() -> None:
    """
    Start the ZTP consumer loop.
    Should be run as a background task.
    """
    if settings.is_test:
        return

    logger.info("ztp.listener.starting")

    retry_delay = 5
    while True:
        try:
            from app.core.rabbitmq import get_rabbitmq_ssl_context

            ssl_context = get_rabbitmq_ssl_context()
            connection = await connect_robust(
                settings.rabbitmq_url,
                ssl_context=ssl_context,
            )

            async with connection:
                channel = await connection.channel()

                # Declare queue (should match Go engine's declaration or be resilient)
                queue = await channel.declare_queue("go.ztp.boot_event", durable=True)

                logger.info("ztp.listener.connected", queue="go.ztp.boot_event")

                # Consume
                await queue.consume(process_ztp_event)

                # Keep running until connection closes or cancelled
                await asyncio.Future()

        except asyncio.CancelledError:
            logger.info("ztp.listener.stopped")
            break
        except Exception:
            logger.exception("ztp.listener.connection_error", retry_in=retry_delay)
            await asyncio.sleep(retry_delay)
