from typing import TYPE_CHECKING
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.api.deps import get_current_user, get_session
from app.core.config import settings
from httpx import ASGITransport, AsyncClient

if TYPE_CHECKING:
    from collections.abc import AsyncGenerator

# --- Isolated Fixtures ---


@pytest.fixture
def mock_user():
    user = MagicMock()
    user.username = "testuser"
    user.public_id = "123"
    user.is_superuser = False
    return user


@pytest.fixture
async def async_client(mock_user) -> AsyncGenerator[AsyncClient]:
    """
    Override global fixture to avoid DB connection.
    """
    from app.main import app

    # Mock DB session dependency
    async def mock_get_session():
        yield AsyncMock()

    # Mock Current User dependency
    async def mock_get_current_user():
        return mock_user

    app.dependency_overrides[get_session] = mock_get_session
    app.dependency_overrides[get_current_user] = mock_get_current_user

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client

    app.dependency_overrides.clear()


# --- Tests ---


@pytest.mark.asyncio
async def test_read_my_profile(
    async_client: AsyncClient,
    mock_user,
) -> None:
    """Test reading current user's profile."""
    mock_profile = {
        "username": mock_user.username,
        "full_name": "Test User",
        "email": "test@example.com",
        "must_change_password": False,
        "password_expires_at": None,
        "usage_limit_reset_at": None,
        "created_at": "2023-01-01T00:00:00Z",
        "updated_at": None,
    }

    with patch(
        "app.api.v1.endpoints.profile_api.profile_service.get_by_username",
        new_callable=AsyncMock,
    ) as mock_get:
        mock_get.return_value = mock_profile

        response = await async_client.get(f"{settings.API_V1_STR}/profiles/me")

        assert response.status_code == 200
        assert response.status_code == 200
        assert response.json()["username"] == mock_user.username


@pytest.mark.asyncio
async def test_read_my_profile_not_found(
    async_client: AsyncClient,
    mock_user,
) -> None:
    """Test reading current user's profile when not found."""
    with patch(
        "app.api.v1.endpoints.profile_api.profile_service.get_by_username",
        new_callable=AsyncMock,
    ) as mock_get:
        mock_get.return_value = None

        response = await async_client.get(f"{settings.API_V1_STR}/profiles/me")
        assert response.status_code == 404


@pytest.mark.asyncio
async def test_read_profile_by_username(
    async_client: AsyncClient,
) -> None:
    """Test reading arbitrary profile."""
    target_user = "otheruser"
    mock_profile = {
        "username": target_user,
        "full_name": "Other User",
        "must_change_password": False,
        "password_expires_at": None,
        "usage_limit_reset_at": None,
        "created_at": "2023-01-01T00:00:00Z",
        "updated_at": None,
    }

    with patch(
        "app.api.v1.endpoints.profile_api.profile_service.get_by_username",
        new_callable=AsyncMock,
    ) as mock_get:
        mock_get.return_value = mock_profile

        response = await async_client.get(
            f"{settings.API_V1_STR}/profiles/{target_user}",
        )

        assert response.status_code == 200
        assert response.status_code == 200
        assert response.json()["username"] == target_user


@pytest.mark.asyncio
async def test_read_profile_by_username_not_found(
    async_client: AsyncClient,
) -> None:
    """Test reading arbitrary profile not found."""
    target_user = "unknown"
    with patch(
        "app.api.v1.endpoints.profile_api.profile_service.get_by_username",
        new_callable=AsyncMock,
    ) as mock_get:
        mock_get.return_value = None

        response = await async_client.get(
            f"{settings.API_V1_STR}/profiles/{target_user}",
        )
        assert response.status_code == 404


@pytest.mark.asyncio
async def test_create_profile(
    async_client: AsyncClient,
) -> None:
    """Test creating/updating a profile."""
    payload_in = {
        "username": "newuser",
        "full_name": "New User",
        "email": "new@example.com",
        "student_id": "99999",
        "phone_number": "555-0123",
    }

    # Mock return must match AcademicProfileRead
    mock_return = {
        "username": "newuser",
        "full_name": "New User",
        "email": "new@example.com",
        "phone": "555-0123",
        "must_change_password": False,
        "password_expires_at": None,
        "usage_limit_reset_at": None,
        "created_at": "2023-01-01T00:00:00Z",
        "updated_at": None,
    }

    with patch(
        "app.api.v1.endpoints.profile_api.profile_service.create_or_update",
        new_callable=AsyncMock,
    ) as mock_create:
        mock_create.return_value = mock_return

        response = await async_client.post(
            f"{settings.API_V1_STR}/profiles/",
            json=payload_in,
        )

        # Depending on permission, could be 200 or 403.
        # Check assertions if 200
        assert response.status_code == 201
        assert response.json()["username"] == "newuser"


@pytest.mark.asyncio
async def test_check_password_status(
    async_client: AsyncClient,
) -> None:
    """Test password expiry check."""
    target_user = "someuser"
    mock_status = {
        "must_change": False,
        "expired": False,
        "expiry_date": None,
    }

    with patch(
        "app.api.v1.endpoints.profile_api.profile_service.check_password_expiry",
        new_callable=AsyncMock,
    ) as mock_check:
        mock_check.return_value = mock_status

        response = await async_client.get(
            f"{settings.API_V1_STR}/profiles/{target_user}/password-status",
        )

        assert response.status_code == 200
