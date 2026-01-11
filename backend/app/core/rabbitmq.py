"""
RabbitMQ Publisher Module
=========================
Provides a generic asynchronous publisher for RabbitMQ.
Used for sending raw messages to queues (e.g., Go Engine jobs) bypassing TaskIQ.
"""

import json
from typing import Any

import aio_pika
from structlog import get_logger

from app.core.config import settings

logger = get_logger("core.rabbitmq")


class RabbitMQPublisher:
    """
    Generic RabbitMQ Publisher.
    Maintains a robust connection and allows publishing to specific exchanges/keys.
    """

    def __init__(self) -> None:
        self.url = settings.rabbitmq_url
        self._connection: aio_pika.RobustConnection | None = None
        self._channel: aio_pika.RobustChannel | None = None

    async def _get_channel(self) -> aio_pika.RobustChannel:
        """Get or create a channel."""
        if self._connection is None or self._connection.is_closed:
            self._connection = await aio_pika.connect_robust(self.url)
            logger.info(
                "rabbitmq.connected", url=self.url.split("@")[-1]
            )  # Log safe URL

        if self._channel is None or self._channel.is_closed:
            self._channel = await self._connection.channel()
            # Ensure exchange exists? We assume it's created by broker or deployment.
            # But for robustness, we can declare the standard one.
            await self._channel.declare_exchange(
                "campus.events", type=aio_pika.ExchangeType.TOPIC, durable=True
            )

        return self._channel

    async def publish(
        self,
        message: dict[str, Any],
        routing_key: str,
        exchange_name: str = "campus.events",
    ) -> None:
        """
        Publish a message to RabbitMQ.

        Args:
            message: Dictionary payload (will be JSON serialized)
            routing_key: Queue routing key
            exchange_name: Exchange name (default: campus.events)
        """
        try:
            channel = await self._get_channel()
            exchange = await channel.get_exchange(exchange_name, ensure=False)

            body = json.dumps(message).encode("utf-8")

            await exchange.publish(
                aio_pika.Message(
                    body=body,
                    delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
                    content_type="application/json",
                ),
                routing_key=routing_key,
            )
            logger.debug(
                "rabbitmq.published",
                exchange=exchange_name,
                key=routing_key,
            )

        except Exception as e:
            logger.exception(
                "rabbitmq.publish.failed",
                error=str(e),
                exchange=exchange_name,
                key=routing_key,
            )
            # Find a way to reconnect on next try?
            # connect_robust handles reconnects, but if hard fail, strict exception.
            raise


# Global instance
rabbitmq_publisher = RabbitMQPublisher()
