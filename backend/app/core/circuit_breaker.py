"""
Circuit Breaker for CNIAP Inter-Service Calls.

Implements the classic Circuit Breaker pattern (Fowler) without external
dependencies, using asyncio primitives for thread-safe state transitions.

States
------
CLOSED  → normal operation, calls pass through.
OPEN    → failure threshold exceeded; calls fail immediately with
          ``CircuitOpenError`` until the reset timeout expires.
HALF_OPEN → single trial call; success → CLOSED, failure → OPEN.

Usage
-----
    from app.core.circuit_breaker import CircuitBreaker, CircuitOpenError

    # Module-level singleton (one breaker per external service)
    zabbix_breaker = CircuitBreaker(
        name="zabbix",
        failure_threshold=5,
        reset_timeout=30.0,
        expected_exception=(httpx.HTTPStatusError, httpx.ConnectError),
    )

    # In your service:
    async def call_zabbix():
        async with zabbix_breaker:
            response = await http_client.post(...)
            ...

    # Or as a decorator:
    @zabbix_breaker.protect
    async def call_zabbix():
        ...
"""

from __future__ import annotations

import asyncio
import time
from enum import Enum
from typing import Type

import structlog

logger = structlog.get_logger("core.circuit_breaker")


class CircuitState(str, Enum):
    CLOSED = "CLOSED"
    OPEN = "OPEN"
    HALF_OPEN = "HALF_OPEN"


class CircuitOpenError(Exception):
    """Raised when a call is rejected because the circuit is OPEN."""

    def __init__(self, name: str, reset_in: float) -> None:
        self.name = name
        self.reset_in = round(reset_in, 1)
        super().__init__(
            f"Circuit '{name}' is OPEN. Retry after {self.reset_in}s."
        )


class CircuitBreaker:
    """Async-safe circuit breaker.

    Parameters
    ----------
    name:
        Human-readable identifier shown in logs / metrics.
    failure_threshold:
        Number of consecutive failures before the circuit opens.
    reset_timeout:
        Seconds to wait in OPEN state before moving to HALF_OPEN.
    expected_exception:
        Exception type(s) counted as failures. Defaults to ``Exception``.
    success_threshold:
        Consecutive successes in HALF_OPEN needed to close the circuit.
    """

    def __init__(
        self,
        name: str,
        failure_threshold: int = 5,
        reset_timeout: float = 30.0,
        expected_exception: Type[BaseException] | tuple[Type[BaseException], ...] = Exception,
        success_threshold: int = 1,
    ) -> None:
        self.name = name
        self.failure_threshold = failure_threshold
        self.reset_timeout = reset_timeout
        self.expected_exception = expected_exception
        self.success_threshold = success_threshold

        self._state = CircuitState.CLOSED
        self._failure_count = 0
        self._success_count = 0
        self._opened_at: float | None = None
        self._lock = asyncio.Lock()

        # Simple counters for observability
        self.total_calls = 0
        self.total_failures = 0
        self.total_rejected = 0

    # ------------------------------------------------------------------
    # State helpers
    # ------------------------------------------------------------------

    @property
    def state(self) -> CircuitState:
        return self._state

    @property
    def is_open(self) -> bool:
        return self._state == CircuitState.OPEN

    def _time_since_open(self) -> float:
        if self._opened_at is None:
            return 0.0
        return time.monotonic() - self._opened_at

    def _reset_in(self) -> float:
        return max(0.0, self.reset_timeout - self._time_since_open())

    # ------------------------------------------------------------------
    # Transitions
    # ------------------------------------------------------------------

    def _to_open(self) -> None:
        prev = self._state
        self._state = CircuitState.OPEN
        self._opened_at = time.monotonic()
        self._failure_count = 0
        self._success_count = 0
        logger.warning(
            "circuit_breaker.opened",
            name=self.name,
            previous_state=prev,
            reset_timeout=self.reset_timeout,
        )

    def _to_half_open(self) -> None:
        self._state = CircuitState.HALF_OPEN
        self._success_count = 0
        logger.info("circuit_breaker.half_open", name=self.name)

    def _to_closed(self) -> None:
        self._state = CircuitState.CLOSED
        self._failure_count = 0
        self._success_count = 0
        self._opened_at = None
        logger.info("circuit_breaker.closed", name=self.name)

    # ------------------------------------------------------------------
    # Core logic
    # ------------------------------------------------------------------

    async def _before_call(self) -> None:
        """Check state and maybe transition OPEN → HALF_OPEN."""
        async with self._lock:
            if self._state == CircuitState.OPEN:
                if self._time_since_open() >= self.reset_timeout:
                    self._to_half_open()
                else:
                    self.total_rejected += 1
                    raise CircuitOpenError(self.name, self._reset_in())

    async def _on_success(self) -> None:
        async with self._lock:
            if self._state == CircuitState.HALF_OPEN:
                self._success_count += 1
                if self._success_count >= self.success_threshold:
                    self._to_closed()
            elif self._state == CircuitState.CLOSED:
                # Reset failure streak on success
                self._failure_count = 0

    async def _on_failure(self) -> None:
        async with self._lock:
            self.total_failures += 1
            if self._state == CircuitState.HALF_OPEN:
                # Trial call failed → reopen
                self._to_open()
            elif self._state == CircuitState.CLOSED:
                self._failure_count += 1
                if self._failure_count >= self.failure_threshold:
                    self._to_open()

    # ------------------------------------------------------------------
    # Context manager interface
    # ------------------------------------------------------------------

    async def __aenter__(self) -> "CircuitBreaker":
        self.total_calls += 1
        await self._before_call()
        return self

    async def __aexit__(
        self,
        exc_type: type | None,
        exc_val: BaseException | None,
        exc_tb: object,
    ) -> bool:
        if exc_type is not None:
            if issubclass(exc_type, self.expected_exception):
                await self._on_failure()
            # Do not suppress the exception
            return False
        await self._on_success()
        return False

    # ------------------------------------------------------------------
    # Decorator interface
    # ------------------------------------------------------------------

    def protect(self, func):  # noqa: ANN001
        """Decorator: wrap an async function with this circuit breaker."""
        import functools

        @functools.wraps(func)
        async def wrapper(*args, **kwargs):
            async with self:
                return await func(*args, **kwargs)

        return wrapper

    # ------------------------------------------------------------------
    # Introspection
    # ------------------------------------------------------------------

    def status(self) -> dict:
        """Return a JSON-serialisable status snapshot."""
        return {
            "name": self.name,
            "state": self._state.value,
            "failure_threshold": self.failure_threshold,
            "current_failures": self._failure_count,
            "reset_timeout": self.reset_timeout,
            "reset_in": self._reset_in() if self.is_open else 0,
            "total_calls": self.total_calls,
            "total_failures": self.total_failures,
            "total_rejected": self.total_rejected,
        }


# ---------------------------------------------------------------------------
# Pre-defined breakers for CNIAP inter-service calls
# ---------------------------------------------------------------------------

import httpx  # noqa: E402 — placed here to avoid circular imports at module load


#: Zabbix API — 5 failures → open for 30 s
zabbix_breaker = CircuitBreaker(
    name="zabbix",
    failure_threshold=5,
    reset_timeout=30.0,
    expected_exception=(httpx.HTTPError, httpx.ConnectError, TimeoutError),
)

#: Rust Engine — 3 failures → open for 20 s (fast-fail for flow telemetry)
rust_engine_breaker = CircuitBreaker(
    name="rust_engine",
    failure_threshold=3,
    reset_timeout=20.0,
    expected_exception=(httpx.HTTPError, httpx.ConnectError, TimeoutError),
)

#: RADIUS CoA pushes — 5 failures → open for 60 s
radius_coa_breaker = CircuitBreaker(
    name="radius_coa",
    failure_threshold=5,
    reset_timeout=60.0,
    expected_exception=(OSError, TimeoutError, ConnectionError),
)

__all__ = [
    "CircuitBreaker",
    "CircuitOpenError",
    "CircuitState",
    "zabbix_breaker",
    "rust_engine_breaker",
    "radius_coa_breaker",
]
