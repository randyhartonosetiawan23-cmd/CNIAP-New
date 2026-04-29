from unittest.mock import AsyncMock

import pytest
from app.api.deps import get_current_user, get_session
from app.domains.identity.models.user_model import AdminRole, AdminUser
from app.domains.radius.models.radius_models import Nas
from app.main import app
from fastapi import status
from httpx import ASGITransport, AsyncClient


async def get_mock_session():
    mock_session = AsyncMock()
    yield mock_session


def get_mock_user():
    """Return a mock superuser for auth bypass."""
    return AdminUser(
        id=1,
        public_id="00000000-0000-0000-0000-000000000001",
        username="test_admin",
        email="admin@test.local",
        hashed_password="hashed",
        is_superuser=True,
        admin_role=AdminRole.SUPER_ADMIN,
    )


@pytest.fixture
def mock_dynamic_service(monkeypatch):
    from app.domains.radius.services.dynamic_nas_service import dynamic_nas_service

    mock_nas = Nas(id=1, nasname="192.168.1.100", shortname="auto-1", secret="secret")

    async def side_effect(session, ip, secret=None):
        if secret == "s3cr3t":
            return mock_nas
        return None

    monkeypatch.setattr(
        dynamic_nas_service,
        "try_adopt_nas",
        AsyncMock(side_effect=side_effect),
    )

    return dynamic_nas_service


@pytest.fixture
async def client_dynamic(mock_dynamic_service):
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_user
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_adopt_nas_success(client_dynamic):
    response = await client_dynamic.post(
        "/api/v1/radius/dynamic/adopt",
        json={
            "ip_address": "192.168.1.100",
            "secret": "s3cr3t",
        },
    )
    assert response.status_code == status.HTTP_201_CREATED
    data = response.json()
    inner = data["data"] if "data" in data else data
    assert inner["status"] == "adopted"
    assert inner["nas"] == "192.168.1.100"


@pytest.mark.asyncio
async def test_adopt_nas_ignored(client_dynamic):
    # Relies on side_effect returning None second time
    response = await client_dynamic.post(
        "/api/v1/radius/dynamic/adopt",
        json={
            "ip_address": "192.168.1.100",
        },
    )
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert (data["data"] if "data" in data else data)["status"] == "ignored"


@pytest.mark.asyncio
async def test_adopt_nas_error(client_dynamic, mock_dynamic_service):
    mock_dynamic_service.try_adopt_nas.side_effect = Exception("DB Error")
    response = await client_dynamic.post(
        "/api/v1/radius/dynamic/adopt",
        json={
            "ip_address": "192.168.1.100",
        },
    )
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    inner = data["data"] if "data" in data else data
    assert inner["status"] == "error"
    assert inner["message"] == "Adoption failed"
