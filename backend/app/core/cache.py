import json
from typing import Any

import redis.asyncio as redis
from redis.exceptions import ConnectionError as RedisConnectionError
from redis.exceptions import RedisError
from structlog import get_logger

from app.core.config import settings

logger = get_logger("app.cache")


class Cache:
    """
    [PERF] Async Redis cache manager.

    Features:
    - Automatic JSON serialization
    - Connection pooling via redis.asyncio
    - Graceful error handling
    - Type-safe operations
    """

    def __init__(self) -> None:
        self.redis: redis.Redis | None = None

    async def init_cache(self) -> None:
        """
        [OWASP] Initialize Redis connection with secure configuration.

        Uses:
        - redis_uri property (N802 compliance)
        - Connection pooling for performance
        - Graceful connection error handling
        """
        try:
            # [PERF] Connection pool configuration
            # Reference: https://redis.readthedocs.io/en/stable/connections.html
            pool_max_conn = getattr(settings, "REDIS_POOL_SIZE", 50)
            pool_timeout = getattr(settings, "REDIS_POOL_TIMEOUT", 5.0)

            pool_config = {
                "max_connections": pool_max_conn,
                "socket_timeout": pool_timeout,
                "socket_connect_timeout": pool_timeout,
                "retry_on_timeout": True,
                "health_check_interval": 30,  # Check every 30s
            }

            # [OWASP] Use renamed redis_uri property (N802 compliance)
            if settings.REDIS_TYPE == "sentinel":
                from redis.asyncio.sentinel import Sentinel

                sentinel_nodes = []
                for node in settings.REDIS_SENTINELS:
                    host, port = node.split(":")
                    sentinel_nodes.append((host, int(port)))

                sentinel = Sentinel(
                    sentinel_nodes,
                    password=settings.REDIS_PASSWORD.get_secret_value() if settings.REDIS_PASSWORD else None,
                    socket_timeout=pool_timeout,
                    **pool_config,
                )
                self.redis = sentinel.master_for(
                    settings.REDIS_MASTER_NAME,
                    db=settings.REDIS_DB,
                    decode_responses=True,
                )
            else:
                self.redis = redis.from_url(
                    str(settings.redis_uri),
                    encoding="utf-8",
                    decode_responses=True,
                    **pool_config,
                )
            await self.redis.ping()
            logger.info(
                "cache.redis.connected",
                pool_max_connections=pool_config["max_connections"],
            )
        except RedisConnectionError as e:
            # [AUDIT] TRY400 fix: Use exception() instead of error()
            logger.exception("cache.redis.connection_failed", error=str(e))
        except RedisError as e:  # [SECURITY] Catch Redis-specific errors
            logger.exception("cache.redis.error", error=str(e))

    async def close(self) -> None:
        """[PERF] Gracefully close Redis connection."""
        if self.redis:
            await self.redis.close()
            logger.info("cache.redis.closed")

    async def get(self, key: str) -> Any:
        """
        [PERF] Get value from cache with JSON deserialization.

        Args:
            key: Cache key.

        Returns:
            Any: Deserialized value or None if not found.
        """
        if not self.redis:
            return None
        try:
            val = await self.redis.get(key)
            if val:
                return json.loads(val)  # type: ignore[return-value]
        except (RedisError, json.JSONDecodeError) as e:
            logger.exception("cache.get.failed", key=key, error=str(e))
        return None

    async def set(
        self,
        key: str,
        value: Any,
        ttl: int = 300,
    ) -> None:
        """
        [PERF] Set value in cache with JSON serialization.

        Args:
            key: Cache key.
            value: Value to store (JSON-serializable).
            ttl: Time-to-live in seconds (default: 300s/5min).
        """
        if not self.redis:
            return
        try:
            val_str = json.dumps(value, default=str)
            await self.redis.set(key, val_str, ex=ttl)
        except (RedisError, TypeError) as e:
            logger.exception("cache.set.failed", key=key, error=str(e))

    async def delete(self, key: str) -> None:
        """
        [AUDIT] Delete key from cache.

        Args:
            key: Cache key to delete.
        """
        if not self.redis:
            return
        try:
            await self.redis.delete(key)
        except RedisError as e:
            logger.exception("cache.delete.failed", key=key, error=str(e))

    async def exists(self, key: str) -> bool:
        """
        [PERF] Check if key exists in cache.

        Args:
            key: Cache key to check.

        Returns:
            bool: True if key exists, False otherwise.
        """
        if not self.redis:
            return False
        try:
            return bool(await self.redis.exists(key))
        except RedisError as e:
            logger.exception("cache.exists.failed", key=key, error=str(e))
            return False

    async def clear_pattern(self, pattern: str) -> int:
        """
        [AUDIT] Clear all keys matching pattern.

        Args:
            pattern: Pattern to match keys (e.g., "user:*").

        Returns:
            int: Number of keys deleted.
        """
        if not self.redis:
            return 0
        try:
            keys = await self.redis.keys(pattern)
            if keys:
                return await self.redis.delete(*keys)
            else:
                return 0
        except RedisError as e:
            logger.exception(
                "cache.clear_pattern.failed", pattern=pattern, error=str(e)
            )
            return 0


# [PERF] Global cache instance
cache = Cache()
