"""
RabbitMQ Publisher Module
=========================
Provides a generic asynchronous publisher for RabbitMQ.
Used for sending raw messages to queues (e.g., Go Engine jobs) bypassing TaskIQ.
"""

import json
import ssl
from pathlib import Path
from typing import Any

import aio_pika
from structlog import get_logger

from app.core.config import settings

logger = get_logger("core.rabbitmq")


def get_rabbitmq_ssl_context() -> ssl.SSLContext | None:
    """
    [SECURITY] Create SSL context for RabbitMQ connection.
    Enforces CA verification if configured.
    """
    if not settings.effective_rabbitmq_ssl:
        return None

    if not settings.RABBITMQ_SSL_CACERT_FILE:
        logger.warning(
            "rabbitmq.ssl.no_ca_file",
            msg="SSL enabled but no CA file provided",
        )
        return None

    try:
        # [SECURITY] Use create_default_context for standard, robust verification
        # This automatically sets CERT_REQUIRED and loads the CA.
        ssl_context = ssl.create_default_context(
            purpose=ssl.Purpose.SERVER_AUTH,
            cafile=settings.RABBITMQ_SSL_CACERT_FILE,
        )
        if settings.ENVIRONMENT != "production":
            ssl_context.check_hostname = False
            ssl_context.verify_mode = ssl.CERT_NONE
            logger.info(
                "rabbitmq.ssl.verification_relaxed_for_dev",
                env=settings.ENVIRONMENT,
            )
        else:
            ssl_context.verify_mode = ssl.CERT_REQUIRED

        if (
            settings.RABBITMQ_SSL_CERT_FILE
            and settings.RABBITMQ_SSL_KEY_FILE
            and Path(settings.RABBITMQ_SSL_CERT_FILE).exists()
            and Path(settings.RABBITMQ_SSL_KEY_FILE).exists()
        ):
            ssl_context.load_cert_chain(
                certfile=settings.RABBITMQ_SSL_CERT_FILE,
                keyfile=settings.RABBITMQ_SSL_KEY_FILE,
            )
            logger.info("rabbitmq.ssl.client_cert_loaded")

        return ssl_context
    except Exception as e:
        logger.exception("rabbitmq.ssl.context_failed", error=str(e))
        return None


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
            ssl_context = get_rabbitmq_ssl_context()
            self._connection = await aio_pika.connect_robust(
                self.url,
                ssl_context=ssl_context,
            )
            logger.info(
                "rabbitmq.connected",
                url=self.url.split("@")[-1],
                ssl=bool(ssl_context),
            )  # Log safe URL

        if self._channel is None or self._channel.is_closed:
            self._channel = await self._connection.channel()
            # Ensure exchange exists? We assume it's created by broker or deployment.
            # But for robustness, we can declare the standard one.
            await self._channel.declare_exchange(
                "campus.events",
                type=aio_pika.ExchangeType.TOPIC,
                durable=True,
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
