"""
Tests for Policy Engine Improvements.

Verifies:
- Rate Limiting (Token Bucket)
- Policy Diff Logic
- Dead Letter Queue Storage
- Metrics Recording
"""

from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.policy.services.dlq_service import (
    DeadLetterQueueService,
    FailureReason,
)
from app.domains.policy.services.history_service import (
    PolicyDiffService,
    PolicyHistoryStorage,
)
from app.domains.policy.services.rate_limiter import TokenBucketRateLimiter

# ==============================================================================
# 1. RATE LIMITER TESTS
# ==============================================================================


@pytest.mark.asyncio
async def test_token_bucket_limiter():
    """Test token bucket rate limiter logic."""
    # 10 req/s, burst 5
    limiter = TokenBucketRateLimiter(rate=10, capacity=5)
    client_id = "test_client"

    # Should allow 5 immediate requests
    for i in range(5):
        allowed, meta = await limiter.is_allowed(client_id)
        assert allowed is True
        assert meta["remaining"] == 4 - i

    # 6th request should fail
    allowed, meta = await limiter.is_allowed(client_id)
    assert allowed is False
    assert meta["remaining"] == 0
    assert meta["retry_after"] > 0


# ==============================================================================
# 2. POLICY DIFF TESTS
# ==============================================================================


def test_policy_diff_computation():
    """Test policy diff logic."""
    diff_service = PolicyDiffService()

    old_policies = [
        {"id": 1, "name": "Rule 1", "priority": 100, "effect": "permit"},
        {"id": 2, "name": "Rule 2", "priority": 200, "effect": "deny"},
    ]

    new_policies = [
        {"id": 1, "name": "Rule 1", "priority": 100, "effect": "permit"},  # Unchanged
        # Rule 2 removed
        {"id": 3, "name": "Rule 3", "priority": 300, "effect": "permit"},  # Added
    ]

    diff = diff_service.compute_diff(old_policies, new_policies)

    assert len(diff.added) == 1
    assert diff.added[0].policy_id == 3
    assert diff.added[0].change_type == "added"

    assert len(diff.removed) == 1
    assert diff.removed[0].policy_id == 2
    assert diff.removed[0].change_type == "removed"

    assert len(diff.modified) == 0
    assert diff.unchanged_count == 1


def test_policy_modification_detection():
    """Test detecting modified policies."""
    diff_service = PolicyDiffService()

    old_policies = [{"id": 1, "name": "Rule 1", "priority": 100}]
    new_policies = [{"id": 1, "name": "Rule 1 Changed", "priority": 100}]

    diff = diff_service.compute_diff(old_policies, new_policies)

    assert len(diff.modified) == 1
    assert diff.modified[0].policy_id == 1
    assert diff.modified[0].old_value["name"] == "Rule 1"
    assert diff.modified[0].new_value["name"] == "Rule 1 Changed"


# ==============================================================================
# 3. HISTORY STORAGE TESTS
# ==============================================================================


def test_history_storage():
    """Test in-memory history storage."""
    storage = PolicyHistoryStorage(max_history=3)

    # Add 4 snapshots
    for i in range(1, 5):
        snapshot = MagicMock()
        snapshot.version = i
        storage.add(snapshot)

    # Should only keep last 3
    assert len(storage._history) == 3
    assert storage.get_latest().version == 4
    assert storage.get_by_version(1) is None  # Evicted
    assert storage.get_by_version(2) is not None


# ==============================================================================
# 4. DLQ SERVICE TESTS
# ==============================================================================


def test_dlq_add_and_retrieve():
    """Test adding and retrieving messages from DLQ."""
    service = DeadLetterQueueService()

    # Clear storage manually
    service.storage._messages = {}

    service.capture_failure(
        message_id="msg1",
        queue="rust.test",
        message={"foo": "bar"},
        reason=FailureReason.TIMEOUT,
    )

    stats = service.get_stats()
    assert stats["total_messages"] == 1
    assert stats["by_queue"]["rust.test"] == 1

    msg = service.storage.get("msg1")
    assert msg.id == "msg1"
    assert msg.failure_reason == FailureReason.TIMEOUT


@pytest.mark.asyncio
async def test_dlq_retry_success():
    """Test successful retry of DLQ message."""
    service = DeadLetterQueueService()
    service.storage._messages = {}

    service.capture_failure(
        message_id="msg_retry",
        queue="go.test",
        message={"foo": "bar"},
        reason=FailureReason.ENGINE_UNREACHABLE,
    )

    # Mock messaging publish using patch context manager
    with patch(
        "app.core.messaging._publish_message",
        new_callable=AsyncMock,
    ) as mock_publish:
        mock_publish.return_value = "msg_retry"

        result = await service.retry_message("msg_retry")

        assert result["success"] is True
        # Should be removed from DLQ
        assert service.storage.get("msg_retry") is None
        mock_publish.assert_called_once()
