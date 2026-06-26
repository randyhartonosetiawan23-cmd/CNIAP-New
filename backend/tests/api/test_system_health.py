from typing import TYPE_CHECKING

import pytest
from app.core.config import settings

if TYPE_CHECKING:
    from httpx import AsyncClient


@pytest.mark.asyncio
async def test_root_endpoint(async_client: AsyncClient):
    """Test the root endpoint (/)."""
    resp = await async_client.get("/")
    assert resp.status_code == 200
    assert "Welcome" in resp.json()["data"]["message"]


@pytest.mark.asyncio
async def test_deep_health_check_unauthorized(async_client: AsyncClient):
    """Test deep health check without internal API key."""
    resp = await async_client.get("/health/deep")
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_deep_health_check_authorized(async_client: AsyncClient):
    """Test deep health check with internal API key.
    Mocks dependencies to ensure it passes in different environments.
    """
    headers = {"X-API-Key": settings.INTERNAL_API_KEY.get_secret_value()}

    # We use the existing aiosmtplib mock from conftest and other startup mocks.
    # The deep health check calls check_database_connection and cache.redis.ping.
    # conftest.py already mocks init_cache and check_database_connection.

    resp = await async_client.get("/health/deep", headers=headers)
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert "overall" in data
    assert "dependencies" in data
    assert "database" in data["dependencies"]
    assert "redis" in data["dependencies"]


@pytest.mark.asyncio
async def test_deep_health_check_db_failure(async_client: AsyncClient):
    """Test deep health check when DB connection fails."""
    from unittest.mock import patch

    headers = {"X-API-Key": settings.INTERNAL_API_KEY.get_secret_value()}

    with patch("app.db.session.check_database_connection", return_value=False):
        resp = await async_client.get("/health/deep", headers=headers)
        assert resp.status_code == 200
        data = resp.json()["data"]
        assert data["dependencies"]["database"]["status"] == "unhealthy"
        assert data["overall"] == "unhealthy"


@pytest.mark.asyncio
async def test_deep_health_check_redis_failure(async_client: AsyncClient):
    """Test deep health check when Redis ping fails."""
    from unittest.mock import AsyncMock, patch

    headers = {"X-API-Key": settings.INTERNAL_API_KEY.get_secret_value()}

    from app.core.cache import cache

    with patch.object(cache, "redis", new_callable=AsyncMock) as mock_redis:
        mock_redis.ping.side_effect = Exception("Redis Down")
        resp = await async_client.get("/health/deep", headers=headers)
        assert resp.status_code == 200
        data = resp.json()["data"]
        assert data["dependencies"]["redis"]["status"] == "error"
        assert "Redis Down" in data["dependencies"]["redis"]["error"]


@pytest.mark.asyncio
async def test_deep_health_check_engine_failure(async_client: AsyncClient):
    """Test deep health check when external engines are unavailable."""
    import respx
    from httpx import Response

    headers = {"X-API-Key": settings.INTERNAL_API_KEY.get_secret_value()}

    with respx.mock:
        respx.get(f"{settings.GO_ENGINE_URL}/health").mock(return_value=Response(500))
        respx.get(f"{settings.RUST_ENGINE_URL}/health").mock(return_value=Response(404))

        resp = await async_client.get("/health/deep", headers=headers)
        assert resp.status_code == 200
        data = resp.json()["data"]
        assert data["dependencies"]["go_engine"]["status"] == "unhealthy"
        assert data["dependencies"]["rust_engine"]["status"] == "unhealthy"
