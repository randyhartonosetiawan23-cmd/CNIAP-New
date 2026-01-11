"""
Unit tests for connection_pool.py.

Tests:
- Pool configuration
- Connection reuse (hits)
- Connection creation (misses)
- Idle timeout cleanup
- Inventory cache TTL
"""

from __future__ import annotations

import time
from unittest.mock import MagicMock

import pytest
from app.domains.automation.services.connection_pool import (
    ConnectionPool,
    InventoryCache,
    PoolConfig,
    PooledConnection,
)

# ==============================================================================
# POOLED CONNECTION TESTS
# ==============================================================================


class TestPooledConnection:
    """Test PooledConnection dataclass."""

    def test_touch_updates_timestamp(self) -> None:
        """Touch should update last_used timestamp."""
        conn = PooledConnection(connection=MagicMock(), host="10.0.0.1")
        original = conn.last_used
        time.sleep(0.01)
        conn.touch()
        assert conn.last_used > original
        assert conn.use_count == 1

    def test_is_idle_true_after_timeout(self) -> None:
        """is_idle should return True after timeout."""
        conn = PooledConnection(connection=MagicMock(), host="10.0.0.1")
        conn.last_used = time.time() - 400  # 400 seconds ago
        assert conn.is_idle(300) is True

    def test_is_idle_false_before_timeout(self) -> None:
        """is_idle should return False before timeout."""
        conn = PooledConnection(connection=MagicMock(), host="10.0.0.1")
        assert conn.is_idle(300) is False

    def test_is_alive_checks_connection(self) -> None:
        """is_alive should check connection status."""
        mock_conn = MagicMock()
        mock_conn.is_alive.return_value = True
        conn = PooledConnection(connection=mock_conn, host="10.0.0.1")
        assert conn.is_alive() is True
        mock_conn.is_alive.assert_called_once()


# ==============================================================================
# CONNECTION POOL TESTS
# ==============================================================================


class TestConnectionPool:
    """Test ConnectionPool class."""

    def test_default_config(self) -> None:
        """Pool should use default config if none provided."""
        pool = ConnectionPool()
        assert pool.config.max_connections == 50
        assert pool.config.idle_timeout == 300

    def test_custom_config(self) -> None:
        """Pool should use custom config if provided."""
        config = PoolConfig(max_connections=10, idle_timeout=60)
        pool = ConnectionPool(config)
        assert pool.config.max_connections == 10
        assert pool.config.idle_timeout == 60

    def test_get_connection_creates_new(self) -> None:
        """First request should create new connection."""
        pool = ConnectionPool()
        mock_conn = MagicMock()

        pooled = pool.get_connection_sync("10.0.0.1", lambda: mock_conn)

        assert pooled.connection == mock_conn
        assert pooled.host == "10.0.0.1"
        assert pooled.in_use is True
        assert pool.stats["created"] == 1

    def test_get_connection_reuses_existing(self) -> None:
        """Second request should reuse existing connection."""
        pool = ConnectionPool()
        mock_conn = MagicMock()
        mock_conn.is_alive.return_value = True

        # First request
        pooled1 = pool.get_connection_sync("10.0.0.1", lambda: mock_conn)
        pool.release(pooled1)

        # Second request should reuse
        pooled2 = pool.get_connection_sync("10.0.0.1", lambda: MagicMock())

        assert pooled1 is pooled2
        assert pool.stats["hits"] == 1
        assert pool.stats["created"] == 1  # Only one created

    def test_release_marks_available(self) -> None:
        """Release should mark connection as not in use."""
        pool = ConnectionPool()
        pooled = pool.get_connection_sync("10.0.0.1", lambda: MagicMock())

        assert pooled.in_use is True
        pool.release(pooled)
        assert pooled.in_use is False

    def test_close_connection_removes_from_pool(self) -> None:
        """close_connection should remove from pool."""
        pool = ConnectionPool()
        mock_conn = MagicMock()
        pooled = pool.get_connection_sync("10.0.0.1", lambda: mock_conn)

        pool.close_connection(pooled)

        assert pool.stats["closed"] == 1
        assert pool.stats["total_connections"] == 0

    def test_close_all(self) -> None:
        """close_all should clear entire pool."""
        pool = ConnectionPool()
        pool.get_connection_sync("10.0.0.1", lambda: MagicMock())
        pool.get_connection_sync("10.0.0.2", lambda: MagicMock())

        pool.close_all()

        assert pool.stats["total_connections"] == 0

    def test_max_connections_limit(self) -> None:
        """Should reject when max connections reached."""
        config = PoolConfig(max_connections=2)
        pool = ConnectionPool(config)

        pool.get_connection_sync("10.0.0.1", lambda: MagicMock())
        pool.get_connection_sync("10.0.0.2", lambda: MagicMock())

        with pytest.raises(ConnectionError, match="exhausted"):
            pool.get_connection_sync("10.0.0.3", lambda: MagicMock())

    def test_max_per_host_limit(self) -> None:
        """Should reject when max per host reached."""
        config = PoolConfig(max_per_host=1)
        pool = ConnectionPool(config)

        pool.get_connection_sync("10.0.0.1", lambda: MagicMock())

        with pytest.raises(ConnectionError, match="Too many"):
            pool.get_connection_sync("10.0.0.1", lambda: MagicMock())


# ==============================================================================
# INVENTORY CACHE TESTS
# ==============================================================================


class TestInventoryCache:
    """Test InventoryCache class."""

    def test_empty_cache_returns_none(self) -> None:
        """Empty cache should return None."""
        cache = InventoryCache()
        assert cache.get() is None

    def test_set_and_get(self) -> None:
        """Should store and retrieve inventory."""
        cache = InventoryCache()
        mock_inventory = MagicMock()

        cache.set(mock_inventory)
        result = cache.get()

        assert result == mock_inventory

    def test_cache_expires_after_ttl(self) -> None:
        """Cache should expire after TTL."""
        cache = InventoryCache(ttl=1)  # 1 second TTL
        cache.set(MagicMock())

        assert cache.get() is not None  # Valid immediately

        time.sleep(1.1)  # Wait for expiry

        assert cache.get() is None  # Expired

    def test_invalidate_clears_cache(self) -> None:
        """Invalidate should clear the cache."""
        cache = InventoryCache()
        cache.set(MagicMock())

        cache.invalidate()

        assert cache.get() is None

    def test_stats_tracking(self) -> None:
        """Should track hit/miss stats."""
        cache = InventoryCache()

        cache.get()  # Miss
        cache.set(MagicMock())
        cache.get()  # Hit
        cache.get()  # Hit

        assert cache.stats["misses"] == 1
        assert cache.stats["hits"] == 2
