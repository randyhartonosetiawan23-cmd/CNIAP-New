from datetime import datetime
from unittest.mock import AsyncMock, MagicMock

import pytest
from app.api.deps import get_current_user, get_session
from app.domains.identity.models.role_model import Role
from app.domains.identity.models.user_model import AdminRole, AdminUser
from app.domains.system.models.feature_flag import FeatureFlag
from app.main import app
from fastapi import status
from httpx import ASGITransport, AsyncClient


# Mock User
def get_mock_superuser():
    mock_role = MagicMock(spec=Role)
    mock_role.permissions = ["*"]
    mock_role._sa_instance_state = MagicMock()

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
def mock_feature_service(monkeypatch):
    from app.domains.system.services.feature_service import feature_service

    # Create MagicMock to avoid SQLModel validation issues
    flag = MagicMock(spec=FeatureFlag)
    flag.id = 1
    flag.name = "test_feature"
    flag.display_name = "Test Feature"
    flag.category = "system"
    flag.description = "Test"
    flag.is_enabled = True
    flag.is_core = False
    flag.created_by = "system"
    flag.created_at = datetime.now()
    flag.updated_at = datetime.now()
    flag.updated_by = None

    # IMPORTANT: Ensure return values are iterable or single objects as expected
    monkeypatch.setattr(feature_service, "get_all", AsyncMock(return_value=[flag]))
    monkeypatch.setattr(feature_service, "get_by_name", AsyncMock(return_value=flag))
    # toggle returns (success, message)
    monkeypatch.setattr(
        feature_service,
        "toggle",
        AsyncMock(return_value=(True, "Toggled")),
    )
    # seed_features returns dict
    monkeypatch.setattr(
        feature_service,
        "seed_features",
        AsyncMock(return_value={"created": 1, "skipped": 0}),
    )

    return feature_service


@pytest.fixture
async def client_features(mock_feature_service):
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_superuser

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client

    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_list_features(client_features):
    response = await client_features.get("/api/v1/features/")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data["total"] == 1
    assert data["features"][0]["name"] == "test_feature"


@pytest.mark.asyncio
async def test_get_feature(client_features):
    response = await client_features.get("/api/v1/features/test_feature")
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["name"] == "test_feature"


@pytest.mark.asyncio
async def test_check_status(client_features):
    response = await client_features.get("/api/v1/features/test_feature/status")
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["is_enabled"] is True


@pytest.mark.asyncio
async def test_toggle_feature(client_features):
    response = await client_features.put(
        "/api/v1/features/test_feature",
        json={
            "is_enabled": False,
        },
    )
    # Mock returns the FEATURE object, which is enabled based on mocked state
    assert response.status_code == status.HTTP_200_OK


@pytest.mark.asyncio
async def test_seed_features(client_features):
    response = await client_features.post("/api/v1/features/seed")
    assert response.status_code == status.HTTP_201_CREATED
    assert response.json()["created"] == 1


@pytest.mark.asyncio
async def test_get_feature_not_found(client_features, mock_feature_service):
    mock_feature_service.get_by_name.return_value = None
    response = await client_features.get("/api/v1/features/unknown")
    assert response.status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.asyncio
async def test_check_status_unknown(client_features, mock_feature_service):
    mock_feature_service.get_by_name.return_value = None
    response = await client_features.get("/api/v1/features/unknown/status")
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["is_enabled"] is False


@pytest.mark.asyncio
async def test_toggle_feature_error(client_features, mock_feature_service):
    mock_feature_service.toggle.return_value = (False, "Error toggling")
    response = await client_features.put(
        "/api/v1/features/flag1",
        json={"is_enabled": False},
    )
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "Error toggling" in response.json()["message"]
