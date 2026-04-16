"""
Integration tests for CoA (Change of Authorization) Disconnect endpoint.

Tests the /api/v1/radius/sessions/disconnect endpoint which sends
Disconnect-Request packets to NAS devices.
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
async def test_coa_disconnect_success(override_auth):
    """
    Test successful session disconnect.
    Should call the RadiusCoAService.send_disconnect_request method.
    """
    # Include nas_secret to avoid NAS lookup in database
    payload = {
        "session_id": "test-session-123",
        "nas_ip": "192.168.1.10",
        "nas_secret": "test_secret_123",
        "username": "testuser",
    }

    transport = ASGITransport(app=app)

    # Mock the internal service call to avoid actual network calls
    # Also mock the audit service to avoid FK constraint violations
    with (
        patch(
            "app.domains.radius.router.radius_coa_service.send_disconnect_request",
        ) as mock_disconnect,
        patch(
            "app.domains.radius.router.audit_service.log_action",
            new_callable=AsyncMock,
        ) as mock_audit,
    ):
        mock_disconnect.return_value = True  # Simulates success
        mock_audit.return_value = None

        # Use lifespan context to ensure startup/shutdown events are triggered
        async with app.router.lifespan_context(app):
            async with AsyncClient(
                transport=transport,
                base_url="http://localhost",
            ) as client:
                response = await client.post(
                    f"{settings.API_V1_STR}/radius/sessions/disconnect",
                    json=payload,
                )

        # The endpoint should return success
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "success"
        assert "disconnect" in data["message"].lower()

        # Verify service was called
        mock_disconnect.assert_called_once()


@pytest.mark.asyncio
async def test_coa_disconnect_with_secret(override_auth):
    """
    Test disconnect request with provided NAS secret.
    Should skip NAS lookup and use the provided secret directly.
    """
    payload = {
        "session_id": "session-with-secret",
        "nas_ip": "10.0.0.1",
        "nas_secret": "my_radius_secret",
        "username": "user2",
    }

    transport = ASGITransport(app=app)

    with (
        patch(
            "app.domains.radius.router.radius_coa_service.send_disconnect_request",
        ) as mock_disconnect,
        patch(
            "app.domains.radius.router.audit_service.log_action",
            new_callable=AsyncMock,
        ) as mock_audit,
    ):
        mock_disconnect.return_value = True
        mock_audit.return_value = None

        async with app.router.lifespan_context(app):
            async with AsyncClient(
                transport=transport,
                base_url="http://localhost",
            ) as client:
                response = await client.post(
                    f"{settings.API_V1_STR}/radius/sessions/disconnect",
                    json=payload,
                )

        assert response.status_code == 200
        mock_disconnect.assert_called_once()


@pytest.mark.asyncio
async def test_coa_disconnect_no_auth():
    """
    Test that the disconnect endpoint requires authentication.
    Unauthenticated requests should be rejected with 401.
    """
    # Clear any overrides
    app.dependency_overrides.clear()

    payload = {"session_id": "s1", "nas_ip": "1.1.1.1", "username": "u1"}

    transport = ASGITransport(app=app)

    async with app.router.lifespan_context(app):
        async with AsyncClient(
            transport=transport,
            base_url="http://localhost",
        ) as client:
            response = await client.post(
                f"{settings.API_V1_STR}/radius/sessions/disconnect",
                json=payload,
            )

    # Should reject unauthenticated request
    assert response.status_code == 401, (
        f"Expected 401, got {response.status_code}. Body: {response.text}"
    )
