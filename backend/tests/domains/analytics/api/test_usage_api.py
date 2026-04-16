from unittest.mock import AsyncMock, MagicMock

import pytest
from app.api.deps import get_current_user, get_session
from app.domains.identity.models.user_model import AdminUser
from app.main import app
from fastapi import status
from httpx import ASGITransport, AsyncClient
from pydantic import BaseModel


class UsageSummary(BaseModel):
    total_download: int = 100
    total_upload: int = 50
    total_time: int = 3600
    # Add other fields if required by return model dump, assuming Pydantic model returned by service


# Mock User
def get_mock_user():
    user = MagicMock(spec=AdminUser)
    return user


async def get_mock_session():
    mock_session = AsyncMock()
    yield mock_session


@pytest.fixture
def mock_radius_service(monkeypatch):
    from app.domains.radius.services.radius_service import radius_service

    mock_data = MagicMock()
    mock_data.model_dump.return_value = {
        "total_download": 100,
        "total_upload": 50,
        "data_points": [],
    }

    monkeypatch.setattr(
        radius_service,
        "get_user_usage_timeseries",
        AsyncMock(return_value=mock_data),
    )
    return radius_service


@pytest.fixture
async def client_usage(mock_radius_service):
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_user
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_get_user_usage_history(client_usage):
    response = await client_usage.get("/api/v1/usage/history/john_doe")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data["status"] == "success"
    assert data["data"]["total_download"] == 100
