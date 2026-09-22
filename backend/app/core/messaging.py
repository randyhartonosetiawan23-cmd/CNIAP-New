"""Cross-Engine Messaging Utilities - CNIAP Polyglot Architecture.

* Purpose: Unified messaging layer for Python ↔ Go ↔ Rust communication
* Protocol: RabbitMQ with direct exchange routing
* Serialization: JSON (orjson for performance)

[OWASP A09] Audit logging for all cross-engine messages.
"""

from __future__ import annotations

import asyncio
import uuid
from typing import TYPE_CHECKING, Any

import orjson
from aio_pika import DeliveryMode, ExchangeType, Message
from structlog import get_logger

from app.common.schemas.messages_schema import MESSAGE_TYPES, MessageEnvelope
from app.core.config import settings

# [FIX] Moved broker import inside _publish_message to break circular dependency
# from app.core.taskiq_broker import broker

if TYPE_CHECKING:
    from pydantic import BaseModel

logger = get_logger("app.messaging")

# ==============================================================================
# Constants
# ==============================================================================

EXCHANGE_NAME = "cniap.direct"
DEFAULT_TTL = 300000  # 5 minutes in milliseconds
REQUEST_TIMEOUT = 30.0  # seconds


# ==============================================================================
# Publishing Functions
# ==============================================================================


async def send_to_go_engine(
    *,
    queue: str,
    message: BaseModel,
    correlation_id: str | None = None,
) -> str:
    """[PERF] Send message to Go Engine via RabbitMQ.

    Args:
        queue: Target queue name (e.g., "go.coa.requests")
        message: Pydantic message model
        correlation_id: Optional correlation ID for request-response pairing

    Returns:
        message_id: UUID of sent message

    Example:
        >>> from app.common.schemas.messages_schema import CoARequest
        >>> request = CoARequest(
        ...     task_id=str(uuid.uuid4()),
        ...     action="disconnect",
        ...     session_id=123,
        ...     nas_ip="192.168.1.1",
        ...     username="user@example.com",
        ...     acct_session_id="abc123"
        ... )
        >>> await send_to_go_engine(queue="go.coa.requests", message=request)

    """
    return await _publish_message(
        queue=queue,
        message=message,
        source="fastapi",
        destination="go_engine",
        correlation_id=correlation_id,
    )


async def send_to_rust_engine(
    *,
    queue: str,
    message: BaseModel,
    correlation_id: str | None = None,
) -> str:
    """[PERF] Send message to Rust Engine via RabbitMQ.

    Args:
        queue: Target queue name (e.g., "rust.flow.control")
        message: Pydantic message model
        correlation_id: Optional correlation ID

    Returns:
        message_id: UUID of sent message

    """
    return await _publish_message(
        queue=queue,
        message=message,
        source="fastapi",
        destination="rust_engine",
        correlation_id=correlation_id,
    )


async def _publish_message(
    *,
    queue: str,
    message: BaseModel,
    source: str,
    destination: str,
    correlation_id: str | None,
) -> str:
    """[SECURITY] Internal message publishing with envelope wrapping.

    Uses orjson for fast JSON serialization.
    """
    message_id = str(uuid.uuid4())

    # [SECURITY] Wrap message in standard envelope
    envelope = MessageEnvelope(
        message_id=message_id,
        source=source,  # type: ignore[arg-type]
        destination=destination,  # type: ignore[arg-type]
        message_type=message.__class__.__name__,
        payload=message.model_dump(mode="json"),
        correlation_id=correlation_id,
    )

    # [PERF] Serialize with orjson (10x faster than json)
    body = orjson.dumps(envelope.model_dump(mode="json"))

    # [AUDIT] Log outgoing message
    logger.debug(
        "messaging.publish",
        message_id=message_id,
        queue=queue,
        message_type=message.__class__.__name__,
        correlation_id=correlation_id,
        payload_bytes=len(body),
    )

    # Get channel from rabbitmq_publisher (robust auto-reconnecting)
    try:
        from app.core.rabbitmq import rabbitmq_publisher

        channel = await rabbitmq_publisher._get_channel()

        # Declare exchange if not exists
        exchange = await channel.declare_exchange(
            EXCHANGE_NAME,
            ExchangeType.DIRECT,
            durable=True,
        )

        # Publish message
        await exchange.publish(
            Message(
                body=body,
                content_type="application/json",
                content_encoding="utf-8",
                delivery_mode=DeliveryMode.PERSISTENT,
                message_id=message_id,
                correlation_id=correlation_id,
            ),
            routing_key=queue,
        )

        logger.debug(
            "messaging.published",
            message_id=message_id,
            queue=queue,
            size_bytes=len(body),
        )

        return message_id

    except Exception:
        logger.exception(
            "messaging.publish.failed",
            message_id=message_id,
            queue=queue,
        )
        raise


# ==============================================================================
# Request-Response Patterns
# ==============================================================================


async def wait_for_result(
    *,
    task_id: str,
    result_queue: str,
    timeout: float = REQUEST_TIMEOUT,
) -> dict[str, Any] | None:
    """Poll the canonical result DB, then support legacy Go DB0 keys."""
    try:
        async with asyncio.timeout(timeout):
            # [IMPLEMENTED] Result waiting via Redis polling (TaskIQ result backend)
            # Options considered:
            # 1. Redis pub/sub for real-time results
            # 2. Polling Redis result backend ← Current implementation
            # 3. Direct queue consumption
            from app.core.cache import cache

            result_key = f"taskiq:result:{task_id}"

            while True:
                # ============================================================
                # 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
                # ============================================================
                # [DATE: 2026-09-01] [randyhartonosetiawan23@mhs.politala.ac.id]
                # CHANGE      : Read Go results from the configured canonical DB
                #               and fall back to the legacy DB0 location.
                # REASON      : Development Go workers currently write result
                #               keys with their DB0 metadata client, while the
                #               canonical TaskIQ result path is DB1.
                # RISK        : Without the fallback, completed CoA operations
                #               are reported as 30-second API timeouts.
                # MITIGATION  : DB1 remains authoritative; DB0 is read-only
                #               compatibility fallback and no keys are deleted.
                # TESTING     : Regression test covers DB1 miss followed by DB0 hit.
                # APPROVAL    : Pending repository review.
                # REF         : COA-REDIS-RESULT-DB-CONTRACT
                # ============================================================
                result = await cache.get(
                    result_key,
                    db_index=settings.REDIS_DB_GO,
                )
                if result is None and settings.REDIS_DB != settings.REDIS_DB_GO:
                    result = await cache.get(
                        result_key,
                        db_index=settings.REDIS_DB,
                    )
                if result:
                    logger.info(
                        "messaging.result.received",
                        task_id=task_id,
                        queue=result_queue,
                    )
                    return result  # type: ignore[return-value]

                await asyncio.sleep(0.1)  # Poll every 100ms

    except TimeoutError:
        logger.warning(
            "messaging.result.timeout",
            task_id=task_id,
            queue=result_queue,
            timeout=timeout,
        )
        return None


# ==============================================================================
# Message Parsing
# ==============================================================================


def parse_message(envelope_data: dict[str, Any]) -> BaseModel | None:
    """[SECURITY] Parse and validate incoming message from envelope.

    Args:
        envelope_data: Raw envelope dict from queue

    Returns:
        Validated Pydantic message model or None if invalid

    Raises:
        ValueError: If message_type unknown or validation fails

    """
    try:
        # Validate envelope
        envelope = MessageEnvelope(**envelope_data)

        # Get message class
        message_class = MESSAGE_TYPES.get(envelope.message_type)
        if not message_class:
            msg = f"Unknown message type: {envelope.message_type}"
            raise ValueError(msg)

        # Parse and validate payload
        message = message_class(**envelope.payload)

        logger.debug(
            "messaging.parsed",
            message_id=envelope.message_id,
            message_type=envelope.message_type,
        )

        return message

    except Exception:
        logger.exception(
            "messaging.parse.failed",
            envelope_data=envelope_data,
        )
        raise
