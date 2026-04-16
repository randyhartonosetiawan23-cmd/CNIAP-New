from unittest.mock import AsyncMock, MagicMock

import pytest
from app.api.deps import get_current_user, get_session
from app.domains.identity.models.user_model import AdminRole, AdminUser
from app.main import app
from fastapi import status
from httpx import ASGITransport, AsyncClient


# Mock User
def get_mock_user():
    user = AdminUser(
        id=1,
        username="test_admin",
        email="admin@test.com",
        hashed_password="hash",
        admin_role=AdminRole.SUPER_ADMIN,
        is_active=True,
        is_superuser=True,
    )
    return user


async def get_mock_session():
    mock_session = AsyncMock()
    yield mock_session


@pytest.fixture
def mock_export_service(monkeypatch):
    """Mock export_service."""
    mock = MagicMock()
    mock.export_radius_users = AsyncMock(return_value="id,username\n1,user1")
    mock.export_sessions = AsyncMock(
        return_value="id,username,acctstarttime\n1,user1,now",
    )
    mock.export_vouchers = AsyncMock(return_value="code,status\n123,GENERATED")
    mock.export_nas_devices = AsyncMock(return_value="id,nasname,ip\n1,nas1,1.2.3.4")

    import app.api.v1.endpoints.export as export_module

    monkeypatch.setattr(export_module, "export_service", mock)
    monkeypatch.setattr(
        "app.domains.analytics.services.export_service.export_service",
        mock,
    )
    return mock


@pytest.fixture
async def client_export(mock_export_service):
    """Client authenticated as admin."""
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_user

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client

    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_export_users_csv(client_export):
    response = await client_export.get("/api/v1/export/users?format=csv")
    assert response.status_code == status.HTTP_200_OK
    assert response.headers["content-type"] == "text/csv; charset=utf-8"
    assert "radius_users" in response.headers["content-disposition"]
    assert "user1" in response.text


@pytest.mark.asyncio
async def test_export_users_xlsx(client_export, mock_export_service):
    mock_export_service.export_radius_users.return_value = b"fake-excel-content"
    response = await client_export.get("/api/v1/export/users?format=xlsx")
    assert response.status_code == status.HTTP_200_OK
    assert "sheet" in response.headers["content-type"]
    assert response.content == b"fake-excel-content"


@pytest.mark.asyncio
async def test_export_sessions(client_export):
    response = await client_export.get("/api/v1/export/sessions?active_only=true")
    assert response.status_code == status.HTTP_200_OK
    assert "sessions_active" in response.headers["content-disposition"]
    assert "user1" in response.text


@pytest.mark.asyncio
async def test_export_vouchers(client_export):
    response = await client_export.get("/api/v1/export/vouchers?status=active")
    assert response.status_code == status.HTTP_200_OK
    assert "vouchers_" in response.headers["content-disposition"]
    assert "123" in response.text


@pytest.mark.asyncio
async def test_export_devices(client_export):
    response = await client_export.get("/api/v1/export/devices")
    assert response.status_code == status.HTTP_200_OK
    assert "nas_devices" in response.headers["content-disposition"]
    assert "nas1" in response.text
