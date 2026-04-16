"""
Infrastructure Status API - CNIAP Enterprise v2.3.0
[DOMAIN] Systems Infrastructure
[LAYER] API Controller
[STATUS] Standardized (2026-01-25)

Purpose: Provide unified 'Single Pane of Glass' view of all backend infrastructure.
"""

from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any
from app.api.deps import CurrentUserDep

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from structlog import get_logger

from app.core.responses import StandardJSONResponse
from app.domains.identity.models.auth_types_model import Permission


logger = get_logger("api.infrastructure")

router = APIRouter(prefix="/infrastructure", tags=["Infrastructure"])


# ==============================================================================
# SCHEMAS
# ==============================================================================


class ServiceStatus(BaseModel):
    """Individual service health status."""

    name: str
    status: str = Field(description="healthy, degraded, unhealthy, unknown")
    latency_ms: float | None = None
    version: str | None = None
    details: dict[str, Any] = Field(default_factory=dict)
    last_checked: str


class InfrastructureOverview(BaseModel):
    """Complete infrastructure status overview."""

    overall: str = Field(description="healthy, degraded, unhealthy")
    services: dict[str, ServiceStatus]
    timestamp: str
    total_healthy: int
    total_services: int


class RedisInfo(BaseModel):
    """Redis server information."""

    connected: bool
    version: str | None = None
    uptime_seconds: int | None = None
    used_memory_human: str | None = None
    connected_clients: int | None = None
    total_keys: int | None = None
    hit_rate_percent: float | None = None


class RabbitMQInfo(BaseModel):
    """RabbitMQ server information."""

    connected: bool
    version: str | None = None
    node: str | None = None
    queues: list[dict[str, Any]] = []
    connections: int | None = None
    channels: int | None = None
    messages_total: int | None = None


# ==============================================================================
# HELPER FUNCTIONS
# ==============================================================================


def require_permission(permission: str) -> Any:
    """Check if current user has required permission."""

    async def _check(current_user: CurrentUserDep) -> None:
        # Super admin always has access
        if "*" in current_user.role_obj.permissions:
            return

        if permission not in current_user.role_obj.permissions:
            logger.warning(
                "infrastructure.access_denied",
                user=current_user.username,
                permission=permission,
            )
            raise HTTPException(
                status_code=403,
                detail=f"Permission denied: {permission}",
            )

    return Depends(_check)


async def check_redis_status() -> ServiceStatus:
    """Check Redis connectivity and stats."""
    import redis.asyncio as redis

    from app.core.config import settings

    start = datetime.now(UTC)
    try:
        client = redis.Redis(
            host=settings.REDIS_HOST,
            port=settings.REDIS_PORT,
            password=(
                settings.REDIS_PASSWORD.get_secret_value()
                if settings.REDIS_PASSWORD
                else None
            ),
            decode_responses=True,
        )
        info = await client.info()
        await client.close()

        latency = (datetime.now(UTC) - start).total_seconds() * 1000

        return ServiceStatus(
            name="Redis",
            status="healthy",
            latency_ms=round(latency, 2),
            version=info.get("redis_version"),
            details={
                "uptime_seconds": info.get("uptime_in_seconds"),
                "used_memory_human": info.get("used_memory_human"),
                "connected_clients": info.get("connected_clients"),
                "total_keys": sum(
                    int(v.get("keys", 0))
                    for k, v in info.items()
                    if k.startswith("db") and isinstance(v, dict)
                ),
            },
            last_checked=datetime.now(UTC).isoformat(),
        )
    except Exception as e:
        return ServiceStatus(
            name="Redis",
            status="unhealthy",
            details={"error": str(e)},
            last_checked=datetime.now(UTC).isoformat(),
        )


async def check_rabbitmq_status() -> ServiceStatus:
    """Check RabbitMQ connectivity."""
    import httpx

    from app.core.config import settings

    start = datetime.now(UTC)
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            # RabbitMQ Management API
            auth = (settings.RABBITMQ_USER, settings.RABBITMQ_PASS)
            resp = await client.get(
                f"http://{settings.RABBITMQ_HOST}:15672/api/overview",
                auth=auth,
            )
            resp.raise_for_status()
            data = resp.json()

        latency = (datetime.now(UTC) - start).total_seconds() * 1000

        return ServiceStatus(
            name="RabbitMQ",
            status="healthy",
            latency_ms=round(latency, 2),
            version=data.get("rabbitmq_version"),
            details={
                "node": data.get("node"),
                "connections": data.get("object_totals", {}).get("connections", 0),
                "channels": data.get("object_totals", {}).get("channels", 0),
                "queues": data.get("object_totals", {}).get("queues", 0),
                "messages": data.get("queue_totals", {}).get("messages", 0),
            },
            last_checked=datetime.now(UTC).isoformat(),
        )
    except Exception as e:
        return ServiceStatus(
            name="RabbitMQ",
            status="unhealthy",
            details={"error": str(e)},
            last_checked=datetime.now(UTC).isoformat(),
        )


async def check_database_status() -> ServiceStatus:
    """Check PostgreSQL/TimescaleDB connectivity."""
    from sqlalchemy import text

    from app.db.session import session_scope

    start = datetime.now(UTC)
    try:
        async with session_scope() as session:
            result = await session.execute(text("SELECT version()"))
            version = result.scalar()

        latency = (datetime.now(UTC) - start).total_seconds() * 1000

        return ServiceStatus(
            name="PostgreSQL/TimescaleDB",
            status="healthy",
            latency_ms=round(latency, 2),
            version=version.split(",")[0] if version else None,
            details={},
            last_checked=datetime.now(UTC).isoformat(),
        )
    except Exception as e:
        return ServiceStatus(
            name="PostgreSQL/TimescaleDB",
            status="unhealthy",
            details={"error": str(e)},
            last_checked=datetime.now(UTC).isoformat(),
        )


async def check_go_engine_status() -> ServiceStatus:
    """Check Go Engine health."""
    import httpx

    from app.core.config import settings

    start = datetime.now(UTC)
    try:
        api_key = (
            settings.INTERNAL_API_KEY.get_secret_value()
            if settings.INTERNAL_API_KEY
            else ""
        )
        headers = {"X-API-Key": api_key} if api_key else {}
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get("http://go_engine:8091/health", headers=headers)
            resp.raise_for_status()
            data = resp.json()

        latency = (datetime.now(UTC) - start).total_seconds() * 1000

        return ServiceStatus(
            name="Go Engine",
            status="healthy"
            if data.get("status") in ("ok", "running", "healthy")
            else "degraded",
            latency_ms=round(latency, 2),
            version=data.get("version"),
            details=data,
            last_checked=datetime.now(UTC).isoformat(),
        )
    except Exception as e:
        return ServiceStatus(
            name="Go Engine",
            status="unhealthy",
            details={"error": str(e)},
            last_checked=datetime.now(UTC).isoformat(),
        )


async def check_rust_engine_status() -> ServiceStatus:
    """Check Rust Engine health."""
    import httpx

    from app.core.config import settings

    start = datetime.now(UTC)
    try:
        api_key = (
            settings.INTERNAL_API_KEY.get_secret_value()
            if settings.INTERNAL_API_KEY
            else ""
        )
        headers = {"X-API-Key": api_key} if api_key else {}
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get("http://rust_engine:8090/health", headers=headers)
            resp.raise_for_status()
            data = resp.json()

        latency = (datetime.now(UTC) - start).total_seconds() * 1000

        return ServiceStatus(
            name="Rust Engine",
            status="healthy"
            if data.get("status") in ("ok", "running", "healthy")
            else "degraded",
            latency_ms=round(latency, 2),
            version=data.get("version"),
            details=data,
            last_checked=datetime.now(UTC).isoformat(),
        )
    except Exception as e:
        return ServiceStatus(
            name="Rust Engine",
            status="unhealthy",
            details={"error": str(e)},
            last_checked=datetime.now(UTC).isoformat(),
        )


async def check_zabbix_status() -> ServiceStatus:
    """Check Zabbix API health."""
    from app.domains.observability.services.zabbix_service import zabbix_service

    start = datetime.now(UTC)
    try:
        result = await zabbix_service.client.health_check()
        latency = (datetime.now(UTC) - start).total_seconds() * 1000

        return ServiceStatus(
            name="Zabbix",
            status="healthy" if result.get("connected") else "unhealthy",
            latency_ms=round(latency, 2),
            version=result.get("version"),
            details=result,
            last_checked=datetime.now(UTC).isoformat(),
        )
    except Exception as e:
        return ServiceStatus(
            name="Zabbix",
            status="unhealthy",
            details={"error": str(e)},
            last_checked=datetime.now(UTC).isoformat(),
        )


# ==============================================================================
# ENDPOINTS
# ==============================================================================


@router.get("/status")
async def get_infrastructure_status(
    current_user: CurrentUserDep,
    _: None = require_permission(Permission.INFRA_READ.value),
) -> StandardJSONResponse:
    """
    Get unified status of all infrastructure services.

    [SECURITY] Requires infra:read permission.
    [AUDIT] Access is logged.
    """
    logger.info("infrastructure.status.request", user=current_user.username)

    # Check all services in parallel
    import asyncio

    results = await asyncio.gather(
        check_database_status(),
        check_redis_status(),
        check_rabbitmq_status(),
        check_go_engine_status(),
        check_rust_engine_status(),
        check_zabbix_status(),
        return_exceptions=True,
    )

    services: dict[str, ServiceStatus] = {}
    for result in results:
        if isinstance(result, ServiceStatus):
            key = result.name.lower().replace("/", "_").replace(" ", "_")
            services[key] = result
        elif isinstance(result, Exception):
            logger.error("infrastructure.check.failed", error=str(result))

    # Calculate overall status
    healthy_count = sum(1 for s in services.values() if s.status == "healthy")
    total = len(services)

    if healthy_count == total:
        overall = "healthy"
    elif healthy_count >= total // 2:
        overall = "degraded"
    else:
        overall = "unhealthy"

    data = InfrastructureOverview(
        overall=overall,
        services=services,
        timestamp=datetime.now(UTC).isoformat(),
        total_healthy=healthy_count,
        total_services=total,
    )
    return StandardJSONResponse(content=data.model_dump())


@router.get("/redis")
async def get_redis_info(
    current_user: CurrentUserDep,
    _: None = require_permission(Permission.INFRA_READ.value),
) -> StandardJSONResponse:
    """
    Get detailed Redis server information.

    [SECURITY] Requires infra:read permission.
    """
    import redis.asyncio as redis

    from app.core.config import settings

    logger.info("infrastructure.redis.info", user=current_user.username)

    try:
        client = redis.Redis(
            host=settings.REDIS_HOST,
            port=settings.REDIS_PORT,
            password=(
                settings.REDIS_PASSWORD.get_secret_value()
                if settings.REDIS_PASSWORD
                else None
            ),
            decode_responses=True,
        )
        info = await client.info()
        await client.close()

        # Calculate hit rate
        hits = info.get("keyspace_hits", 0)
        misses = info.get("keyspace_misses", 0)
        hit_rate = (hits / (hits + misses) * 100) if (hits + misses) > 0 else 0

        return RedisInfo(
            connected=True,
            version=info.get("redis_version"),
            uptime_seconds=info.get("uptime_in_seconds"),
            used_memory_human=info.get("used_memory_human"),
            connected_clients=info.get("connected_clients"),
            total_keys=sum(
                int(v.get("keys", 0))
                for k, v in info.items()
                if k.startswith("db") and isinstance(v, dict)
            ),
            hit_rate_percent=round(hit_rate, 2),
        ).model_dump()
    except Exception as e:
        logger.exception("infrastructure.redis.error", error=str(e))
        return RedisInfo(connected=False).model_dump()


@router.get("/rabbitmq")
async def get_rabbitmq_info(
    current_user: CurrentUserDep,
    _: None = require_permission(Permission.INFRA_READ.value),
) -> StandardJSONResponse:
    """
    Get detailed RabbitMQ server information.

    [SECURITY] Requires infra:read permission.
    """
    import httpx

    from app.core.config import settings

    logger.info("infrastructure.rabbitmq.info", user=current_user.username)

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            auth = (settings.RABBITMQ_USER, settings.RABBITMQ_PASS)

            # Get overview
            overview_resp = await client.get(
                f"http://{settings.RABBITMQ_HOST}:15672/api/overview",
                auth=auth,
            )
            overview_resp.raise_for_status()
            overview = overview_resp.json()

            # Get queues
            queues_resp = await client.get(
                f"http://{settings.RABBITMQ_HOST}:15672/api/queues",
                auth=auth,
            )
            queues_resp.raise_for_status()
            queues = queues_resp.json()

        return RabbitMQInfo(
            connected=True,
            version=overview.get("rabbitmq_version"),
            node=overview.get("node"),
            queues=[
                {
                    "name": q.get("name"),
                    "messages": q.get("messages", 0),
                    "consumers": q.get("consumers", 0),
                    "state": q.get("state"),
                }
                for q in queues[:20]  # Limit to 20 queues
            ],
            connections=overview.get("object_totals", {}).get("connections", 0),
            channels=overview.get("object_totals", {}).get("channels", 0),
            messages_total=overview.get("queue_totals", {}).get("messages", 0),
        ).model_dump()
    except Exception as e:
        logger.exception("infrastructure.rabbitmq.error", error=str(e))
        return RabbitMQInfo(connected=False).model_dump()


@router.get("/embed/zabbix")
async def get_zabbix_embed_url(
    current_user: CurrentUserDep,
    _: None = require_permission(Permission.MONITORING_EMBED.value),
) -> dict[str, Any]:
    """
    Get authenticated Zabbix embed URL for iframe integration.

    [SECURITY] Requires monitoring:embed permission (SUPER_ADMIN only by default).
    [AUDIT] Critical permission - access is logged.
    """
    from app.core.config import settings

    logger.warning(
        "infrastructure.zabbix.embed_access",
        user=current_user.username,
        action="embed_request",
    )

    # Build Zabbix URL with kiosk mode
    base_url = settings.ZABBIX_URL or "http://zabbix-web:8080"
    # Remove api path if present
    if "/api" in base_url:
        base_url = base_url.split("/api")[0]

    return {
        "url": f"{base_url}/zabbix.php?action=dashboard.view&kiosk=1",
        "type": "iframe",
        "warning": "External system - changes affect production monitoring",
        "valid_until": (
            datetime.now(UTC).timestamp() + 3600
        ),  # 1 hour validity conceptually
    }


@router.get("/embed/rabbitmq")
async def get_rabbitmq_embed_url(
    current_user: CurrentUserDep,
    _: None = require_permission(Permission.INFRA_EMBED.value),
) -> dict[str, Any]:
    """
    Get RabbitMQ Management embed URL.

    [SECURITY] Requires infra:embed permission (SUPER_ADMIN only by default).
    [AUDIT] Critical permission - access is logged.
    """
    from app.core.config import settings

    logger.warning(
        "infrastructure.rabbitmq.embed_access",
        user=current_user.username,
        action="embed_request",
    )

    return {
        "url": f"http://{settings.RABBITMQ_HOST}:15672/",
        "type": "popup",  # Recommend popup instead of iframe due to auth
        "credentials": {
            "username": settings.RABBITMQ_USER,
            # Password intentionally NOT exposed - user must know it
        },
        "warning": "External system - changes affect message broker",
    }
