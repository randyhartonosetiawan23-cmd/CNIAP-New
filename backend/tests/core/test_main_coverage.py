"""
Unit tests for app/main.py
Targeting health endpoints and lifespan logic for coverage.
"""

from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest
from app.main import app
from httpx import ASGITransport, AsyncClient


@pytest.mark.asyncio
async def test_health_check():
    # Use localhost to satisfy TrustedHostMiddleware
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://localhost",
    ) as ac:
        response = await ac.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["data"]["status"] == "healthy"


@pytest.mark.asyncio
async def test_root():
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://localhost",
    ) as ac:
        response = await ac.get("/")
    assert response.status_code == 200
    assert "Welcome" in response.json()["message"]


@pytest.mark.asyncio
@patch("app.main.verify_internal_api_key")
async def test_engine_health_check_success(mock_verify):
    mock_verify.return_value = True

    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://localhost",
    ) as ac:
        original_get = httpx.AsyncClient.get

        async def mock_get_fn(self, url, *args, **kwargs):
            if "/health/engines" in str(url):
                return await original_get(self, url, *args, **kwargs)
            mock_resp = MagicMock()
            mock_resp.status_code = 200
            mock_resp.json.return_value = {
                "status": "success",
                "data": {"overall": "healthy", "components": {}},
            }
            return mock_resp

        with patch("httpx.AsyncClient.get", new=mock_get_fn):
            from app.core.config import settings

            response = await ac.get(
                "/health/engines",
                headers={"X-API-Key": settings.INTERNAL_API_KEY.get_secret_value()},
            )

    assert response.status_code == 200
    data = response.json()
    assert data["data"]["overall"] == "healthy", str(data)


@pytest.mark.asyncio
@patch("app.main.verify_internal_api_key")
async def test_engine_health_check_degraded(mock_verify):
    mock_verify.return_value = True

    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://localhost",
    ) as ac:
        original_get = httpx.AsyncClient.get

        async def mock_get_fn(self, url, *args, **kwargs):
            if "/health/engines" in str(url):
                return await original_get(self, url, *args, **kwargs)

            mock_resp = MagicMock()
            from app.core.config import settings

            if str(settings.RUST_ENGINE_URL).strip("/") in str(url):
                mock_resp.status_code = 500
                mock_resp.json.return_value = {"error": "internal error"}
            else:
                mock_resp.status_code = 200
                mock_resp.json.return_value = {
                    "status": "success",
                    "data": {"overall": "healthy", "components": {}},
                }
            return mock_resp

        with patch("httpx.AsyncClient.get", new=mock_get_fn):
            from app.core.config import settings

            response = await ac.get(
                "/health/engines",
                headers={"X-API-Key": settings.INTERNAL_API_KEY.get_secret_value()},
            )
    assert response.status_code == 200
    data = response.json()
    assert data["data"]["overall"] == "degraded", str(data)


@pytest.mark.asyncio
async def test_lifespan():
    # Test the lifespan context manager directly
    from app.main import lifespan

    mock_app = MagicMock()

    # We need to patch the broker directly in app.core.taskiq_broker
    with patch("app.core.config.settings.ENVIRONMENT", "production"):
        with patch(
            "app.core.cache.cache.init_cache",
            new_callable=AsyncMock,
        ) as mock_init:
            with patch(
                "app.core.cache.cache.close",
                new_callable=AsyncMock,
            ) as mock_close:
                # Use standard mock instead of AsyncMock for startup/shutdown
                from app.main import broker

                with patch.object(
                    broker,
                    "startup",
                ) as mock_startup:
                    with patch.object(
                        broker,
                        "shutdown",
                    ) as mock_shutdown:
                        async with lifespan(mock_app):
                            pass

    mock_init.assert_called_once()
    mock_startup.assert_called_once()
    mock_shutdown.assert_called_once()
    mock_close.assert_called_once()
