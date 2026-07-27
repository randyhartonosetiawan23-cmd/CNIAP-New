import json
from contextlib import asynccontextmanager
from typing import TYPE_CHECKING, Any

import redis.asyncio as redis
from redis.exceptions import ConnectionError as RedisConnectionError
from redis.exceptions import RedisError
from redis.exceptions import ResponseError
from structlog import get_logger

from app.core.config import settings

if TYPE_CHECKING:
    from collections.abc import AsyncIterator

logger = get_logger("app.cache")


class Cache:
    """[PERF] Async Redis cache manager.

    Features:
    - Automatic JSON serialization
    - Connection pooling via redis.asyncio
    - Graceful error handling
    - Type-safe operations
    """

    def __init__(self) -> None:
        self.redis: redis.Redis | None = None

    async def init_cache(self) -> None:
        """[OWASP] Initialize Redis connection with secure configuration.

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
                    password=(
                        settings.REDIS_PASSWORD.get_secret_value()
                        if settings.REDIS_PASSWORD
                        else None
                    ),
                    socket_timeout=pool_timeout,
                    **pool_config,
                )
                self.redis = sentinel.master_for(
                    settings.REDIS_MASTER_NAME,
                    db=settings.REDIS_DB,
                    decode_responses=True,
                )
            else:
                # [SECURITY] mTLS Configuration for Redis
                # Mutual TLS with client certificate authentication
                ssl_params = {}
                if settings.REDIS_SSL:
                    import ssl

                    # Path to Redis TLS certificates
                    cert_dir = settings.REDIS_CERT_DIR

                    ssl_params = {
                        "ssl_certfile": f"{cert_dir}/client.crt",  # Client certificate
                        "ssl_keyfile": f"{cert_dir}/client.key",  # Client private key
                        "ssl_ca_certs": f"{cert_dir}/ca.crt",  # CA certificate
                        "ssl_cert_reqs": ssl.CERT_REQUIRED,  # Require valid cert
                        "ssl_check_hostname": False,  # Internal service, no hostname check
                    }
                    logger.info(
                        "cache.redis.mtls_config",
                        ssl_verify=True,
                        client_cert=True,
                        note="Using mutual TLS with client certificate",
                    )

                self.redis = redis.from_url(
                    str(settings.redis_uri),
                    encoding="utf-8",
                    decode_responses=True,
                    **pool_config,
                    **ssl_params,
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

    async def _get_target_redis(self, db_index: int | None) -> redis.Redis | None:
        """Helper to get a Redis client for a specific DB index."""
        if not self.redis:
            return None
        # [2026-05-31] Codex
        # CHANGE  : Reuse the primary Redis pool when the requested DB is the configured DB0.
        # REASON  : NAS channel reads target DB0 and must not create an ad-hoc connection pool per request.
        # IMPACT  : Backend Redis connection pressure on NAS list/detail/summary reads.
        # REF     : NAS-RESOURCE-OPTIMIZATION
        if db_index is None or db_index == settings.REDIS_DB:
            return self.redis

        # [SECURITY] Re-use SSL params from main connection
        ssl_params = {}
        if settings.REDIS_SSL:
            import ssl
            cert_dir = settings.REDIS_CERT_DIR
            ssl_params = {
                "ssl_certfile": f"{cert_dir}/client.crt",
                "ssl_keyfile": f"{cert_dir}/client.key",
                "ssl_ca_certs": f"{cert_dir}/ca.crt",
                "ssl_cert_reqs": ssl.CERT_REQUIRED,
                "ssl_check_hostname": False,
            }

        # Build URL for target DB
        base_url = str(settings.redis_uri).rsplit("/", 1)[0]
        target_url = f"{base_url}/{db_index}"

        return redis.from_url(
            target_url,
            encoding="utf-8",
            decode_responses=True,
            max_connections=10, # Ad-hoc connections should be limited
            socket_timeout=5.0,
            **ssl_params,
        )

    async def get(self, key: str, db_index: int | None = None) -> Any:
        """[2026-05-08] Antigravity
        CHANGE  : Added db_index routing to GET operations.
        REASON  : Enable cross-DB lookups (e.g., TaskIQ results on DB 1).
        IMPACT  : Core caching and messaging layers.

        [2026-07-27] FIX: Auto-fallback to HGETALL on WRONGTYPE.
        Rust engine writes some keys as hashes (flow, radius) while callers
        expect scalar GET. On ResponseError (WRONGTYPE), transparently read
        the hash and return it as a dict.
        """
        target_redis = await self._get_target_redis(db_index)
        if not target_redis:
            return None

        try:
            val = await target_redis.get(key)
            if val:
                return json.loads(val)  # type: ignore[return-value]
        except ResponseError:
            # WRONGTYPE — key is a hash, not a scalar. Fall back to HGETALL.
            try:
                hval = await target_redis.hgetall(key)
                if hval:
                    # hgetall returns dict[bytes, bytes] — decode to str values.
                    # Don't JSON-decode individual hash fields: Rust writes raw
                    # strings like "105217" or timestamps, not JSON-encoded values.
                    return {
                        k.decode() if isinstance(k, bytes) else k: (
                            v.decode() if isinstance(v, bytes) else v
                        )
                        for k, v in hval.items()
                    }
            except (RedisError, json.JSONDecodeError) as e:
                logger.exception("cache.get.hgetall_fallback_failed", key=key, db=db_index, error=str(e))
        except (RedisError, json.JSONDecodeError) as e:
            logger.exception("cache.get.failed", key=key, db=db_index, error=str(e))
        finally:
            if db_index is not None and target_redis is not self.redis:
                await target_redis.close()
        return None

    async def set(
        self,
        key: str,
        value: Any,
        ttl: int | None = 300,
        db_index: int | None = None,
    ) -> None:
        """[PERF] Set value in cache with JSON serialization.
        Supports routing to specific Redis DB for engine sync.
        """
        target_redis = await self._get_target_redis(db_index)
        if not target_redis:
            return
        try:
            val_str = json.dumps(value, default=str)
            # [2026-06-05] Codex
            # CHANGE  : Allow selected Redis keys to be written without an expiry.
            # REASON  : NAS reverse lookup keys are canonical runtime indexes, not short-lived response cache entries.
            # IMPACT  : Existing cache callers keep the 300s default TTL; callers can pass ttl=None for persistent lookup indexes.
            # REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-05
            set_kwargs = {"ex": ttl} if ttl is not None else {}
            await target_redis.set(key, val_str, **set_kwargs)
        except (RedisError, TypeError) as e:
            logger.exception("cache.set.failed", key=key, db=db_index, error=str(e))
        finally:
            # If we created a temporary client, close it
            if db_index is not None and target_redis is not self.redis:
                await target_redis.close()

    async def delete(self, key: str, db_index: int | None = None) -> None:
        """[AUDIT] Delete key from cache with optional DB routing."""
        target_redis = await self._get_target_redis(db_index)
        if not target_redis:
            return
        try:
            await target_redis.delete(key)
        except RedisError as e:
            logger.exception("cache.delete.failed", key=key, db=db_index, error=str(e))
        finally:
            if db_index is not None and target_redis is not self.redis:
                await target_redis.close()

    async def exists(self, key: str) -> bool:
        """[PERF] Check if key exists in cache.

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
        """[AUDIT] Clear all keys matching pattern using SCAN (non-blocking).

        Uses SCAN cursor-based iteration instead of KEYS to avoid blocking Redis
        on large key spaces. Uses UNLINK for async key deletion.

        Args:
            pattern: Pattern to match keys (e.g., "user:*").

        Returns:
            int: Number of keys deleted.

        """
        if not self.redis:
            return 0
        try:
            deleted = 0
            cursor = 0
            while True:
                cursor, keys = await self.redis.scan(
                    cursor=cursor, match=pattern, count=1000,
                )
                if keys:
                    deleted += await self.redis.unlink(*keys)
                if cursor == 0:
                    break
            return deleted
        except RedisError as e:
            logger.exception(
                "cache.clear_pattern.failed",
                pattern=pattern,
                error=str(e),
            )
            return 0

    async def hset(
        self,
        key: str,
        mapping: dict[str, Any],
        db_index: int | None = None,
    ) -> None:
        """[AUDIT] Set hash mapping with optional DB routing."""
        target_redis = await self._get_target_redis(db_index)
        if not target_redis:
            return
        try:
            await target_redis.hset(key, mapping=mapping)
        except RedisError as e:
            logger.exception("cache.hset.failed", key=key, db=db_index, error=str(e))
        finally:
            if db_index is not None and target_redis is not self.redis:
                await target_redis.close()

    async def hgetall(self, key: str, db_index: int | None = None) -> dict[str, str]:
        """[AUDIT] Get all hash fields with optional DB routing."""
        target_redis = await self._get_target_redis(db_index)
        if not target_redis:
            return {}
        try:
            return await target_redis.hgetall(key)
        except RedisError as e:
            logger.exception("cache.hgetall.failed", key=key, db=db_index, error=str(e))
            return {}
        finally:
            if db_index is not None and target_redis is not self.redis:
                await target_redis.close()

    async def sadd(
        self,
        key: str,
        *values: Any,
        db_index: int | None = None,
    ) -> None:
        """[AUDIT] Add values to a Redis set with optional DB routing."""
        target_redis = await self._get_target_redis(db_index)
        if not target_redis or not values:
            return
        try:
            # [2026-06-05] Codex
            # CHANGE  : Add Redis set helper for canonical NAS lookup indexes.
            # REASON  : Rust must avoid scanning all DB0 keys to discover a small lookup keyset.
            # IMPACT  : Existing cache callers are unchanged; NAS sync can maintain a compact Redis set index.
            # REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-05
            await target_redis.sadd(key, *values)
        except RedisError as e:
            logger.exception("cache.sadd.failed", key=key, db=db_index, error=str(e))
        finally:
            if db_index is not None and target_redis is not self.redis:
                await target_redis.close()

    async def srem(
        self,
        key: str,
        *values: Any,
        db_index: int | None = None,
    ) -> None:
        """[AUDIT] Remove values from a Redis set with optional DB routing."""
        target_redis = await self._get_target_redis(db_index)
        if not target_redis or not values:
            return
        try:
            await target_redis.srem(key, *values)
        except RedisError as e:
            logger.exception("cache.srem.failed", key=key, db=db_index, error=str(e))
        finally:
            if db_index is not None and target_redis is not self.redis:
                await target_redis.close()

    # ==========================================================================
    # [C02-FIX] DISTRIBUTED LOCKING FOR MULTI-INSTANCE DEPLOYMENTS
    # ==========================================================================

    async def acquire_lock(
        self,
        lock_name: str,
        ttl: int = 300,
        blocking: bool = False,
        blocking_timeout: float = 10.0,
    ) -> bool:
        """[CRITICAL] Acquire a distributed lock using Redis SETNX.

        This prevents duplicate execution of scheduled tasks across multiple
        worker instances in a Kubernetes/Docker Swarm deployment.

        Args:
            lock_name: Unique lock identifier (e.g., "lock:scheduled_backup")
            ttl: Lock expiration in seconds (prevents deadlock if holder dies)
            blocking: If True, retry until lock acquired or timeout
            blocking_timeout: Max seconds to wait for lock if blocking=True

        Returns:
            bool: True if lock acquired, False otherwise

        Example:
            if await cache.acquire_lock("lock:daily_backup", ttl=600):
                try:
                    await run_backup()
                finally:
                    await cache.release_lock("lock:daily_backup")

        """
        if not self.redis:
            logger.warning("cache.lock.no_redis", lock_name=lock_name)
            return True  # Fail-open for single-instance deployments

        import asyncio
        import time

        lock_key = f"distributed_lock:{lock_name}"
        lock_value = f"{settings.PROJECT_NAME}:{time.time()}"

        try:
            if blocking:
                deadline = time.monotonic() + blocking_timeout
                while time.monotonic() < deadline:
                    acquired = await self.redis.set(
                        lock_key,
                        lock_value,
                        nx=True,
                        ex=ttl,
                    )
                    if acquired:
                        logger.debug(
                            "cache.lock.acquired",
                            lock_name=lock_name,
                            ttl=ttl,
                        )
                        return True
                    await asyncio.sleep(0.1)  # Retry every 100ms
                logger.warning(
                    "cache.lock.timeout",
                    lock_name=lock_name,
                    timeout=blocking_timeout,
                )
                return False
            acquired = await self.redis.set(lock_key, lock_value, nx=True, ex=ttl)
            if acquired:
                logger.debug("cache.lock.acquired", lock_name=lock_name, ttl=ttl)
                return True
            logger.debug("cache.lock.already_held", lock_name=lock_name)
            return False

        except RedisError as e:
            logger.exception(
                "cache.lock.acquire_failed",
                lock_name=lock_name,
                error=str(e),
            )
            return False

    async def release_lock(self, lock_name: str) -> bool:
        """[CRITICAL] Release a distributed lock.

        Args:
            lock_name: Lock identifier to release

        Returns:
            bool: True if released successfully

        """
        if not self.redis:
            return True

        lock_key = f"distributed_lock:{lock_name}"
        try:
            result = await self.redis.delete(lock_key)
            logger.debug("cache.lock.released", lock_name=lock_name, deleted=result)
            return bool(result)
        except RedisError as e:
            logger.exception(
                "cache.lock.release_failed",
                lock_name=lock_name,
                error=str(e),
            )
            return False

    @asynccontextmanager
    async def distributed_lock(
        self,
        lock_name: str,
        ttl: int = 300,
        blocking: bool = True,
        blocking_timeout: float = 10.0,
    ) -> AsyncIterator[bool]:
        """[CRITICAL] Context manager for distributed locking.

        Ensures lock is released even if task fails.

        Args:
            lock_name: Unique lock identifier
            ttl: Lock expiration in seconds
            blocking: If True, wait for lock
            blocking_timeout: Max wait time

        Yields:
            bool: True if lock was acquired

        Example:
            async with cache.distributed_lock("scheduled_backup", ttl=600) as acquired:
                if acquired:
                    await run_backup()
                else:
                    logger.info("Another instance is running the backup")

        """
        acquired = await self.acquire_lock(lock_name, ttl, blocking, blocking_timeout)
        try:
            yield acquired
        finally:
            if acquired:
                await self.release_lock(lock_name)


# [PERF] Global cache instance
cache = Cache()
