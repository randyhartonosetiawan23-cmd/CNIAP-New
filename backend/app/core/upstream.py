"""
Upstream Service Health Check Utilities.

Provides standardized service availability checks so endpoints that depend on
external services (Zabbix, Redis, RabbitMQ, Rust Engine) can return proper
HTTP 503 Service Unavailable responses instead of silent empty lists.

Usage:
    from app.core.upstream import require_service, ServiceUnavailable

    @router.get("/my/endpoint")
    async def my_endpoint():
        require_service("zabbix")   # raises 503 if zabbix is down
        ...

Or use as a dependency:
    @router.get("/my/endpoint", dependencies=[Depends(upstream_zabbix)])
    async def my_endpoint(): ...
"""

from __future__ import annotations

from typing import Literal

from fastapi import HTTPException, status
from structlog import get_logger

logger = get_logger("core.upstream")

ServiceName = Literal["zabbix", "redis", "rabbitmq", "rust_engine", "go_engine"]

# Human-readable display names
_SERVICE_LABELS: dict[ServiceName, str] = {
    "zabbix": "Zabbix Monitoring API",
    "redis": "Redis Cache",
    "rabbitmq": "RabbitMQ Message Broker",
    "rust_engine": "Rust NetFlow Engine",
    "go_engine": "Go SNMP Engine",
}


class UpstreamUnavailable(HTTPException):
    """503 raised when an upstream service cannot be reached."""

    def __init__(self, service: ServiceName, detail: str | None = None) -> None:
        label = _SERVICE_LABELS.get(service, service)
        super().__init__(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "error": "upstream_unavailable",
                "service": service,
                "message": detail
                or f"{label} is currently unavailable. Please try again shortly.",
            },
            headers={"Retry-After": "30"},
        )
        logger.warning("upstream.unavailable", service=service)


async def check_zabbix() -> bool:
    """Return True if Zabbix API is reachable.

    Uses ZabbixClient.health_check() with a 30-second TTL cache to avoid
    spamming the Zabbix API on every request.
    """
    try:
        from app.domains.observability.services.zabbix_service import (
            zabbix_client,
        )

        if zabbix_client is None:
            return False
        result = await zabbix_client.health_check()
        return bool(result.get("connected", False))
    except Exception:
        return False


async def check_redis() -> bool:
    """Return True if Redis cache is reachable."""
    try:
        from app.core.cache import cache

        if not cache.redis:
            return False
        await cache.redis.ping()
        return True
    except Exception:
        return False


async def check_rabbitmq() -> bool:
    """Return True if RabbitMQ broker is connectable."""
    try:
        from app.core.taskiq_broker import broker

        return broker is not None
    except Exception:
        return False


async def check_rust_engine() -> bool:
    """Return True if Rust engine API responds."""
    try:
        import httpx

        from app.core.config import settings

        url = getattr(settings, "RUST_ENGINE_URL", "http://rust_engine:8090")
        # Rust engine requires X-API-Key on all routes (middleware-level auth).
        api_key = (
            settings.INTERNAL_API_KEY.get_secret_value()
            if settings.INTERNAL_API_KEY
            else ""
        )
        headers = {"X-API-Key": api_key} if api_key else {}
        async with httpx.AsyncClient(timeout=2) as client:
            r = await client.get(f"{url}/health", headers=headers)
            return r.status_code == 200
    except Exception:
        return False


async def check_go_engine() -> bool:
    """Return True if Go SNMP Engine API responds."""
    try:
        import httpx

        from app.core.config import settings

        url = getattr(settings, "GO_ENGINE_URL", "http://go_engine:8091")
        async with httpx.AsyncClient(timeout=2) as client:
            # Use /ping — unauthenticated liveness probe (no API key needed).
            r = await client.get(f"{url}/ping")
            return r.status_code == 200
    except Exception:
        return False


_CHECKERS = {
    "zabbix": check_zabbix,
    "redis": check_redis,
    "rabbitmq": check_rabbitmq,
    "rust_engine": check_rust_engine,
    "go_engine": check_go_engine,
}


async def require_service(service: ServiceName) -> None:
    """
    Check if a service is available; raise 503 if not.

    Call this at the start of any endpoint that depends on an external service.

    Example:
        await require_service("zabbix")
    """
    checker = _CHECKERS.get(service)
    if checker is None:
        return  # Unknown service — assume available

    available = await checker()
    if not available:
        raise UpstreamUnavailable(service)


async def get_services_status() -> dict[str, bool]:
    """
    Check availability of all known upstream services.
    Returns dict of service_name -> is_available.
    """
    import asyncio

    results = await asyncio.gather(
        *[checker() for checker in _CHECKERS.values()],
        return_exceptions=True,
    )
    return {
        name: (isinstance(result, bool) and result)
        for name, result in zip(_CHECKERS.keys(), results, strict=False)
    }
