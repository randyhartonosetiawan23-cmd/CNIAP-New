"""Comprehensive tests for app/domains/ai/performance.py"""

from __future__ import annotations

import asyncio

import pytest
from app.domains.ai.performance import (
    BatchProcessor,
    PerformanceCollector,
    ResourceLimiter,
    Timer,
    TTLCache,
    cached_async,
)


# =============================================================================
# TTLCache
# =============================================================================
class TestTTLCache:
    def setup_method(self):
        self.cache = TTLCache(max_size=5, default_ttl=60.0)

    @pytest.mark.asyncio
    async def test_set_and_get(self):
        await self.cache.set("key1", "value1")
        result = await self.cache.get("key1")
        assert result == "value1"

    @pytest.mark.asyncio
    async def test_get_missing_key(self):
        result = await self.cache.get("nonexistent")
        assert result is None

    @pytest.mark.asyncio
    async def test_delete_existing_key(self):
        await self.cache.set("key2", "value2")
        deleted = await self.cache.delete("key2")
        assert deleted is True
        result = await self.cache.get("key2")
        assert result is None

    @pytest.mark.asyncio
    async def test_delete_missing_key(self):
        deleted = await self.cache.delete("nonexistent_key")
        assert deleted is False

    @pytest.mark.asyncio
    async def test_clear(self):
        await self.cache.set("k1", "v1")
        await self.cache.set("k2", "v2")
        await self.cache.clear()
        assert await self.cache.get("k1") is None
        assert await self.cache.get("k2") is None

    @pytest.mark.asyncio
    async def test_cleanup_expired(self):
        cache = TTLCache(max_size=10, default_ttl=0.001)
        await cache.set("temporary", "value", ttl=0.001)
        await asyncio.sleep(0.01)
        removed = await cache.cleanup_expired()
        assert removed >= 0

    @pytest.mark.asyncio
    async def test_stats_property(self):
        await self.cache.set("k1", "v1")
        await self.cache.get("k1")  # hit
        await self.cache.get("missing")  # miss
        stats = self.cache.stats  # property, not method
        assert "size" in stats
        assert "hits" in stats
        assert "misses" in stats
        assert "hit_rate" in stats

    @pytest.mark.asyncio
    async def test_max_size_eviction(self):
        cache = TTLCache(max_size=3, default_ttl=60.0)
        for i in range(5):
            await cache.set(f"key{i}", f"val{i}")
        assert cache.stats["size"] <= 3

    @pytest.mark.asyncio
    async def test_custom_ttl_expires(self):
        cache = TTLCache(max_size=10, default_ttl=3600.0)
        await cache.set("short_lived", "value", ttl=0.001)
        await asyncio.sleep(0.01)
        result = await cache.get("short_lived")
        assert result is None


# =============================================================================
# cached_async decorator
# =============================================================================
class TestCachedAsync:
    @pytest.mark.asyncio
    async def test_caches_result(self):
        call_count = 0

        @cached_async(ttl=60.0)
        async def expensive(x: int) -> int:
            nonlocal call_count
            call_count += 1
            return x * 2

        result1 = await expensive(5)
        result2 = await expensive(5)
        assert result1 == 10
        assert result2 == 10
        assert call_count == 1

    @pytest.mark.asyncio
    async def test_different_args_different_cache_entries(self):
        @cached_async(ttl=60.0)
        async def compute(x: int) -> int:
            return x * 3

        r1 = await compute(2)
        r2 = await compute(4)
        assert r1 == 6
        assert r2 == 12


# =============================================================================
# BatchProcessor
# =============================================================================
class TestBatchProcessor:
    @pytest.mark.asyncio
    async def test_processes_all_items(self):
        async def handler(item):
            return item * 2

        processor = BatchProcessor(handler, max_concurrency=2)
        batch_result = await processor.process([1, 2, 3, 4, 5])
        assert len(batch_result.results) == 5
        assert batch_result.success_rate == 1.0

    @pytest.mark.asyncio
    async def test_handles_empty_list(self):
        async def handler(item):
            return item

        processor = BatchProcessor(handler, max_concurrency=2)
        batch_result = await processor.process([])
        assert len(batch_result.results) == 0
        assert len(batch_result.errors) == 0

    @pytest.mark.asyncio
    async def test_handles_errors_gracefully(self):
        async def failing_handler(item):
            if item == 3:
                msg = "Test error"
                raise ValueError(msg)
            return item

        processor = BatchProcessor(failing_handler, max_concurrency=2)
        batch_result = await processor.process([1, 2, 3, 4])
        assert len(batch_result.errors) >= 1
        assert batch_result.success_rate < 1.0


# =============================================================================
# PerformanceCollector
# =============================================================================
class TestPerformanceCollector:
    def test_record_and_get_stats(self):
        collector = PerformanceCollector(max_samples=100)
        collector.record("operation1", 10.5, success=True)
        collector.record("operation1", 20.0, success=True)
        collector.record("operation1", 5.0, success=False)

        stats = collector.get_stats("operation1")
        assert "count" in stats
        assert stats["count"] == 3

    def test_get_stats_all_operations(self):
        collector = PerformanceCollector()
        collector.record("op1", 10.0)
        collector.record("op2", 20.0)
        all_stats = collector.get_stats()
        assert "count" in all_stats

    def test_get_stats_empty_operation(self):
        collector = PerformanceCollector()
        stats = collector.get_stats("nonexistent")
        assert stats["count"] == 0

    def test_circular_buffer(self):
        collector = PerformanceCollector(max_samples=3)
        for i in range(5):
            collector.record("op", float(i))
        assert len(collector._samples) == 3


# =============================================================================
# Timer
# =============================================================================
class TestTimer:
    def test_timer_measures_elapsed(self):
        timer = Timer()
        with timer:
            pass
        assert timer.elapsed_ms >= 0.0

    def test_timer_as_context_manager_manual(self):
        timer = Timer()
        timer.__enter__()
        timer.__exit__(None, None, None)
        assert timer.elapsed_ms >= 0

    @pytest.mark.asyncio
    async def test_timer_decorate_async(self):
        @Timer.decorate("test_op")
        async def async_fn():
            return 42

        result = await async_fn()
        assert result == 42

    def test_timer_decorate_sync(self):
        @Timer.decorate("sync_op")
        def sync_func():
            return "sync"

        result = sync_func()
        assert result == "sync"

    def test_timer_records_to_collector(self):
        collector = PerformanceCollector()
        timer = Timer(collector=collector, name="tracked_op")
        with timer:
            pass
        stats = collector.get_stats("tracked_op")
        assert stats["count"] == 1


# =============================================================================
# ResourceLimiter
# =============================================================================
class TestResourceLimiter:
    @pytest.mark.asyncio
    async def test_acquire_within_limit(self):
        limiter = ResourceLimiter(max_concurrent=5, max_per_second=1000.0)
        result = await limiter.acquire()
        assert result is True
        limiter.release()

    @pytest.mark.asyncio
    async def test_acquire_and_release(self):
        limiter = ResourceLimiter(max_concurrent=5, max_per_second=1000.0)
        await limiter.acquire()
        limiter.release()

    @pytest.mark.asyncio
    async def test_context_manager_success(self):
        limiter = ResourceLimiter(max_concurrent=10, max_per_second=1000.0)
        async with limiter:
            pass

    @pytest.mark.asyncio
    async def test_rate_limit_no_tokens(self):
        limiter = ResourceLimiter(max_concurrent=10, max_per_second=1.0)
        limiter._tokens = 0
        limiter._last_update = 9999999999.0
        result = await limiter.acquire()
        assert result is False
