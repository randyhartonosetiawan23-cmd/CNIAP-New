"""
Policy Rate Limiting Service.

Implements rate limiting for policy evaluations to prevent:
- DoS attacks via excessive evaluation requests
- Resource exhaustion from automated systems
- Abuse of the policy evaluation API

Algorithms:
- Token Bucket for burst tolerance
- Sliding Window for smooth limiting

Standards:
- OWASP API4:2019 - Lack of Resources & Rate Limiting
"""

import asyncio
import time
from typing import Any

from structlog import get_logger

from app.core.cache import cache

logger = get_logger("policy.rate_limiter")


# ==============================================================================
# CONFIGURATION
# ==============================================================================

# Default limits
DEFAULT_REQUESTS_PER_SECOND = 100  # Requests per second per client
DEFAULT_BURST_SIZE = 200  # Maximum burst allowed
DEFAULT_WINDOW_SIZE = 60  # Window size in seconds for sliding window

# Redis key prefix
RATE_LIMIT_PREFIX = "policy:ratelimit:"


# ==============================================================================
# TOKEN BUCKET RATE LIMITER
# ==============================================================================


class TokenBucketRateLimiter:
    """
    In-memory Token Bucket rate limiter.

    Good for:
    - Single-instance deployments
    - Low-latency requirements
    - Testing environments
    """

    def __init__(
        self,
        rate: float = DEFAULT_REQUESTS_PER_SECOND,
        capacity: int = DEFAULT_BURST_SIZE,
    ):
        self.rate = rate  # Tokens per second
        self.capacity = capacity
        self._buckets: dict[str, dict[str, Any]] = {}
        self._lock = asyncio.Lock()

    async def is_allowed(self, client_id: str) -> tuple[bool, dict[str, Any]]:
        """
        Check if request is allowed for client.

        Args:
            client_id: Unique client identifier (IP, user_id, etc.)

        Returns:
            Tuple of (is_allowed, metadata)
        """
        async with self._lock:
            now = time.time()
            if client_id not in self._buckets:
                self._buckets[client_id] = {
                    "tokens": self.capacity,
                    "last_update": now,
                }
            bucket = self._buckets[client_id]

            # Refill tokens based on time elapsed
            elapsed = now - bucket["last_update"]
            refill = elapsed * self.rate
            bucket["tokens"] = min(self.capacity, bucket["tokens"] + refill)
            bucket["last_update"] = now

            # Check if we have a token
            if bucket["tokens"] >= 1:
                bucket["tokens"] -= 1
                return True, {
                    "remaining": int(bucket["tokens"]),
                    "reset_after": (self.capacity - bucket["tokens"]) / self.rate,
                }
            else:
                return False, {
                    "remaining": 0,
                    "reset_after": (1 - bucket["tokens"]) / self.rate,
                    "retry_after": (1 - bucket["tokens"]) / self.rate,
                }


# ==============================================================================
# REDIS SLIDING WINDOW RATE LIMITER
# ==============================================================================


class RedisSlidingWindowRateLimiter:
    """
    Redis-backed Sliding Window rate limiter.

    Good for:
    - Multi-instance deployments
    - Distributed systems
    - Production environments
    """

    def __init__(
        self,
        limit: int = DEFAULT_REQUESTS_PER_SECOND * DEFAULT_WINDOW_SIZE,
        window_size: int = DEFAULT_WINDOW_SIZE,
    ):
        self.limit = limit  # Max requests per window
        self.window_size = window_size  # Window in seconds

    async def is_allowed(self, client_id: str) -> tuple[bool, dict[str, Any]]:
        """
        Check if request is allowed using sliding window.

        Uses Redis sorted sets for efficient window management.
        """
        key = f"{RATE_LIMIT_PREFIX}{client_id}"
        now = time.time()
        now - self.window_size

        try:
            # Multi-step Redis operation
            # 1. Remove old entries
            # 2. Add current request
            # 3. Count requests in window
            # 4. Set TTL

            # Simplified implementation using cache
            # In production, use a proper Redis Lua script for atomicity

            # Get current count (simplified - real impl would use sorted sets)
            current_data: dict[str, Any] | None = await cache.get(key)

            if current_data is None:
                current_data = {"count": 0, "window_start": now}

            # Check if window expired
            if now - current_data.get("window_start", now) > self.window_size:
                current_data = {"count": 0, "window_start": now}

            count = current_data.get("count", 0)

            if count < self.limit:
                # Allow and increment
                current_data["count"] = count + 1
                await cache.set(key, current_data, ttl=self.window_size)

                remaining = self.limit - current_data["count"]
                return True, {
                    "remaining": remaining,
                    "limit": self.limit,
                    "window": self.window_size,
                }
            else:
                # Deny
                reset_after = self.window_size - (
                    now - current_data.get("window_start", now)
                )
                return False, {
                    "remaining": 0,
                    "limit": self.limit,
                    "retry_after": max(0, reset_after),
                }

        except Exception as e:
            # On Redis error, allow the request (fail open)
            logger.warning(
                "policy.rate_limiter.redis_error",
                error=str(e),
                client_id=client_id,
            )
            return True, {"error": "rate_limiter_unavailable"}


# ==============================================================================
# RATE LIMITER FACTORY
# ==============================================================================


class PolicyRateLimiter:
    """
    Factory for rate limiters with fallback logic.

    Uses Redis in production, falls back to in-memory for development.
    """

    _instance: "PolicyRateLimiter | None" = None
    _memory_limiter: TokenBucketRateLimiter
    _redis_limiter: RedisSlidingWindowRateLimiter

    def __new__(cls) -> "PolicyRateLimiter":
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._memory_limiter = TokenBucketRateLimiter()
            cls._instance._redis_limiter = RedisSlidingWindowRateLimiter()
        return cls._instance

    async def check(
        self,
        client_id: str,
        use_redis: bool = True,
    ) -> tuple[bool, dict[str, Any]]:
        """
        Check rate limit for client.

        Args:
            client_id: Client identifier
            use_redis: Whether to use Redis (production) or memory (dev)

        Returns:
            Tuple of (is_allowed, metadata)
        """
        if use_redis:
            try:
                return await self._redis_limiter.is_allowed(client_id)
            except Exception:
                # Fallback to memory
                return await self._memory_limiter.is_allowed(client_id)
        else:
            return await self._memory_limiter.is_allowed(client_id)

    async def is_allowed(self, client_id: str) -> bool:
        """Simple check returning boolean only."""
        allowed, _ = await self.check(client_id)
        return allowed


# Singleton instance
policy_rate_limiter = PolicyRateLimiter()
