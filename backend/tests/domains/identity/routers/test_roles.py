from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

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
    yield mock_session


@pytest.fixture
def mock_role_service(monkeypatch):
    from app.domains.identity.services.role_service import role_service

    role_id = uuid4()
    # Use real Role object with ALL required fields for Pydantic validation
    mock_role = Role(
        id=role_id,
        name="TestRole",
        slug="test-role",
        is_system_role=False,
        permissions=[
            "iam:read",
        ],  # Use valid permission enum value if validation is strict
        description="Test Role",
    )

    monkeypatch.setattr(role_service, "get_multi", AsyncMock(return_value=[mock_role]))
    monkeypatch.setattr(
        role_service, "get_multi_with_total", AsyncMock(return_value=([mock_role], 1)),
    )
    monkeypatch.setattr(role_service, "get", AsyncMock(return_value=mock_role))
    monkeypatch.setattr(role_service, "get_by_name", AsyncMock(return_value=None))
    monkeypatch.setattr(role_service, "create", AsyncMock(return_value=mock_role))
    monkeypatch.setattr(role_service, "update", AsyncMock(return_value=mock_role))
    monkeypatch.setattr(role_service, "remove", AsyncMock(return_value=mock_role))

    return role_service


@pytest.fixture
async def client_roles(mock_role_service):
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_superuser

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client

    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_read_roles(client_roles):
    response = await client_roles.get("/api/v1/roles/")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert "items" in data
    assert data["total"] == 1
    assert len(data["items"]) == 1
    assert data["items"][0]["name"] == "TestRole"


@pytest.mark.asyncio
async def test_create_role(client_roles):
    response = await client_roles.post(
        "/api/v1/roles/",
        json={
            "name": "NewRole",
            "slug": "new-role",
            "permissions": ["iam:read"],
        },
    )
    assert response.status_code == status.HTTP_201_CREATED
    assert response.json()["name"] == "TestRole"


@pytest.mark.asyncio
async def test_read_role_by_id(client_roles):
    fake_uuid = str(uuid4())
    response = await client_roles.get(f"/api/v1/roles/{fake_uuid}")
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["name"] == "TestRole"


@pytest.mark.asyncio
async def test_update_role(client_roles):
    fake_uuid = str(uuid4())
    response = await client_roles.patch(
        f"/api/v1/roles/{fake_uuid}",
        json={
            "name": "Updated",
        },
    )
    assert response.status_code == status.HTTP_200_OK

    response = await client_roles.delete(f"/api/v1/roles/{fake_uuid}")
    assert response.status_code == status.HTTP_200_OK


@pytest.mark.asyncio
async def test_create_role_duplicate_name(client_roles, mock_role_service):
    # Mock existing role found
    mock_role = MagicMock(spec=Role)
    mock_role_service.get_by_name.return_value = mock_role

    response = await client_roles.post(
        "/api/v1/roles/",
        json={
            "name": "ExistingRole",
            "slug": "existing",
            "permissions": [],
        },
    )
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    if "detail" in response.json():
        assert "already exists" in response.json()["detail"]


@pytest.mark.asyncio
async def test_read_role_by_id_not_found(client_roles, mock_role_service):
    mock_role_service.get.return_value = None
    fake_uuid = str(uuid4())

    response = await client_roles.get(f"/api/v1/roles/{fake_uuid}")
    assert response.status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.asyncio
async def test_update_role_not_found(client_roles, mock_role_service):
    mock_role_service.get.return_value = None
    fake_uuid = str(uuid4())

    response = await client_roles.patch(
        f"/api/v1/roles/{fake_uuid}",
        json={
            "name": "Updated",
        },
    )
    assert response.status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.asyncio
async def test_delete_role_not_found(client_roles, mock_role_service):
    mock_role_service.get.return_value = None
    fake_uuid = str(uuid4())

    response = await client_roles.delete(f"/api/v1/roles/{fake_uuid}")
    assert response.status_code == status.HTTP_404_NOT_FOUND
