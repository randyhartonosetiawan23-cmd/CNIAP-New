"""
Integration tests for Analytics API endpoints.

Tests the /api/v1/analytics/usage/* endpoints which provide
traffic statistics and top user data.
"""

from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest
from app.api.deps import get_current_user
from app.core.config import settings
from app.domains.identity.models.role_model import AdminRole
from app.domains.identity.models.user_model import AdminUser
from app.main import app
from httpx import ASGITransport, AsyncClient


def create_mock_superuser() -> AdminUser:
    """Create a mock superuser for testing."""
    user = MagicMock(spec=AdminUser)
    user.id = None  # Avoid FK constraint issues with audit_logs
    user.public_id = uuid4()
    user.username = "test_admin"
    user.email = "admin@test.local"
    user.full_name = "Test Admin"
    user.admin_role = AdminRole.SUPER_ADMIN
    user.is_active = True
    user.is_superuser = True
    user.is_locked = False
    user.is_deleted = False
    user.mfa_enabled = False
    user.token_version = 1
    user.has_perm = MagicMock(return_value=True)
    user.can_login = MagicMock(return_value=True)
    return user


@pytest.fixture
def mock_superuser():
    """Fixture that provides a mock superuser."""
    return create_mock_superuser()


@pytest.fixture
def override_auth(mock_superuser):
    """Override authentication to use mock superuser."""
    app.dependency_overrides[get_current_user] = lambda: mock_superuser
    yield
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_analytics_usage_trends(override_auth):
    """
    Test usage trends endpoint.
    Should return time-series data.
    """
    # Mock data matching UsageTrendResponse schema
    mock_data = [
        {
            "date": "2025-12-17 10:00",
            "sessions": 15,
            "upload_bytes": 500000,
            "download_bytes": 1000000,
        },
        {
            "date": "2025-12-17 11:00",
            "sessions": 20,
            "upload_bytes": 750000,
            "download_bytes": 2000000,
        },
    ]

    transport = ASGITransport(app=app)

    # Mock at the endpoint module level where it's imported
    with patch(
        "app.api.v1.endpoints.analytics.analytics_service.get_usage_trends",
        new_callable=AsyncMock,
    ) as mock_get:
        mock_get.return_value = mock_data

        async with app.router.lifespan_context(app):
            async with AsyncClient(
                transport=transport,
                base_url="http://localhost",
            ) as client:
                response = await client.get(
                    f"{settings.API_V1_STR}/analytics/usage/trends?period=hourly&limit=10",
                )

        assert response.status_code == 200
        result = response.json()
        assert result["status"] == "success"
        data = result["data"]
        assert len(data) == 2
        assert data[0]["sessions"] == 15
        assert data[0]["download_bytes"] == 1000000


@pytest.mark.asyncio
async def test_analytics_top_users(override_auth):
    """
    Test top users endpoint.
    """
    # Mock data matching TopUserResponse schema
    mock_data = [
        {
            "username": "user1",
            "upload_bytes": 1000000,
            "download_bytes": 4000000,
            "total_bytes": 5000000,
            "duration_sec": 3600,
        },
        {
            "username": "user2",
            "upload_bytes": 500000,
            "download_bytes": 2500000,
            "total_bytes": 3000000,
            "duration_sec": 1800,
        },
    ]

    transport = ASGITransport(app=app)

    with patch(
        "app.api.v1.endpoints.analytics.analytics_service.get_top_users",
        new_callable=AsyncMock,
    ) as mock_get:
        mock_get.return_value = mock_data

        async with app.router.lifespan_context(app):
            async with AsyncClient(
                transport=transport,
                base_url="http://localhost",
            ) as client:
                response = await client.get(
                    f"{settings.API_V1_STR}/analytics/usage/top-users?limit=5",
                )

        assert response.status_code == 200
        result = response.json()
        assert result["status"] == "success"
        data = result["data"]
        assert len(data) == 2
        assert data[0]["username"] == "user1"
        assert data[0]["total_bytes"] == 5000000


# Note: Analytics endpoints don't require authentication by design
# (read-only dashboard data). No auth test needed.
