from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.identity.services.auth_service import (
    IPBlockedError,
    RateLimitError,
    auth_service,
)
from app.domains.observability.models.audit_model import IPAccessControl


@pytest.mark.asyncio
async def test_check_rate_limit_exceeded():
    """Test rate limit logic."""
    mock_session = AsyncMock()

    # Result mock must be synchronous for scalar()
    mock_result = MagicMock()
    mock_result.scalar.return_value = 10

    # execute is awaited, returns mock_result
    mock_session.execute.return_value = mock_result

    with pytest.raises(RateLimitError):
        await auth_service.check_rate_limit(mock_session, "testuser", "127.0.0.1")


@pytest.mark.asyncio
async def test_check_ip_access_blocked_cache():
    """Test IP blocked by cache."""
    mock_session = AsyncMock()
    with patch(
        "app.domains.identity.services.auth_service.cache.get", new_callable=AsyncMock
    ) as mock_get:
        mock_get.return_value = True  # blocked

        with pytest.raises(IPBlockedError):
            await auth_service.check_ip_access(mock_session, "192.168.1.5")


@pytest.mark.asyncio
async def test_check_ip_access_allowed_cache():
    """Test IP allowed by cache."""
    mock_session = AsyncMock()
    with patch(
        "app.domains.identity.services.auth_service.cache.get", new_callable=AsyncMock
    ) as mock_get:
        # First call (blocked) returns None
        # Second call (allowed) returns True
        mock_get.side_effect = [None, True]

        # Should return None (pass)
        await auth_service.check_ip_access(mock_session, "192.168.1.5")


@pytest.mark.asyncio
async def test_check_ip_access_blacklist_db():
    """Test IP blocked by DB blacklist."""
    mock_session = AsyncMock()

    # Mock cache miss
    with patch(
        "app.domains.identity.services.auth_service.cache.get", return_value=None
    ):
        with patch(
            "app.domains.identity.services.auth_service.cache.set",
            new_callable=AsyncMock,
        ) as mock_set:
            # Mock DB result
            mock_rule = MagicMock(spec=IPAccessControl)
            mock_rule.rule_type = "blacklist"
            mock_rule.ip_address = "192.168.1.5"
            mock_rule.id = 1
            mock_rule.description = "Bad IP"

            mock_result = MagicMock()
            mock_result.scalars.return_value.all.return_value = [mock_rule]
            mock_session.execute.return_value = mock_result

            with pytest.raises(IPBlockedError):
                await auth_service.check_ip_access(mock_session, "192.168.1.5")

            # Verify it set the cache
            mock_set.assert_called()


@pytest.mark.asyncio
async def test_calculate_risk_score_new_ip():
    """Test risk score for new IP."""
    mock_session = AsyncMock()

    mock_result_history = MagicMock()
    mock_result_history.scalars.return_value.first.return_value = None  # No history

    mock_result_count = MagicMock()
    mock_result_count.scalar.return_value = 0  # 0 failures

    # Side effect for sequential execute calls
    mock_session.execute.side_effect = [
        mock_result_history,
        mock_result_count,
        mock_result_count,
    ]

    mock_user = MagicMock()
    mock_user.id = 1

    score, factors = await auth_service.calculate_risk_score(
        mock_session, "user", "1.2.3.4", user=mock_user
    )
    assert score >= 30
    assert "new_ip" in factors
