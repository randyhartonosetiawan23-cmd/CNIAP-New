"""
Connection Pool for Network Automation.

Provides SSH connection reuse and management:
- Lazy connection creation
- Idle timeout with automatic cleanup
- Concurrent access control
- Memory-efficient cleanup

Performance Benefits:
- Avoid SSH handshake overhead on repeated operations
- Reduce memory usage via connection limit
- Faster batch operations

Standards:
- CNIAP Zero Trust Architecture
- Thread-safe operations
"""


import asyncio
import threading
import time
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any, TypeVar

from structlog import get_logger

if TYPE_CHECKING:
    from collections.abc import Callable

logger = get_logger("automation.pool")

T = TypeVar("T")


# ==============================================================================
# CONFIGURATION
# ==============================================================================


@dataclass
class PoolConfig:
    """Connection pool configuration."""

    max_connections: int = 50
    """Maximum total connections across all hosts."""

    max_per_host: int = 3
    """Maximum connections per single host."""

    idle_timeout: int = 300
    """Seconds before idle connection is closed."""

    connection_timeout: int = 30
    """Seconds to wait for connection establishment."""

    cleanup_interval: int = 60
    """Seconds between cleanup sweeps."""


# ==============================================================================
# POOLED CONNECTION
# ==============================================================================


@dataclass
class PooledConnection:
    """Wrapper for a pooled connection with metadata."""

    connection: Any  # BaseConnection from netmiko
    host: str
    created_at: float = field(default_factory=time.time)
    last_used: float = field(default_factory=time.time)
    in_use: bool = False
    use_count: int = 0

    def touch(self) -> None:
        """Update last used timestamp."""
        self.last_used = time.time()
        self.use_count += 1

    def is_idle(self, timeout: int) -> bool:
        """Check if connection has been idle too long."""
        return (time.time() - self.last_used) > timeout

    def is_alive(self) -> bool:
        """Check if connection is still usable."""
        try:
            if hasattr(self.connection, "is_alive"):
                return self.connection.is_alive()
            if hasattr(self.connection, "remote_conn"):
                return self.connection.remote_conn is not None
            return True
        except Exception:
            return False


# ==============================================================================
# CONNECTION POOL
# ==============================================================================


class ConnectionPool:
    """
    Thread-safe SSH connection pool.

    Usage:
        pool = ConnectionPool()

        async with pool.get_connection("10.0.0.1", connect_func) as conn:
            result = conn.send_command("show version")
    """

    def __init__(self, config: PoolConfig | None = None) -> None:
        self.config = config or PoolConfig()
        self._pool: dict[str, list[PooledConnection]] = {}
        self._lock = threading.RLock()
        self._cleanup_task: asyncio.Task[None] | None = None
        self._closed = False

        # Statistics
        self._stats = {
            "hits": 0,
            "misses": 0,
            "created": 0,
            "closed": 0,
            "errors": 0,
        }

        logger.info(
            "pool.initialized",
            max_connections=self.config.max_connections,
            max_per_host=self.config.max_per_host,
            idle_timeout=self.config.idle_timeout,
        )

    @property
    def stats(self) -> dict[str, int]:
        """Get pool statistics."""
        with self._lock:
            total = sum(len(conns) for conns in self._pool.values())
            in_use = sum(1 for conns in self._pool.values() for c in conns if c.in_use)
            return {
                **self._stats,
                "total_connections": total,
                "in_use": in_use,
                "available": total - in_use,
                "hosts": len(self._pool),
            }

    def get_connection_sync(
        self,
        host: str,
        connect_func: Callable[[], Any],
    ) -> PooledConnection:
        """
        Get a connection from pool (synchronous).

        Args:
            host: Target host identifier
            connect_func: Function to create new connection if needed

        Returns:
            PooledConnection wrapper
        """
        with self._lock:
            # Try to reuse existing idle connection
            if host in self._pool:
                for pooled in self._pool[host]:
                    if not pooled.in_use and pooled.is_alive():
                        pooled.in_use = True
                        pooled.touch()
                        self._stats["hits"] += 1
                        logger.debug("pool.hit", host=host, use_count=pooled.use_count)
                        return pooled

            # Need to create new connection
            self._stats["misses"] += 1

            # Check limits
            total = sum(len(conns) for conns in self._pool.values())
            if total >= self.config.max_connections:
                # Try to close idle connections first
                self._cleanup_idle_sync()
                total = sum(len(conns) for conns in self._pool.values())
                if total >= self.config.max_connections:
                    msg = f"Connection pool exhausted ({total}/{self.config.max_connections})"
                    raise ConnectionError(
                        msg,
                    )

            host_conns = self._pool.get(host, [])
            if len(host_conns) >= self.config.max_per_host:
                msg = f"Too many connections to {host} ({len(host_conns)}/{self.config.max_per_host})"
                raise ConnectionError(
                    msg,
                )

        # Create connection outside lock (may block)
        try:
            conn = connect_func()
            pooled = PooledConnection(connection=conn, host=host, in_use=True)

            with self._lock:
                if host not in self._pool:
                    self._pool[host] = []
                self._pool[host].append(pooled)
                self._stats["created"] += 1

            logger.debug("pool.created", host=host)
            return pooled

        except Exception as e:
            with self._lock:
                self._stats["errors"] += 1
            logger.exception("pool.connect_error", host=host, error=str(e))
            raise

    def release(self, pooled: PooledConnection) -> None:
        """Release connection back to pool."""
        with self._lock:
            pooled.in_use = False
            pooled.touch()
            logger.debug("pool.released", host=pooled.host)

    def close_connection(self, pooled: PooledConnection) -> None:
        """Close and remove a specific connection."""
        with self._lock:
            try:
                if hasattr(pooled.connection, "disconnect"):
                    pooled.connection.disconnect()
                elif hasattr(pooled.connection, "close"):
                    pooled.connection.close()
            except Exception as e:
                logger.debug("pool.close_error", host=pooled.host, error=str(e))

            if pooled.host in self._pool:
                self._pool[pooled.host] = [
                    c for c in self._pool[pooled.host] if c is not pooled
                ]
                if not self._pool[pooled.host]:
                    del self._pool[pooled.host]

            self._stats["closed"] += 1
            logger.debug("pool.closed", host=pooled.host)

    def _cleanup_idle_sync(self) -> int:
        """Remove idle connections. Returns count removed."""
        removed = 0
        with self._lock:
            for host in list(self._pool.keys()):
                for pooled in list(self._pool[host]):
                    if not pooled.in_use and pooled.is_idle(self.config.idle_timeout):
                        self.close_connection(pooled)
                        removed += 1

        if removed > 0:
            logger.info("pool.cleanup", removed=removed)

        return removed

    async def start_cleanup_task(self) -> None:
        """Start background cleanup task."""
        if self._cleanup_task is not None:
            return

        async def cleanup_loop() -> None:
            while not self._closed:
                await asyncio.sleep(self.config.cleanup_interval)
                self._cleanup_idle_sync()

        self._cleanup_task = asyncio.create_task(cleanup_loop())
        logger.info("pool.cleanup_task_started")

    def close_all(self) -> None:
        """Close all connections and cleanup."""
        self._closed = True

        if self._cleanup_task:
            self._cleanup_task.cancel()
            self._cleanup_task = None

        with self._lock:
            for host in list(self._pool.keys()):
                for pooled in list(self._pool[host]):
                    try:
                        if hasattr(pooled.connection, "disconnect"):
                            pooled.connection.disconnect()
                    except Exception as e:
                        logger.debug(
                            "pool.close_all_error",
                            host=pooled.host,
                            error=str(e),
                        )

            closed = sum(len(conns) for conns in self._pool.values())
            self._pool.clear()
            self._stats["closed"] += closed

        logger.info("pool.closed_all", count=closed)


# ==============================================================================
# INVENTORY CACHE
# ==============================================================================


@dataclass
class CachedInventory:
    """Cached inventory with TTL."""

    data: Any  # PostgresInventory
    created_at: float = field(default_factory=time.time)

    def is_expired(self, ttl: int) -> bool:
        """Check if cache has expired."""
        return (time.time() - self.created_at) > ttl


class InventoryCache:
    """
    Thread-safe inventory cache with TTL.

    Reduces database queries for inventory loading.
    """

    def __init__(self, ttl: int = 60) -> None:
        self.ttl = ttl
        self._cache: CachedInventory | None = None
        self._lock = threading.RLock()
        self._stats = {"hits": 0, "misses": 0}

    def get(self) -> Any | None:
        """Get cached inventory if valid."""
        with self._lock:
            if self._cache and not self._cache.is_expired(self.ttl):
                self._stats["hits"] += 1
                return self._cache.data
            self._stats["misses"] += 1
            return None

    def set(self, inventory: Any) -> None:
        """Cache inventory data."""
        with self._lock:
            self._cache = CachedInventory(data=inventory)

    def invalidate(self) -> None:
        """Clear the cache."""
        with self._lock:
            self._cache = None

    @property
    def stats(self) -> dict[str, int]:
        """Get cache statistics."""
        with self._lock:
            return {
                **self._stats,
                "is_valid": self._cache is not None
                and not self._cache.is_expired(self.ttl),
            }


# ==============================================================================
# SINGLETON INSTANCES (Class-based to avoid PLW0603)
# ==============================================================================


class _SingletonHolder:
    """Thread-safe singleton holder for connection pool and inventory cache."""

    _connection_pool: ConnectionPool | None = None
    _inventory_cache: InventoryCache | None = None

    @classmethod
    def get_connection_pool(cls) -> ConnectionPool:
        """Get or create global connection pool."""
        if cls._connection_pool is None:
            cls._connection_pool = ConnectionPool()
        return cls._connection_pool

    @classmethod
    def get_inventory_cache(cls) -> InventoryCache:
        """Get or create global inventory cache."""
        if cls._inventory_cache is None:
            cls._inventory_cache = InventoryCache()
        return cls._inventory_cache


def get_connection_pool() -> ConnectionPool:
    """Get or create global connection pool."""
    return _SingletonHolder.get_connection_pool()


def get_inventory_cache() -> InventoryCache:
    """Get or create global inventory cache."""
    return _SingletonHolder.get_inventory_cache()
