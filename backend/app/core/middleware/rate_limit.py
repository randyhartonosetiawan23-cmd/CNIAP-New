"""
Rate Limiting Middleware - CNIAP Enterprise
======================================
Redis-based API rate limiting for abuse prevention.
Uses sliding window counter pattern with automatic TTL cleanup.
"""

from __future__ import annotations

import time
from typing import Any

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from structlog import get_logger

logger = get_logger("middleware.rate_limit")

# Paths excluded from rate limiting (health checks, metrics)
_EXEMPT_PATHS = frozenset({"/health", "/healthz", "/metrics", "/docs", "/openapi.json"})


class RateLimitMiddleware(BaseHTTPMiddleware):
    """
    [OWASP] Redis-backed rate limiting to prevent API abuse.

    Default: 100 requests per minute per IP.
    Falls back to in-memory with TTL cleanup if Redis is unavailable.
    """

    def __init__(self, app: Any, limit: int = 100, window: int = 60) -> None:
        super().__init__(app)
        self.limit = limit
        self.window = window
        # Fallback in-memory store: {ip: [(timestamp, count)]}
        self._fallback: dict[str, list[float]] = {}
        self._last_cleanup = time.monotonic()
        self._cleanup_interval = 120  # Cleanup stale entries every 2 minutes

    def _get_redis(self) -> Any:
        """Lazy-load Redis from cache singleton to avoid import cycles."""
        try:
            from app.core.cache import cache

            return cache.redis
        except Exception:
            return None

    def _cleanup_fallback(self) -> None:
        """Remove expired entries from in-memory fallback to prevent memory leak."""
        now = time.monotonic()
        if now - self._last_cleanup < self._cleanup_interval:
            return
        self._last_cleanup = now
        cutoff = now - self.window
        stale_keys = [
            k
            for k, timestamps in self._fallback.items()
            if not timestamps or timestamps[-1] < cutoff
        ]
        for k in stale_keys:
            del self._fallback[k]

    def _check_fallback(self, client_ip: str) -> tuple[int, int]:
        """In-memory sliding window fallback. Returns (count, remaining)."""
        self._cleanup_fallback()
        now = time.monotonic()
        cutoff = now - self.window

        # Get existing timestamps, filter expired
        timestamps = self._fallback.get(client_ip, [])
        timestamps = [t for t in timestamps if t > cutoff]

        count = len(timestamps)
        if count >= self.limit:
            self._fallback[client_ip] = timestamps
            return count, 0

        timestamps.append(now)
        self._fallback[client_ip] = timestamps
        return count + 1, self.limit - count - 1

    async def _check_redis(
        self,
        redis_client: Any,
        client_ip: str,
    ) -> tuple[int, int]:
        """Redis sliding window counter. Returns (count, remaining)."""
        key = f"rl:{client_ip}"
        pipe = redis_client.pipeline()
        now = time.time()
        cutoff = now - self.window

        # Sliding window: remove expired, add current, count, set TTL
        pipe.zremrangebyscore(key, 0, cutoff)
        pipe.zadd(key, {str(now): now})
        pipe.zcard(key)
        pipe.expire(key, self.window + 1)

        results = await pipe.execute()
        count = int(results[2])
        remaining = max(0, self.limit - count)
        return count, remaining

    async def dispatch(
        self,
        request: Request,
        call_next: RequestResponseEndpoint,
    ) -> Response:
        """Process the request and check rate limits."""
        # Skip rate limiting for exempt paths
        if request.url.path in _EXEMPT_PATHS:
            return await call_next(request)

        client_ip = request.client.host if request.client else "unknown"

        # Try Redis first, fallback to in-memory
        try:
            redis_client = self._get_redis()
            if redis_client:
                count, remaining = await self._check_redis(redis_client, client_ip)
            else:
                count, remaining = self._check_fallback(client_ip)
        except Exception:
            # Redis error — graceful fallback
            logger.debug("rate_limit.redis_fallback", ip=client_ip)
            count, remaining = self._check_fallback(client_ip)

        if count >= self.limit:
            logger.warning("rate_limit.exceeded", ip=client_ip, count=count)
            return Response(
                content='{"error": "Rate limit exceeded"}',
                status_code=429,
                media_type="application/json",
                headers={
                    "X-RateLimit-Limit": str(self.limit),
                    "X-RateLimit-Remaining": "0",
                    "Retry-After": str(self.window),
                },
            )

        response = await call_next(request)
        response.headers["X-RateLimit-Limit"] = str(self.limit)
        response.headers["X-RateLimit-Remaining"] = str(remaining)

        return response
