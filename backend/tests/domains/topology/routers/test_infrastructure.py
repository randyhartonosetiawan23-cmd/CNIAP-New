from unittest.mock import AsyncMock, MagicMock

import pytest
from app.api.deps import get_current_user, get_session
from app.domains.identity.models.role_model import Role
from app.domains.identity.models.user_model import AdminRole, AdminUser
from app.main import app
from fastapi import status
from httpx import ASGITransport, AsyncClient


# Mock User
def get_mock_superuser():
    mock_role = MagicMock(spec=Role)
    mock_role.permissions = ["*"]  # Grant all permissions
    # Fix for SQLAlchemy relationship loading or session handling trying to access instance state
    mock_role._sa_instance_state = MagicMock()

    user = AdminUser(
        id=1,
        username="admin",
        email="admin@test.com",
        hashed_password="hash",
        admin_role=AdminRole.SUPER_ADMIN,
        is_active=True,
        is_superuser=True,
        role_obj=mock_role,
    )
    return user


async def get_mock_session():
    mock_session = AsyncMock()
    # Mock database check
    mock_result = MagicMock()
    mock_result.scalar.return_value = "PostgreSQL 15.0, compiled..."
    mock_session.execute.return_value = mock_result
    yield mock_session


@pytest.fixture
def mock_external_services(monkeypatch):
    """Mock database, redis, rabbitmq, etc."""

    # 1. Mock Redis
    # The code imports 'redis.asyncio' inside the function
    # So we patch 'redis.asyncio.Redis'
    mock_redis_client = AsyncMock()
    mock_redis_client.info.return_value = {
        "redis_version": "7.0",
        "uptime_in_seconds": 1234,
        "used_memory_human": "10M",
        "connected_clients": 5,
        "db0": {"keys": 10},
    }

    # Patch module where it is imported. Since it is inside function "import redis.asyncio as redis"
    # We patch sys.modules or use a class mock to intercept.
    # Actually, if we patch 'redis.asyncio.Redis', it works if the test imports it similarly.
    # But here the code does "client = redis.Redis(...)".
    # Let's try patching 'redis.asyncio.Redis' globally.
    mock_redis_cls = MagicMock(return_value=mock_redis_client)
    monkeypatch.setattr("redis.asyncio.Redis", mock_redis_cls)

    # 2. Mock HTTPX for RabbitMQ, Go, Rust
    # Code uses "async with httpx.AsyncClient(...) as client:"

    async def mock_httpx_get(url, *args, **kwargs):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.raise_for_status = MagicMock()

        if "15672/api/overview" in url:
            mock_resp.json.return_value = {
                "rabbitmq_version": "3.12",
                "node": "rabbit@node",
                "object_totals": {"connections": 10, "channels": 20, "queues": 5},
                "queue_totals": {"messages": 100},
            }
        elif "15672/api/queues" in url:
            mock_resp.json.return_value = [
                {"name": "q1", "messages": 10, "consumers": 1, "state": "running"},
            ]
        elif "go_engine" in url:
            mock_resp.json.return_value = {"status": "ok", "version": "1.0.0"}
        elif "rust_engine" in url:
            mock_resp.json.return_value = {"status": "ok", "version": "0.5.0"}
        else:
            mock_resp.json.return_value = {}

        return mock_resp

    mock_httpx_client = MagicMock()
    mock_httpx_client.__aenter__.return_value = mock_httpx_client
    mock_httpx_client.__aexit__.return_value = None
    mock_httpx_client.get = AsyncMock(side_effect=mock_httpx_get)

    # Patch httpx.AsyncClient
    monkeypatch.setattr("httpx.AsyncClient", MagicMock(return_value=mock_httpx_client))

    # 3. Mock Zabbix
    mock_zabbix = MagicMock()
    mock_zabbix.client.health_check = AsyncMock(
        return_value={"connected": True, "version": "6.0"},
    )
    monkeypatch.setattr(
        "app.domains.observability.services.zabbix_service.zabbix_service",
        mock_zabbix,
    )

    # 4. Mock check_database_status specifically since it uses session_scope which is hard to mock via dependency override only
    from app.api.v1.endpoints.infrastructure import ServiceStatus

    async def mock_check_db():
        return ServiceStatus(
            name="PostgreSQL/TimescaleDB",
            status="healthy",
            latency_ms=10.0,
            version="15.0",
            details={},
            last_checked="now",
        )

    monkeypatch.setattr(
        "app.api.v1.endpoints.infrastructure.check_database_status",
        mock_check_db,
    )


@pytest.fixture
async def client_super(mock_external_services):
    """Client authenticated as superuser."""
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_superuser

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client

    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_get_infrastructure_status(client_super):
    response = await client_super.get("/api/v1/infrastructure/status")
    assert response.status_code == status.HTTP_200_OK, response.text
    json_resp = response.json()
    data = json_resp["data"]
    assert data["overall"] == "healthy"
    assert data["services"]["redis"]["status"] == "healthy"
    assert data["services"]["go_engine"]["status"] == "healthy"
    # Basic validation of structure


@pytest.mark.asyncio
async def test_get_redis_info(client_super):
    response = await client_super.get("/api/v1/infrastructure/redis")
    assert response.status_code == status.HTTP_200_OK, response.text
    data = response.json()
    assert data["connected"] is True
    assert data["version"] == "7.0"


@pytest.mark.asyncio
async def test_get_rabbitmq_info(client_super):
    response = await client_super.get("/api/v1/infrastructure/rabbitmq")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data["connected"] is True
    assert len(data["queues"]) > 0


@pytest.mark.asyncio
async def test_get_zabbix_embed_url(client_super):
    response = await client_super.get("/api/v1/infrastructure/embed/zabbix")
    assert response.status_code == status.HTTP_200_OK
    assert "zabbix.php" in response.json()["url"]


@pytest.mark.asyncio
async def test_get_rabbitmq_embed_url(client_super):
    response = await client_super.get("/api/v1/infrastructure/embed/rabbitmq")
    assert response.status_code == status.HTTP_200_OK
    assert "15672" in response.json()["url"]
