from unittest.mock import AsyncMock, MagicMock, PropertyMock

import pytest
from app.api.deps import get_session
from app.core.config import settings
from app.main import app
from fastapi import status
from httpx import ASGITransport, AsyncClient


async def get_mock_session():
    mock_session = AsyncMock()
    # Mock execute().scalar() for count
    mock_result = MagicMock()
    mock_result.scalar.return_value = 10  # 10 active assets
    mock_session.execute.return_value = mock_result
    yield mock_session


@pytest.fixture
def mock_external_services(monkeypatch):
    from app.api.v1.endpoints import public

    # Mock GeoIP Service
    mock_geoip = MagicMock()
    # Property mock for is_enabled
    type(mock_geoip).is_enabled = PropertyMock(return_value=True)
    monkeypatch.setattr(public, "geoip_service", mock_geoip)

    # Mock Reasoning Engine
    mock_reasoning = MagicMock()
    mock_reasoning.is_active.return_value = True
    monkeypatch.setattr(public, "reasoning_engine", mock_reasoning)


@pytest.fixture
async def client_public(mock_external_services):
    app.dependency_overrides[get_session] = get_mock_session
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_get_public_telemetry(client_public):
    response = await client_public.get("/api/v1/public/telemetry")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data["active_assets"] == 10
    assert data["geo_routing"] == "Enabled"
    assert data["threat_defense"] == "Active"

    # Check core uplink value matches settings
    assert data["core_uplink"] == settings.CORE_UPLINK_CAPACITY
