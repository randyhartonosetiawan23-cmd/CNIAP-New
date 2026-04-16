import json
from unittest import mock

import pytest
from app.core.cache import Cache


@pytest.fixture
def mock_redis():
    """Mock the underlying redis client.

    Using plain AsyncMock instead of spec=Redis because redis-py async methods
    are dynamically created/wrapped, which can confuse AsyncMock when checking signatures
    or when used in 'await' expressions if not configured perfectly.
    """
    mock_client = mock.AsyncMock()
    return mock_client


@pytest.fixture
def cache_instance(mock_redis):
    """Instance of Cache with mocked redis client already set."""
    cache = Cache()
    cache.redis = mock_redis
    return cache


@pytest.mark.asyncio
async def test_init_cache_standalone():
    """Test cache initialization in standalone mode."""
    with mock.patch("app.core.cache.redis.from_url") as mock_from_url:
        mock_client = mock.AsyncMock()
        mock_from_url.return_value = mock_client

        with mock.patch("app.core.config.settings.REDIS_TYPE", "standalone"):
            cache = Cache()
            await cache.init_cache()

            assert cache.redis is not None
            mock_client.ping.assert_called_once()
            mock_from_url.assert_called_once()


@pytest.mark.asyncio
async def test_cache_get_success(cache_instance, mock_redis):
    """Test getting value (json deserialized)."""
    expected_data = {"foo": "bar"}
    mock_redis.get.return_value = json.dumps(expected_data)

    result = await cache_instance.get("test_key")
    assert result == expected_data
    mock_redis.get.assert_called_with("test_key")


@pytest.mark.asyncio
async def test_cache_get_none(cache_instance, mock_redis):
    """Test getting non-existent key."""
    mock_redis.get.return_value = None
    result = await cache_instance.get("missing_key")
    assert result is None


@pytest.mark.asyncio
async def test_cache_set_success(cache_instance, mock_redis):
    """Test setting value (json serialized)."""
    data = {"foo": "bar"}

    await cache_instance.set("test_key", data, ttl=60)

    mock_redis.set.assert_called_with("test_key", json.dumps(data), ex=60)


@pytest.mark.asyncio
async def test_acquire_lock_success(cache_instance, mock_redis):
    """Test distributed lock acquisition."""
    mock_redis.set.return_value = True  # Lock acquired

    acquired = await cache_instance.acquire_lock("my_lock", ttl=10)

    assert acquired is True
    mock_redis.set.assert_called_with(
        "distributed_lock:my_lock",
        mock.ANY,
        nx=True,
        ex=10,
    )


@pytest.mark.asyncio
async def test_acquire_lock_failure_blocking(cache_instance, mock_redis):
    """Test blocking lock acquisition failure (timeout)."""
    mock_redis.set.return_value = False  # Always fail

    # Short timeout for test
    acquired = await cache_instance.acquire_lock(
        "my_lock",
        blocking=True,
        blocking_timeout=0.2,
    )

    assert acquired is False
    assert mock_redis.set.call_count > 1  # Should retry


@pytest.mark.asyncio
async def test_distributed_lock_context(cache_instance, mock_redis):
    """Test the context manager for locking."""
    mock_redis.set.return_value = True  # Acquire success
    mock_redis.delete.return_value = 1  # Release success

    async with cache_instance.distributed_lock("ctx_lock") as locked:
        assert locked is True

    # Verify release was called
    mock_redis.delete.assert_called_with("distributed_lock:ctx_lock")
