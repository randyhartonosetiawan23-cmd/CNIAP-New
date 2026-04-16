"""
Tests for RADIUS Session Cache Service.

Covers:
1. Cache hit/miss scenarios
2. TTL expiration behavior
3. Cache invalidation on session end
4. Graceful degradation when Redis unavailable
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest


class TestRadiusSessionCache:
    """Unit tests for RadiusSessionCache service."""

    @pytest.fixture
    def mock_cache(self) -> MagicMock:
        """Create a mock cache object."""
        mock = MagicMock()
        mock.redis = MagicMock()  # Simulate Redis is connected
        mock.get = AsyncMock(return_value=None)
        mock.set = AsyncMock(return_value=None)
        mock.delete = AsyncMock(return_value=None)
        mock.clear_pattern = AsyncMock(return_value=0)
        return mock

    @pytest.fixture
    def session_cache(self) -> Any:
        """Get fresh instance of RadiusSessionCache."""
        from app.domains.radius.services.session_cache import RadiusSessionCache

        return RadiusSessionCache()

    @pytest.fixture
    def sample_sessions(self) -> list[dict[str, Any]]:
        """Sample session data for testing."""
        return [
            {
                "radacctid": 1,
                "acctsessionid": "session-001",
                "acctuniqueid": "unique-001",
                "username": "testuser",
                "groupname": "students",
                "nasipaddress": "192.168.1.1",
                "nasportid": "eth0",
                "acctstarttime": "2025-12-30T10:00:00+00:00",
                "acctsessiontime": 3600,
                "acctinputoctets": 1000000,
                "acctoutputoctets": 5000000,
                "calledstationid": "AA:BB:CC:DD:EE:FF",
                "callingstationid": "11:22:33:44:55:66",
                "framedipaddress": "10.0.0.100",
            },
        ]

    # =========================================================================
    # CACHE HIT/MISS TESTS
    # =========================================================================

    @pytest.mark.asyncio
    async def test_get_active_sessions_cache_miss_returns_none(
        self,
        session_cache: Any,
        mock_cache: MagicMock,
    ) -> None:
        """When cache miss, should return None."""
        mock_cache.get.return_value = None

        with patch("app.domains.radius.services.session_cache.cache", mock_cache):
            result = await session_cache.get_active_sessions("testuser")

        assert result is None
        mock_cache.get.assert_called_once()

    @pytest.mark.asyncio
    async def test_get_active_sessions_cache_hit_returns_data(
        self,
        session_cache: Any,
        mock_cache: MagicMock,
        sample_sessions: list[dict[str, Any]],
    ) -> None:
        """When cache hit, should return cached data."""
        mock_cache.get.return_value = sample_sessions

        with patch("app.domains.radius.services.session_cache.cache", mock_cache):
            result = await session_cache.get_active_sessions("testuser")

        assert result == sample_sessions
        assert len(result) == 1
        assert result[0]["username"] == "testuser"

    # =========================================================================
    # CACHE SET TESTS
    # =========================================================================

    @pytest.mark.asyncio
    async def test_set_active_sessions_stores_data(
        self,
        session_cache: Any,
        mock_cache: MagicMock,
        sample_sessions: list[dict[str, Any]],
    ) -> None:
        """Should store sessions in cache with TTL."""
        with patch("app.domains.radius.services.session_cache.cache", mock_cache):
            result = await session_cache.set_active_sessions(
                "testuser",
                sample_sessions,
            )

        assert result is True
        mock_cache.set.assert_called_once()
        # Verify TTL was passed
        call_args = mock_cache.set.call_args
        assert call_args.kwargs.get("ttl") == 300  # TTL_ACTIVE_SESSION

    # =========================================================================
    # CACHE INVALIDATION TESTS
    # =========================================================================

    @pytest.mark.asyncio
    async def test_invalidate_user_sessions_deletes_cache(
        self,
        session_cache: Any,
        mock_cache: MagicMock,
    ) -> None:
        """Should delete user's session and profile cache."""
        with patch("app.domains.radius.services.session_cache.cache", mock_cache):
            result = await session_cache.invalidate_user_sessions("testuser")

        assert result is True
        # Should delete both session and profile cache
        assert mock_cache.delete.call_count == 2

    @pytest.mark.asyncio
    async def test_invalidate_session_deletes_single_session(
        self,
        session_cache: Any,
        mock_cache: MagicMock,
    ) -> None:
        """Should delete single session from cache."""
        with patch("app.domains.radius.services.session_cache.cache", mock_cache):
            result = await session_cache.invalidate_session("unique-001")

        assert result is True
        mock_cache.delete.assert_called_once()

    # =========================================================================
    # GRACEFUL DEGRADATION TESTS
    # =========================================================================

    @pytest.mark.asyncio
    async def test_get_active_sessions_returns_none_when_redis_unavailable(
        self,
        session_cache: Any,
    ) -> None:
        """When Redis unavailable, should return None gracefully."""
        mock_cache = MagicMock()
        mock_cache.redis = None  # Simulate Redis not connected

        with patch("app.domains.radius.services.session_cache.cache", mock_cache):
            result = await session_cache.get_active_sessions("testuser")

        assert result is None

    @pytest.mark.asyncio
    async def test_set_active_sessions_returns_false_when_redis_unavailable(
        self,
        session_cache: Any,
        sample_sessions: list[dict[str, Any]],
    ) -> None:
        """When Redis unavailable, should return False gracefully."""
        mock_cache = MagicMock()
        mock_cache.redis = None

        with patch("app.domains.radius.services.session_cache.cache", mock_cache):
            result = await session_cache.set_active_sessions(
                "testuser",
                sample_sessions,
            )

        assert result is False

    @pytest.mark.asyncio
    async def test_get_active_sessions_handles_exception_gracefully(
        self,
        session_cache: Any,
        mock_cache: MagicMock,
    ) -> None:
        """When Redis throws exception, should return None gracefully."""
        mock_cache.get.side_effect = Exception("Redis error")

        with patch("app.domains.radius.services.session_cache.cache", mock_cache):
            result = await session_cache.get_active_sessions("testuser")

        assert result is None

    # =========================================================================
    # USER PROFILE CACHE TESTS
    # =========================================================================

    @pytest.mark.asyncio
    async def test_get_user_profile_cache_hit(
        self,
        session_cache: Any,
        mock_cache: MagicMock,
    ) -> None:
        """Should return cached user profile."""
        profile = {"username": "testuser", "groups": ["students", "premium"]}
        mock_cache.get.return_value = profile

        with patch("app.domains.radius.services.session_cache.cache", mock_cache):
            result = await session_cache.get_user_profile("testuser")

        assert result == profile

    @pytest.mark.asyncio
    async def test_set_user_profile_stores_with_ttl(
        self,
        session_cache: Any,
        mock_cache: MagicMock,
    ) -> None:
        """Should store profile with correct TTL."""
        profile = {"username": "testuser", "groups": ["students"]}

        with patch("app.domains.radius.services.session_cache.cache", mock_cache):
            result = await session_cache.set_user_profile("testuser", profile)

        assert result is True
        call_args = mock_cache.set.call_args
        assert call_args.kwargs.get("ttl") == 600  # TTL_USER_PROFILE

    # =========================================================================
    # BULK OPERATIONS TESTS
    # =========================================================================

    @pytest.mark.asyncio
    async def test_invalidate_all_sessions(
        self,
        session_cache: Any,
        mock_cache: MagicMock,
    ) -> None:
        """Should clear all session-related cache patterns."""
        mock_cache.clear_pattern.return_value = 10

        with patch("app.domains.radius.services.session_cache.cache", mock_cache):
            result = await session_cache.invalidate_all_sessions()

        # Should call clear_pattern 3 times (active, data, profile)
        assert mock_cache.clear_pattern.call_count == 3
        assert result == 30  # 10 * 3 patterns

    # =========================================================================
    # MODEL CONVERSION TESTS
    # =========================================================================

    def test_session_to_dict_converts_correctly(self, session_cache: Any) -> None:
        """Should convert RadAcct model to cache-safe dict."""
        # Create a mock RadAcct object
        mock_session = MagicMock()
        mock_session.radacctid = 1
        mock_session.acctsessionid = "session-001"
        mock_session.acctuniqueid = "unique-001"
        mock_session.username = "testuser"
        mock_session.groupname = "students"
        mock_session.nasipaddress = "192.168.1.1"
        mock_session.nasportid = "eth0"
        mock_session.acctstarttime = datetime(2025, 12, 30, 10, 0, 0, tzinfo=UTC)
        mock_session.acctsessiontime = 3600
        mock_session.acctinputoctets = 1000000
        mock_session.acctoutputoctets = 5000000
        mock_session.calledstationid = "AA:BB:CC:DD:EE:FF"
        mock_session.callingstationid = "11:22:33:44:55:66"
        mock_session.framedipaddress = "10.0.0.100"

        result = session_cache.session_to_dict(mock_session)

        assert result["username"] == "testuser"
        assert result["nasipaddress"] == "192.168.1.1"
        assert result["acctstarttime"] == "2025-12-30T10:00:00+00:00"
        assert "password" not in result  # Security: no sensitive data
