"""
AI Performance Optimization Layer
=================================
High-performance utilities for AI/ML pipeline.

Optimizations included:
- LRU caching with TTL for inference results
- Batch processing for multiple anomalies
- Async-safe result pooling
- Memory-efficient data structures
- Lazy computation patterns

Performance targets:
- Single analysis: < 10ms p99 latency
- Batch analysis (100 items): < 100ms
- Memory per cached result: < 1KB
"""


import asyncio
import time
from collections import OrderedDict
from dataclasses import dataclass, field
from functools import wraps
from typing import TYPE_CHECKING, Any, Self

from structlog import get_logger

if TYPE_CHECKING:
    from collections.abc import Awaitable, Callable

logger = get_logger("ai.performance")


# =============================================================================
# TTL CACHE (Thread-Safe, Memory-Efficient)
# =============================================================================


@dataclass(slots=True)
class CacheEntry[T]:
    """Single cache entry with expiration."""

    value: T
    expires_at: float
    created_at: float = field(default_factory=time.monotonic)


class TTLCache[K, T]:
    """
    Thread-safe TTL cache with LRU eviction.

    Features:
    - Configurable TTL per entry
    - Maximum size with LRU eviction
    - Automatic cleanup of expired entries
    - Zero-copy retrieval for immutable values
    """

    def __init__(self, max_size: int = 1000, default_ttl: float = 60.0) -> None:
        self._cache: OrderedDict[K, CacheEntry[T]] = OrderedDict()
        self._max_size = max_size
        self._default_ttl = default_ttl
        self._lock = asyncio.Lock()
        self._hits = 0
        self._misses = 0

    async def get(self, key: K) -> T | None:
        """Get value if exists and not expired."""
        async with self._lock:
            entry = self._cache.get(key)
            if entry is None:
                self._misses += 1
                return None

            now = time.monotonic()
            if now > entry.expires_at:
                # Expired - remove and return None
                del self._cache[key]
                self._misses += 1
                return None

            # Move to end (LRU)
            self._cache.move_to_end(key)
            self._hits += 1
            return entry.value

    async def set(self, key: K, value: T, ttl: float | None = None) -> None:
        """Set value with optional custom TTL."""
        async with self._lock:
            # Evict if at capacity
            while len(self._cache) >= self._max_size:
                self._cache.popitem(last=False)

            actual_ttl = ttl if ttl is not None else self._default_ttl
            now = time.monotonic()

            self._cache[key] = CacheEntry(
                value=value,
                expires_at=now + actual_ttl,
                created_at=now,
            )

    async def delete(self, key: K) -> bool:
        """Delete entry if exists."""
        async with self._lock:
            if key in self._cache:
                del self._cache[key]
                return True
            return False

    async def clear(self) -> None:
        """Clear all entries."""
        async with self._lock:
            self._cache.clear()

    async def cleanup_expired(self) -> int:
        """Remove all expired entries. Returns count removed."""
        async with self._lock:
            now = time.monotonic()
            expired = [k for k, v in self._cache.items() if now > v.expires_at]
            for k in expired:
                del self._cache[k]
            return len(expired)

    @property
    def stats(self) -> dict[str, Any]:
        """Get cache statistics."""
        total = self._hits + self._misses
        hit_rate = self._hits / total if total > 0 else 0.0
        return {
            "size": len(self._cache),
            "max_size": self._max_size,
            "hits": self._hits,
            "misses": self._misses,
            "hit_rate": hit_rate,
        }


# =============================================================================
# CACHED FUNCTION DECORATOR
# =============================================================================


def cached_async(
    ttl: float = 60.0,
    max_size: int = 100,
    key_func: Callable[..., str] | None = None,
) -> Callable[[Callable[..., Awaitable[Any]]], Callable[..., Awaitable[Any]]]:
    """
    Decorator for caching async function results.

    Usage:
        @cached_async(ttl=300, max_size=1000)
        async def expensive_operation(x: int) -> Result:
            ...

    Args:
        ttl: Time-to-live in seconds
        max_size: Maximum cache entries
        key_func: Custom key generation function
    """
    cache: TTLCache[str, Any] = TTLCache(max_size=max_size, default_ttl=ttl)

    def decorator[R](func: Callable[..., Awaitable[R]]) -> Callable[..., Awaitable[R]]:
        @wraps(func)
        async def wrapper(*args: Any, **kwargs: Any) -> R:
            # Generate cache key
            if key_func:
                key = key_func(*args, **kwargs)
            else:
                key = f"{func.__name__}:{hash((args, tuple(sorted(kwargs.items()))))}"

            # Try cache first
            cached = await cache.get(key)
            if cached is not None:
                return cached

            # Execute function
            result = await func(*args, **kwargs)

            # Cache result
            await cache.set(key, result)

            return result

        # Attach cache for testing/monitoring
        wrapper.cache = cache  # type: ignore
        return wrapper

    return decorator


# =============================================================================
# BATCH PROCESSOR (Efficient Multi-Item Processing)
# =============================================================================


@dataclass
class BatchResult[T]:
    """Result of batch processing."""

    results: list[T]
    errors: list[tuple[int, Exception]]
    processing_time_ms: float
    success_rate: float


class BatchProcessor[T]:
    """
    Efficient batch processor for multiple items.

    Features:
    - Parallel processing with concurrency limit
    - Error isolation (one failure doesn't stop batch)
    - Progress tracking
    - Configurable timeouts
    """

    def __init__(
        self,
        processor: Callable[[Any], Awaitable[T]],
        max_concurrency: int = 10,
        timeout_per_item: float = 5.0,
    ) -> None:
        self._processor = processor
        self._max_concurrency = max_concurrency
        self._timeout = timeout_per_item
        self._semaphore = asyncio.Semaphore(max_concurrency)

    async def process(self, items: list[Any]) -> BatchResult[T]:
        """Process batch of items with concurrency control."""
        start_time = time.monotonic()
        results: list[T | None] = [None] * len(items)
        errors: list[tuple[int, Exception]] = []

        async def process_one(index: int, item: Any) -> None:
            async with self._semaphore:
                try:
                    result = await asyncio.wait_for(
                        self._processor(item),
                        timeout=self._timeout,
                    )
                    results[index] = result
                except Exception as e:
                    errors.append((index, e))
                    logger.warning(
                        "batch.item_failed",
                        index=index,
                        error=str(e),
                    )

        # Process all items concurrently
        await asyncio.gather(
            *[process_one(i, item) for i, item in enumerate(items)],
            return_exceptions=True,
        )

        elapsed = (time.monotonic() - start_time) * 1000
        success_count = len(items) - len(errors)
        success_rate = success_count / len(items) if items else 1.0

        return BatchResult(
            results=[r for r in results if r is not None],
            errors=errors,
            processing_time_ms=elapsed,
            success_rate=success_rate,
        )


# =============================================================================
# PERFORMANCE METRICS COLLECTOR
# =============================================================================


@dataclass(slots=True)
class LatencyMetric:
    """Single latency measurement."""

    operation: str
    latency_ms: float
    timestamp: float
    success: bool


class PerformanceCollector:
    """
    Collects and aggregates performance metrics.

    Provides:
    - P50/P95/P99 latency percentiles
    - Throughput measurements
    - Error rate tracking
    - Memory-efficient circular buffer
    """

    def __init__(self, max_samples: int = 10000) -> None:
        self._samples: list[LatencyMetric] = []
        self._max_samples = max_samples
        self._total_operations = 0
        self._total_errors = 0

    def record(self, operation: str, latency_ms: float, success: bool = True) -> None:
        """Record a latency measurement."""
        self._total_operations += 1
        if not success:
            self._total_errors += 1

        metric = LatencyMetric(
            operation=operation,
            latency_ms=latency_ms,
            timestamp=time.monotonic(),
            success=success,
        )

        # Circular buffer behavior
        if len(self._samples) >= self._max_samples:
            self._samples.pop(0)
        self._samples.append(metric)

    def get_stats(self, operation: str | None = None) -> dict[str, Any]:
        """Get aggregated statistics."""
        samples = self._samples
        if operation:
            samples = [s for s in samples if s.operation == operation]

        if not samples:
            return {
                "count": 0,
                "p50_ms": 0,
                "p95_ms": 0,
                "p99_ms": 0,
                "avg_ms": 0,
                "error_rate": 0,
            }

        latencies = sorted(s.latency_ms for s in samples)
        n = len(latencies)

        return {
            "count": n,
            "p50_ms": latencies[int(n * 0.5)],
            "p95_ms": latencies[int(n * 0.95)] if n > 20 else latencies[-1],
            "p99_ms": latencies[int(n * 0.99)] if n > 100 else latencies[-1],
            "avg_ms": sum(latencies) / n,
            "min_ms": latencies[0],
            "max_ms": latencies[-1],
            "error_rate": self._total_errors / max(self._total_operations, 1),
        }


# =============================================================================
# CONTEXT MANAGER FOR TIMING
# =============================================================================


class Timer:
    """
    Context manager for timing operations.

    Usage:
        with Timer() as t:
            await expensive_operation()
        logger.debug("ai.performance.trace", elapsed_ms=t.elapsed_ms)

    Or as decorator:
        @Timer.decorate("my_operation")
        async def my_function():
            ...
    """

    def __init__(
        self,
        collector: PerformanceCollector | None = None,
        name: str = "",
    ) -> None:
        self._start: float = 0
        self._end: float = 0
        self._collector = collector
        self._name = name

    def __enter__(self) -> Self:
        self._start = time.perf_counter()
        return self

    def __exit__(self, *args: object) -> None:
        self._end = time.perf_counter()
        if self._collector and self._name:
            self._collector.record(self._name, self.elapsed_ms)

    @property
    def elapsed_ms(self) -> float:
        """Elapsed time in milliseconds."""
        return (self._end - self._start) * 1000

    @classmethod
    def decorate(
        cls,
        name: str,
        collector: PerformanceCollector | None = None,
    ) -> Callable:
        """Decorator to time function execution."""

        def decorator(func: Callable) -> Callable:
            @wraps(func)
            async def async_wrapper(*args: Any, **kwargs: Any) -> Any:
                with cls(collector, name):
                    return await func(*args, **kwargs)

            @wraps(func)
            def sync_wrapper(*args: Any, **kwargs: Any) -> Any:
                with cls(collector, name):
                    return func(*args, **kwargs)

            if asyncio.iscoroutinefunction(func):
                return async_wrapper
            return sync_wrapper

        return decorator


# =============================================================================
# RESOURCE LIMITER (Prevent Resource Exhaustion)
# =============================================================================


class ResourceLimiter:
    """
    Limits resource usage to prevent system overload.

    Features:
    - Concurrent operation limiting
    - Rate limiting (operations per second)
    - Memory-based throttling
    """

    def __init__(
        self,
        max_concurrent: int = 50,
        max_per_second: float = 100.0,
    ) -> None:
        self._semaphore = asyncio.Semaphore(max_concurrent)
        self._max_per_second = max_per_second
        self._tokens = max_per_second
        self._last_update = time.monotonic()
        self._lock = asyncio.Lock()

    async def acquire(self) -> bool:
        """Acquire permission to proceed."""
        # Check rate limit
        async with self._lock:
            now = time.monotonic()
            elapsed = now - self._last_update
            self._tokens = min(
                self._max_per_second,
                self._tokens + elapsed * self._max_per_second,
            )
            self._last_update = now

            if self._tokens < 1:
                return False
            self._tokens -= 1

        # Check concurrency limit
        return await asyncio.wait_for(
            self._semaphore.acquire(),
            timeout=1.0,
        )

    def release(self) -> None:
        """Release the concurrency slot."""
        self._semaphore.release()

    async def __aenter__(self) -> Self:
        if not await self.acquire():
            msg = "Rate limit exceeded"
            raise ResourceWarning(msg)
        return self

    async def __aexit__(self, *args: object) -> None:
        self.release()


# =============================================================================
# GLOBAL INSTANCES
# =============================================================================

# Global performance collector
perf_collector = PerformanceCollector()

# Global resource limiter for AI operations
ai_limiter = ResourceLimiter(max_concurrent=20, max_per_second=50.0)

# Global caches
severity_cache: TTLCache[str, Any] = TTLCache(max_size=500, default_ttl=300)
report_cache: TTLCache[str, Any] = TTLCache(max_size=200, default_ttl=60)
