from datetime import datetime
from unittest.mock import AsyncMock, MagicMock

import pytest
from app.api.deps import get_current_user, get_session
from app.domains.identity.models.user_model import AdminRole, AdminUser
from app.domains.radius.models.radius_qos import RadiusBandwidthProfile
from app.main import app
from fastapi import status
from httpx import ASGITransport, AsyncClient


def get_mock_superuser():
    return AdminUser(
        id=1,
        username="test_super",
        email="super@test.com",
        hashed_password="hash",
        admin_role=AdminRole.SUPER_ADMIN,
        is_active=True,
        is_superuser=True,
    )


async def get_mock_session():
    mock_session = AsyncMock()
    # Mock execute result for list items
    mock_result = MagicMock()
    mock_scalar = MagicMock()
    mock_scalar.all.return_value = [
        RadiusBandwidthProfile(
            id=1,
            name="Gold",
            upload_limit=10000,
            download_limit=50000,
            created_at=datetime.now(),
        ),
    ]
    mock_scalar.first.return_value = None  # For unique check
    mock_result.scalars.return_value = mock_scalar

    mock_session.execute.return_value = mock_result

    # Mock refresh to set ID on new item
    async def mock_refresh(instance):
        instance.id = 2

    mock_session.refresh = AsyncMock(side_effect=mock_refresh)
    mock_session.add = MagicMock()
    mock_session.commit = AsyncMock()

    # Mock get for single item
    mock_session.get.return_value = RadiusBandwidthProfile(
        id=1,
        name="Gold",
        upload_limit=10000,
        download_limit=50000,
        created_at=datetime.now(),
    )

    yield mock_session


@pytest.fixture
def mock_dictionary_service(monkeypatch):
    from app.domains.radius.services.radius_dictionary_service import dictionary_service

    mock_attrs = [{"name": "Framed-IP-Address", "vendor": "IETF"}]
    monkeypatch.setattr(
        dictionary_service,
        "get_all_attributes",
        AsyncMock(return_value=mock_attrs),
    )
    monkeypatch.setattr(
        dictionary_service,
        "seed_defaults",
        AsyncMock(return_value=None),
    )

    return dictionary_service


@pytest.fixture
async def client_qos(mock_dictionary_service):
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_superuser
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_list_bandwidth_profiles(client_qos):
    response = await client_qos.get("/api/v1/radius/qos/profiles")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    inner = data["data"] if "data" in data else data
    assert "items" in inner
    assert len(inner["items"]) == 1
    assert inner["items"][0]["name"] == "Gold"
    assert inner["total"] == 1


@pytest.mark.asyncio
async def test_list_bandwidth_profiles_error(client_qos):
    async def get_session_error():
        mock = AsyncMock()
        mock.execute.side_effect = Exception("DB Error")
        yield mock

    app.dependency_overrides[get_session] = get_session_error
    response = await client_qos.get("/api/v1/radius/qos/profiles")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert (data["data"] if "data" in data else data)["items"] == []
    app.dependency_overrides[get_session] = get_mock_session


@pytest.mark.asyncio
async def test_get_bandwidth_profile(client_qos):
    response = await client_qos.get("/api/v1/radius/qos/profiles/1")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert (data["data"] if "data" in data else data)["name"] == "Gold"


@pytest.mark.asyncio
async def test_get_bandwidth_profile_not_found(client_qos):
    async def get_session_missing():
        mock = AsyncMock()
        mock.get.return_value = None
        yield mock

    app.dependency_overrides[get_session] = get_session_missing
    response = await client_qos.get("/api/v1/radius/qos/profiles/999")
    assert response.status_code == status.HTTP_404_NOT_FOUND
    app.dependency_overrides[get_session] = get_mock_session


@pytest.mark.asyncio
async def test_create_bandwidth_profile(client_qos):
    response = await client_qos.post(
        "/api/v1/radius/qos/profiles",
        json={
            "name": "Silver",
            "upload_limit": 5000,
            "download_limit": 20000,
        },
    )
    # Note: Mock session.execute provided returns 'Gold' profile for existing check?
    # Wait, my get_mock_session sets scalars().first() to None, so create should pass unique check.
    assert response.status_code == status.HTTP_201_CREATED
    data = response.json()
    assert (data["data"] if "data" in data else data)["name"] == "Silver"


@pytest.mark.asyncio
async def test_create_bandwidth_profile_duplicate(client_qos):
    async def get_session_dup():
        mock = AsyncMock()
        # Setup the chain for: await session.execute() -> result.scalars().first()
        mock_result = MagicMock()
        mock_scalars = MagicMock()
        mock_scalars.first.return_value = True  # Exists
        mock_result.scalars.return_value = mock_scalars

        # AsyncMock return_value is what is returned after await
        mock.execute.return_value = mock_result
        yield mock

    app.dependency_overrides[get_session] = get_session_dup
    response = await client_qos.post(
        "/api/v1/radius/qos/profiles",
        json={
            "name": "Gold",
            "upload_limit": 1000,
            "download_limit": 1000,
        },
    )
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    app.dependency_overrides[get_session] = get_mock_session


@pytest.mark.asyncio
async def test_delete_bandwidth_profile(client_qos):
    response = await client_qos.delete("/api/v1/radius/qos/profiles/1")
    assert response.status_code == status.HTTP_200_OK


@pytest.mark.asyncio
async def test_list_dictionary_attributes(client_qos):
    response = await client_qos.get("/api/v1/radius/dictionary/attributes")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert len(data["data"] if "data" in data else data) == 1


@pytest.mark.asyncio
async def test_seed_dictionary(client_qos):
    response = await client_qos.post("/api/v1/radius/dictionary/seed")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert (data["data"] if "data" in data else data)["message"] == "Dictionary seeded successfully"


@pytest.mark.asyncio
async def test_seed_dictionary_error(client_qos, mock_dictionary_service):
    mock_dictionary_service.seed_defaults.side_effect = Exception("DB Error")
    response = await client_qos.post("/api/v1/radius/dictionary/seed")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert "skipped" in (data["data"] if "data" in data else data)["message"]
