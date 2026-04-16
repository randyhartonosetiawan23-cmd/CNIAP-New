from unittest.mock import AsyncMock

import pytest
from app.api.deps import get_current_user, get_session
from app.domains.identity.models.role_model import Role
from app.domains.identity.models.user_model import AdminRole, AdminUser
from app.main import app
from fastapi import status
from httpx import ASGITransport, AsyncClient


# Mock User
def get_mock_superuser():
    mock_role = AsyncMock(spec=Role)
    mock_role.permissions = ["*"]
    mock_role._sa_instance_state = AsyncMock()

    user = AdminUser(
        id=1,
        username="admin",
        email="admin@test.com",
        admin_role=AdminRole.SUPER_ADMIN,
        is_active=True,
        is_superuser=True,
        role_obj=mock_role,
    )
    return user


async def get_mock_session():
    mock_session = AsyncMock()
    yield mock_session


@pytest.fixture
async def client_settings():
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_superuser

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client

    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_get_privacy_settings(client_settings):
    response = await client_settings.get("/api/v1/settings/privacy")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert "retention_days" in data
    assert "retention_enabled" in data


@pytest.mark.asyncio
async def test_get_retention_options(client_settings):
    response = await client_settings.get("/api/v1/settings/privacy/options")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert isinstance(data, list)
    assert len(data) > 0
    assert data[0]["label"] == "Permanent"


@pytest.mark.asyncio
async def test_update_privacy_settings(client_settings):
    response = await client_settings.put(
        "/api/v1/settings/privacy",
        json={
            "retention_enabled": True,
            "retention_days": 30,
        },
    )
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data["retention_enabled"] is True
    assert data["retention_days"] == 30

    # Test partial update (other fields keep defaults)
    response = await client_settings.put(
        "/api/v1/settings/privacy",
        json={
            "retention_days": 60,
        },
    )
    assert response.json()["retention_days"] == 60
