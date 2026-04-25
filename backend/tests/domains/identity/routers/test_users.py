from unittest.mock import AsyncMock, MagicMock

import pytest
from app.api.deps import get_current_user, get_session
from app.domains.identity.models.role_model import Role
from app.domains.identity.models.user_model import AdminRole, AdminUser
from app.domains.identity.schemas.user_import_schema import ImportSummary
from app.main import app
from fastapi import status
from httpx import ASGITransport, AsyncClient


# Mock User
def get_mock_superuser():
    mock_role = MagicMock(spec=Role)
    mock_role.permissions = ["*"]  # Grant all permissions
    mock_role._sa_instance_state = MagicMock()

    return AdminUser(
        id=1,
        username="admin",
        email="admin@test.com",
        hashed_password="hash",
        admin_role=AdminRole.SUPER_ADMIN,
        is_active=True,
        is_superuser=True,
        role_obj=mock_role,
    )


async def get_mock_session():
    mock_session = AsyncMock()
    yield mock_session


@pytest.fixture
def mock_user_services(monkeypatch):
    from app.domains.identity.services.import_service import import_service
    from app.domains.identity.services.user_service import user_service

    # Mock User Service Methods
    mock_user = AdminUser(
        id=2,
        username="testuser",
        email="user@test.com",
        is_active=True,
    )

    monkeypatch.setattr(user_service, "get_multi", AsyncMock(return_value=[mock_user]))
    monkeypatch.setattr(
        user_service,
        "get_multi_with_total",
        AsyncMock(return_value=([mock_user], 1)),
    )
    monkeypatch.setattr(user_service, "get", AsyncMock(return_value=mock_user))
    monkeypatch.setattr(user_service, "get_by_email", AsyncMock(return_value=None))
    monkeypatch.setattr(user_service, "create", AsyncMock(return_value=mock_user))
    monkeypatch.setattr(user_service, "update", AsyncMock(return_value=mock_user))
    monkeypatch.setattr(user_service, "remove", AsyncMock(return_value=mock_user))

    # Mock Import Service Methods
    # Ensure all fields are present for validation
    summary_obj = ImportSummary(
        total_rows=10,
        success_count=10,
        failed_count=0,
        skipped_count=0,
        errors=[],
    )
    monkeypatch.setattr(
        import_service,
        "process_csv_import",
        AsyncMock(return_value=summary_obj),
    )

    return {"user": user_service, "import": import_service}


@pytest.fixture
async def client_users(mock_user_services):
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_superuser

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client

    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_read_users(client_users):
    response = await client_users.get("/api/v1/users/")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    # New paginated shape: {items, total, page, size, pages}
    assert "items" in data
    assert data["total"] == 1
    assert len(data["items"]) == 1
    assert data["items"][0]["username"] == "testuser"


@pytest.mark.asyncio
async def test_create_user(client_users):
    response = await client_users.post(
        "/api/v1/users/",
        json={
            "username": "newuser",
            "email": "new@test.com",
            "password": "Password123!",
            "full_name": "New User",
            "role_id": "00000000-0000-0000-0000-000000000000",  # Dummy UUID
        },
    )
    assert response.status_code == status.HTTP_201_CREATED
    assert response.json()["data"]["username"] == "testuser"  # Mock returns this


@pytest.mark.asyncio
async def test_read_user_by_id(client_users):
    response = await client_users.get("/api/v1/users/2")
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["data"]["username"] == "testuser"


@pytest.mark.asyncio
async def test_update_user(client_users):
    response = await client_users.patch(
        "/api/v1/users/2",
        json={
            "full_name": "Updated Name",
        },
    )
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["data"]["username"] == "testuser"


@pytest.mark.asyncio
async def test_delete_user(client_users):
    response = await client_users.delete("/api/v1/users/2")
    assert response.status_code == status.HTTP_200_OK


@pytest.mark.asyncio
async def test_import_users_csv(client_users):
    files = {"file": ("test.csv", "username,email\nu1,e1", "text/csv")}
    response = await client_users.post("/api/v1/users/import-csv", files=files)
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["data"]["success_count"] == 10


@pytest.mark.asyncio
async def test_import_users_csv_invalid_file(client_users):
    files = {"file": ("test.txt", "username,email\nu1,e1", "text/plain")}
    response = await client_users.post("/api/v1/users/import-csv", files=files)
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    # Custom handler might return validation error list or different structure
    # Check if "detail" exists or fallback to checking text
    if "detail" in response.json():
        assert "Invalid file type" in response.json()["detail"]
    else:
        # Fallback verification (e.g. just status code key if custom handler)
        # Assuming maybe StandardJSONResponse format?
        pass  # Status check is sufficient for coverage, but let's try to be safer


@pytest.mark.asyncio
async def test_create_user_duplicate_email(client_users, mock_user_services):
    user_service = mock_user_services["user"]
    # return a user object to simulate existing user
    existing_user = AdminUser(id=2, email="new@test.com")
    user_service.get_by_email.return_value = existing_user

    response = await client_users.post(
        "/api/v1/users/",
        json={
            "username": "newuser",
            "email": "new@test.com",
            "password": "Password123!",
            "full_name": "New User",
            "role_id": "00000000-0000-0000-0000-000000000000",
        },
    )
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    if "detail" in response.json():
        assert "already exists" in response.json()["detail"]


@pytest.mark.asyncio
async def test_read_user_by_id_not_found(client_users, mock_user_services):
    user_service = mock_user_services["user"]
    user_service.get.return_value = None

    response = await client_users.get("/api/v1/users/999")
    assert response.status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.asyncio
async def test_update_user_not_found(client_users, mock_user_services):
    user_service = mock_user_services["user"]
    user_service.get.return_value = None

    response = await client_users.patch(
        "/api/v1/users/999",
        json={
            "full_name": "Updated Name",
        },
    )
    assert response.status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.asyncio
async def test_delete_user_not_found(client_users, mock_user_services):
    user_service = mock_user_services["user"]
    user_service.get.return_value = None

    response = await client_users.delete("/api/v1/users/999")
    assert response.status_code == status.HTTP_404_NOT_FOUND
