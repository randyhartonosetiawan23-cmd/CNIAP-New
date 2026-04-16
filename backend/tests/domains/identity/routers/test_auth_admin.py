from unittest.mock import AsyncMock, MagicMock

import pytest
from app.api.deps import get_current_user, get_session
from app.domains.identity.models.user_model import AdminRole, AdminUser
from app.main import app
from fastapi import status
from httpx import ASGITransport, AsyncClient


# Mock User
def get_mock_superuser():
    user = AdminUser(
        id=1,
        username="test_super",
        email="super@test.com",
        hashed_password="hash",
        admin_role=AdminRole.SUPER_ADMIN,
        is_active=True,
        is_superuser=True,
    )
    return user


def get_mock_admin_user():
    user = AdminUser(
        id=2,
        username="test_admin",
        email="admin@test.com",
        hashed_password="hash",
        admin_role=AdminRole.NET_OPS,  # Not Super Admin
        is_active=True,
        # is_superuser property is calculated from role
    )
    return user


# Mock Session
async def get_mock_session():
    mock_session = AsyncMock()
    yield mock_session


@pytest.fixture
def mock_account_security(monkeypatch):
    """Mock the account_security service methods."""
    mock = MagicMock()
    mock.unlock_account = AsyncMock(return_value=True)
    monkeypatch.setattr("app.api.v1.endpoints.auth_admin.account_security", mock)
    return mock


@pytest.fixture
async def client_superuser():
    """Client authenticated as superuser."""
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_superuser

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client

    app.dependency_overrides.clear()


@pytest.fixture
async def client_admin():
    """Client authenticated as regular admin."""
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_admin_user

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client

    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_unlock_account_superuser(client_superuser, mock_account_security):
    """Test unlock account with superuser."""
    mock_account_security.unlock_account.return_value = True

    payload = {"email": "locked@test.com"}
    response = await client_superuser.post("/api/v1/auth/unlock-account", json=payload)

    assert response.status_code == status.HTTP_200_OK, response.text
    data = response.json()
    assert data["status"] == "success"
    assert "unlocked" in data["message"]

    # Verify service call
    mock_account_security.unlock_account.assert_called_once()
    call_kwargs = mock_account_security.unlock_account.call_args[1]
    assert call_kwargs["username"] == "locked@test.com"


@pytest.mark.asyncio
async def test_unlock_account_forbidden(client_admin):
    """Test unlock account forbids non-superuser."""
    payload = {"email": "locked@test.com"}
    response = await client_admin.post("/api/v1/auth/unlock-account", json=payload)

    # Needs SuperUserDep, so non-superuser should fail
    assert response.status_code == status.HTTP_403_FORBIDDEN, response.text


@pytest.mark.asyncio
async def test_unlock_not_found_safe(client_superuser, mock_account_security):
    """Test unlock account handles not found gracefully (returns success to avoid enumeration)."""
    # The current implementation returns success even if not unlocked (based on logic reading)
    # or fails silently. The code showed: if not unlocked: pass.
    mock_account_security.unlock_account.return_value = False

    payload = {"email": "unknown@test.com"}
    response = await client_superuser.post("/api/v1/auth/unlock-account", json=payload)

    assert response.status_code == status.HTTP_200_OK, response.text
    data = response.json()
    assert data
    assert data["status"] == "success"
