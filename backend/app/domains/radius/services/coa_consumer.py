"""CoA Result Consumer.

Consumes CoA/Disconnect results from RabbitMQ (published by Go Engine)
and updates the CoAAudit records.

Queue: go.coa.results
Exchange: cniap.direct
Routing Key: go.coa.results
"""

import asyncio
import contextlib
import json

import aio_pika
from structlog import get_logger

from app.core.config import settings
from app.core.db import get_async_session
from app.core.rabbitmq import get_rabbitmq_ssl_context
from app.domains.radius.services.radius_coa_service import radius_coa_service

logger = get_logger("radius.coa_consumer")


class CoAResultConsumer:
    """Consumes CoA/Disconnect results from go.coa.results RabbitMQ queue
    and updates the CoAAudit records in the database.
    """

    def __init__(self) -> None:
        self.url = settings.rabbitmq_url
        self._connection: aio_pika.RobustConnection | None = None
        self._is_running = False
        self._consume_task: asyncio.Task | None = None
        self.queue_name = "go.coa.results"
        self.exchange_name = "cniap.direct"
        self.routing_key = "go.coa.results"

    async def start(self) -> None:
        """Start the background consumer."""
        if self._is_running:
            return

        self._is_running = True
        self._consume_task = asyncio.create_task(self._consume_loop())
        logger.info("coa_result_consumer.started")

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
        logger.info("coa_result_consumer.stopped")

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
                        "coa_result_consumer.listening",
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
                logger.exception("coa_result_consumer.connection_error", error=str(e))
                await asyncio.sleep(5)  # Backoff before reconnect

    async def _process_message(self, body: bytes) -> None:
        """Process a single CoA result message from Go Engine.

        Go Engine payload format:
        {
            "task_id": "...",
            "success": true,
            "latency_ms": 12.5,
            "error": "..." (opt)
        }
        """
        try:
            envelope = json.loads(body)
            # [SECURITY] Go Engine wraps results in an envelope with 'payload' field
            payload = envelope.get("payload", envelope)

            task_id = payload.get("task_id")
            if not task_id:
                logger.warning("coa_result_consumer.missing_task_id", envelope=envelope)
                return

            success = payload.get("success", False)
            error = payload.get("error")
            latency_ms = payload.get("latency_ms", 0.0)

            # Map success/fail to outcome string for service
            outcome = "success" if success else "failed"
            # If error is timeout, map to timeout
            if error and (
                "timeout" in error.lower()
                or "read: connection refused" in error.lower()
            ):
                outcome = "timeout" if "timeout" in error.lower() else "failed"

            # [2026-05-26] Codex
            # CHANGE  : Introduce retry loop with new session instantiation for updating CoA request outcome.
            # REASON  : Fix distributed race condition where the background Go engine CoA response arrives and is processed before the HTTP API thread commits the CoAAudit record to the database.
            # IMPACT  : Eliminate false-positive 'radius.coa.audit_not_found' warnings and prevent audits from getting stuck in 'SENT' status.
            # REF     : COA-AUDIT-RACE-CONDITION
            updated = False
            for attempt in range(5):
                async with get_async_session() as session:
                    updated = await radius_coa_service.update_request_outcome(
                        session=session,
                        request_id=task_id,
                        outcome=outcome,
                        latency_ms=latency_ms,
                        error_message=error,
                    )
                    if updated:
                        await session.commit()
                        break
                if attempt < 4:
                    delay = 0.1 * (2 ** attempt)  # 0.1s, 0.2s, 0.4s, 0.8s
                    await asyncio.sleep(delay)

            # [2026-08-22] ADR-0004 Fase 7: correlation ownership check.
            # If the audit row never appears after all retries, the task_id
            # is not owned by any dispatch record -> possible spoofed or
            # stale result from a previous broker lifecycle.
            if not updated:
                logger.warning(
                    "coa_result_consumer.correlation_owner_not_found",
                    task_id=task_id,
                    outcome=outcome,
                )

            # Post-CoA verification: check session termination after successful CoA
            if updated and outcome == "success":
                async with get_async_session() as verif_session:
                    await radius_coa_service.verify_session_disconnected(
                        session=verif_session,
                        request_id=task_id,
                    )

            logger.debug(
                "coa_result_consumer.processed",
                task_id=task_id,
                success=success,
                outcome=outcome,
            )

        except Exception as e:
            logger.exception("coa_result_consumer.process_failed", error=str(e))


# Module-level singleton
coa_result_consumer = CoAResultConsumer()
