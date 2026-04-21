"""
Flow Stats Consumer.

Consumes flow statistics from RabbitMQ (published by Rust Engine)
and feeds them into FlowService for processing/caching.

Queue: rust.flow.stats
Exchange: campus.events
Routing Key: rust.flow.stats
"""

import asyncio
import contextlib
import json

import aio_pika
from structlog import get_logger

from app.core.config import settings
from app.core.rabbitmq import get_rabbitmq_ssl_context
from app.core.websocket import broadcast_event

logger = get_logger("analytics.flow_stats_consumer")


class FlowStatsConsumer:
    """
    Consumes flow statistics from Rust Engine via RabbitMQ
    and delegates processing to FlowService.
    """

    def __init__(self) -> None:
        self.url = settings.rabbitmq_url
        self._connection: aio_pika.abc.AbstractRobustConnection | None = None
        self._is_running = False
        self._consume_task: asyncio.Task | None = None  # type: ignore[type-arg]
        self.queue_name = "rust.flow.stats"
        self.exchange_name = "campus.events"
        self.routing_key = "rust.flow.stats"

    async def start(self) -> None:
        """Start the consumer in a background task."""
        if self._is_running:
            return
        self._is_running = True
        self._consume_task = asyncio.create_task(self._consume_loop())
        logger.info("flow_stats_consumer.started")

    async def stop(self) -> None:
        """Gracefully stop the consumer."""
        self._is_running = False
        if self._consume_task:
            self._consume_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._consume_task
        if self._connection:
            with contextlib.suppress(Exception):
                await self._connection.close()
        logger.info("flow_stats_consumer.stopped")

    async def _consume_loop(self) -> None:
        """Connect to RabbitMQ and consume flow stats messages."""
        while self._is_running:
            try:
                ssl_ctx = get_rabbitmq_ssl_context()
                self._connection = await aio_pika.connect_robust(
                    self.url,
                    ssl_context=ssl_ctx,
                )

                channel = await self._connection.channel()
                await channel.set_qos(prefetch_count=10)

                exchange = await channel.declare_exchange(
                    self.exchange_name,
                    aio_pika.ExchangeType.TOPIC,
                    durable=True,
                )

                queue = await channel.declare_queue(
                    self.queue_name,
                    durable=True,
                )
                await queue.bind(exchange, routing_key=self.routing_key)

                logger.info("flow_stats_consumer.listening", queue=self.queue_name)

                async with queue.iterator() as queue_iter:
                    async for message in queue_iter:
                        async with message.process():
                            await self._process_message(message.body)

            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.exception(
                    "flow_stats_consumer.connection_error", error=str(e),
                )
                await asyncio.sleep(5)  # Backoff before reconnect

    async def _process_message(self, body: bytes) -> None:
        """
        Process a single flow stats message from Rust Engine.

        Expected payload (FlowStatsMessage):
        {
            "timestamp": "...",
            "flows_per_second": 1234,
            "bytes_per_second": 5678,
            "active_exporters": 3,
            "dropped_packets": 0
        }
        """
        try:
            payload = json.loads(body)

            from app.domains.analytics.services.flow_service import flow_service

            # Wrap payload as envelope if needed
            envelope = (
                payload
                if "payload" in payload
                else {"payload": payload}
            )

            await flow_service.process_flow_stats(envelope)

            # Push real-time stats update to WS clients in "dashboard" room
            await broadcast_event(
                event_type="flow_stats_update",
                data={
                    "flows_per_second": payload.get("flows_per_second", 0),
                    "bytes_per_second": payload.get("bytes_per_second", 0),
                    "active_exporters": payload.get("active_exporters", 0),
                },
                room="dashboard",
            )

            logger.debug(
                "flow_stats_consumer.processed",
                fps=payload.get("flows_per_second"),
                bps=payload.get("bytes_per_second"),
            )

        except Exception as e:
            logger.exception("flow_stats_consumer.process_failed", error=str(e))


# Module-level singleton
flow_stats_consumer = FlowStatsConsumer()
