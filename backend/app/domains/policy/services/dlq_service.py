"""
Dead Letter Queue Handler for Policy Engine.

Handles failed messages that couldn't be processed by engines:
- Captures failed policy updates
- Stores for manual review
- Provides retry mechanism
- [H05-FIX] Alerts on repeated failures via Prometheus metrics

Standards:
- RabbitMQ DLQ best practices
- OWASP ASVS V7.1: Error logging
"""

from __future__ import annotations

from datetime import UTC, datetime
from enum import Enum
from typing import Any

from pydantic import BaseModel, Field
from structlog import get_logger

# [H05-FIX] Import Prometheus metrics
from app.domains.policy.services.metrics import (
    record_dlq_acknowledged,
    record_dlq_max_retries,
    record_dlq_message,
    record_dlq_retry,
    update_dlq_current,
)

logger = get_logger("policy.dlq")


# ==============================================================================
# MODELS
# ==============================================================================


class FailureReason(str, Enum):
    """Reason for message failure."""

    PARSE_ERROR = "parse_error"
    VALIDATION_ERROR = "validation_error"
    ENGINE_UNREACHABLE = "engine_unreachable"
    ENGINE_REJECTED = "engine_rejected"
    TIMEOUT = "timeout"
    UNKNOWN = "unknown"


class DeadLetterMessage(BaseModel):
    """A message that failed processing."""

    id: str
    original_queue: str
    original_message: dict[str, Any]
    failure_reason: FailureReason
    error_details: str | None = None
    retry_count: int = 0
    max_retries: int = 3
    first_failed_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
    last_failed_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
    can_retry: bool = True


# ==============================================================================
# DLQ STORAGE
# ==============================================================================


class DeadLetterStorage:
    """
    In-memory storage for dead letters.

    Production: Use actual RabbitMQ DLX or database table.
    """

    def __init__(self, max_messages: int = 1000):
        self._messages: dict[str, DeadLetterMessage] = {}
        self._max_messages = max_messages

    def add(self, message: DeadLetterMessage) -> None:
        """Add a failed message to DLQ."""
        self._messages[message.id] = message

        # Trim old messages if over limit
        if len(self._messages) > self._max_messages:
            # Remove oldest messages
            sorted_msgs = sorted(
                self._messages.values(),
                key=lambda m: m.first_failed_at,
            )
            for msg in sorted_msgs[: len(sorted_msgs) - self._max_messages]:
                del self._messages[msg.id]

        # [H05-FIX] Record Prometheus metrics
        record_dlq_message(message.original_queue, message.failure_reason.value)
        self._update_current_metrics()

        logger.warning(
            "policy.dlq.message_added",
            message_id=message.id,
            queue=message.original_queue,
            reason=message.failure_reason,
        )

    def get(self, message_id: str) -> DeadLetterMessage | None:
        """Get a dead letter by ID."""
        return self._messages.get(message_id)

    def get_all(
        self,
        queue_filter: str | None = None,
        reason_filter: FailureReason | None = None,
        limit: int = 100,
    ) -> list[DeadLetterMessage]:
        """Get dead letters with optional filters."""
        messages = list(self._messages.values())

        if queue_filter:
            messages = [m for m in messages if m.original_queue == queue_filter]

        if reason_filter:
            messages = [m for m in messages if m.failure_reason == reason_filter]

        # Sort by last failure time
        messages.sort(key=lambda m: m.last_failed_at, reverse=True)

        return messages[:limit]

    def remove(self, message_id: str) -> bool:
        """Remove a message from DLQ (after successful retry or manual ack)."""
        if message_id in self._messages:
            del self._messages[message_id]
            # [H05-FIX] Update current metrics
            self._update_current_metrics()
            logger.info("policy.dlq.message_removed", message_id=message_id)
            return True
        return False

    def update_retry(self, message_id: str) -> DeadLetterMessage | None:
        """Update retry count for a message."""
        message = self._messages.get(message_id)
        if message:
            message.retry_count += 1
            message.last_failed_at = datetime.now(UTC)
            if message.retry_count >= message.max_retries:
                message.can_retry = False
                # [H05-FIX] Record max retries exceeded metric
                record_dlq_max_retries(message.original_queue)
        return message

    def _update_current_metrics(self) -> None:
        """[H05-FIX] Update current message count metrics."""
        counts = self.count_by_queue()
        for queue, count in counts.items():
            update_dlq_current(queue, count)

    def count(self) -> int:
        """Get total count of dead letters."""
        return len(self._messages)

    def count_by_queue(self) -> dict[str, int]:
        """Get count by queue."""
        counts: dict[str, int] = {}
        for msg in self._messages.values():
            counts[msg.original_queue] = counts.get(msg.original_queue, 0) + 1
        return counts


# ==============================================================================
# DLQ SERVICE
# ==============================================================================


class DeadLetterQueueService:
    """
    Service for managing dead letter queue.
    """

    def __init__(self) -> None:
        self.storage = DeadLetterStorage()

    def capture_failure(
        self,
        message_id: str,
        queue: str,
        message: dict[str, Any],
        reason: FailureReason,
        error: str | None = None,
    ) -> DeadLetterMessage:
        """
        Capture a failed message.

        Args:
            message_id: Original message ID
            queue: Original queue name
            message: Original message content
            reason: Why it failed
            error: Error details

        Returns:
            Created DeadLetterMessage
        """
        dlm = DeadLetterMessage(
            id=message_id,
            original_queue=queue,
            original_message=message,
            failure_reason=reason,
            error_details=error,
        )
        self.storage.add(dlm)
        return dlm

    async def retry_message(
        self,
        message_id: str,
    ) -> dict[str, Any]:
        """
        Retry a dead letter message.

        Args:
            message_id: ID of message to retry

        Returns:
            Retry result
        """
        message = self.storage.get(message_id)
        if not message:
            return {"success": False, "error": "Message not found"}

        if not message.can_retry:
            return {
                "success": False,
                "error": f"Max retries ({message.max_retries}) exceeded",
            }

        logger.info(
            "policy.dlq.retry_attempt",
            message_id=message_id,
            queue=message.original_queue,
            attempt=message.retry_count + 1,
        )

        try:
            # Re-publish to original queue
            from pydantic import BaseModel

            from app.core.messaging import _publish_message

            # Create a simple wrapper for the message
            class RawMessage(BaseModel):
                data: dict[str, Any]

            raw = RawMessage(data=message.original_message)

            await _publish_message(
                queue=message.original_queue,
                message=raw,
                source="dlq_retry",
                destination=message.original_queue.split(".")[0],  # rust or go
                correlation_id=message_id,
            )

            # Remove from DLQ on success
            self.storage.remove(message_id)

            # [H05-FIX] Record successful retry metric
            record_dlq_retry(message.original_queue, success=True)

            logger.info(
                "policy.dlq.retry_success",
                message_id=message_id,
            )

            return {
                "success": True,
                "message": "Message requeued successfully",
            }

        except Exception as e:
            # Update retry count
            self.storage.update_retry(message_id)

            # [H05-FIX] Record failed retry metric
            record_dlq_retry(message.original_queue, success=False)

            logger.exception(
                "policy.dlq.retry_failed",
                message_id=message_id,
                error=str(e),
            )

            return {
                "success": False,
                "error": str(e),
            }

    def acknowledge(self, message_id: str) -> bool:
        """
        Manually acknowledge a dead letter (remove without retry).

        Use when the message is no longer relevant.
        """
        result = self.storage.remove(message_id)
        if result:
            # [H05-FIX] Record acknowledged metric
            record_dlq_acknowledged()
        return result

    def get_stats(self) -> dict[str, Any]:
        """Get DLQ statistics."""
        return {
            "total_messages": self.storage.count(),
            "by_queue": self.storage.count_by_queue(),
            "retryable": len(
                [m for m in self.storage.get_all(limit=1000) if m.can_retry]
            ),
        }


# Singleton instance
dlq_service = DeadLetterQueueService()
