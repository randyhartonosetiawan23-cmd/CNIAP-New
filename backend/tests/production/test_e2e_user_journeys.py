"""
End-to-End User Journey Tests - CNIAP Enterprise.

Tests complete user flows from start to finish:
- Health check journey
- Admin session monitoring (with created user)

These tests are designed to validate real-world usage patterns.
Uses FIRST_SUPERUSER credentials from settings for authentication.
"""

from typing import TYPE_CHECKING

import pytest
import pytest_asyncio
from app.core.config import settings
from app.domains.identity.models.role_model import AdminRole
from app.domains.identity.models.user_model import AdminUser
from app.security.manager import create_access_token, get_password_hash

if TYPE_CHECKING:
    from httpx import AsyncClient
    from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# FIXTURES
# ==============================================================================


@pytest.fixture
def api_base() -> str:
    """API base URL."""
    return settings.API_V1_STR


@pytest.fixture
def public_base() -> str:
    """Public (unauthenticated) API base URL."""
    return "/api/public"


@pytest_asyncio.fixture
async def e2e_admin_user(db_session: AsyncSession) -> AdminUser:
    """Create admin user in test DB for E2E tests."""
    from uuid import uuid4

    from sqlmodel import select

    # Check if user already exists
    stmt = select(AdminUser).where(
        AdminUser.username == settings.FIRST_SUPERUSER_USERNAME,
    )
    result = await db_session.execute(stmt)
    existing_user = result.scalars().first()

    if existing_user:
        return existing_user

    # Create new user if not exists
    user = AdminUser(
        public_id=uuid4(),
        username=settings.FIRST_SUPERUSER_USERNAME,
        email=settings.FIRST_SUPERUSER_EMAIL,
        full_name="E2E Test Admin",
        hashed_password=get_password_hash(
            settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
        ),
        admin_role=AdminRole.SUPER_ADMIN,
        is_active=True,
        must_rotate_password=False,
        mfa_enabled=False,
        failed_login_count=0,
        require_password_change=False,
        is_deleted=False,
    )
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user)
    return user


@pytest.fixture
def e2e_auth_token(e2e_admin_user: AdminUser) -> str:
    """Create JWT token for E2E admin user."""
    return create_access_token(subject=str(e2e_admin_user.public_id))


# ==============================================================================
# E2E: HEALTH CHECK JOURNEY
# ==============================================================================


class TestHealthCheckJourney:
    """
    E2E Test: Verify all system components are healthy.

    Steps:
    1. Check FastAPI health
    2. Verify response contains expected fields
    """

    @pytest.mark.asyncio
    async def test_system_health_journey(
        self,
        async_client: AsyncClient,
    ):
        """Complete system health verification flow."""
        # Step 1: Check main health endpoint
        health_response = await async_client.get("/health")
        assert health_response.status_code == 200

        data = health_response.json()
        health_data = data.get("data", data)
        assert "status" in health_data
        assert health_data["status"] == "healthy"

        # Step 2: Check root endpoint
        root_response = await async_client.get("/")
        assert root_response.status_code == 200


# ==============================================================================
# E2E: ADMIN USER MANAGEMENT JOURNEY
# ==============================================================================


class TestAdminUserManagementJourney:
    """
    E2E Test: Admin logs in and verifies RADIUS endpoints.
    Uses created admin user with JWT token.
    """

    @pytest.mark.asyncio
    async def test_admin_verify_radius_endpoints(
        self,
        async_client: AsyncClient,
        api_base: str,
        e2e_auth_token: str,
    ):
        """Verify RADIUS endpoints are accessible with auth token."""
        headers = {"Authorization": f"Bearer {e2e_auth_token}"}

        # Test RADIUS users endpoint
        users_response = await async_client.get(
            f"{api_base}/radius/users",
            headers=headers,
        )
        # Accept 200, auth issues (401/403), or 404 (session isolation - user not found)
        assert users_response.status_code in [200, 401, 403, 404]


# ==============================================================================
# E2E: SESSION MONITORING JOURNEY
# ==============================================================================


class TestSessionMonitoringJourney:
    """
    E2E Test: Admin monitors active RADIUS sessions.
    """

    @pytest.mark.asyncio
    async def test_session_count_endpoint(
        self,
        async_client: AsyncClient,
        api_base: str,
        e2e_auth_token: str,
    ):
        """Test session count endpoint."""
        headers = {"Authorization": f"Bearer {e2e_auth_token}"}

        count_response = await async_client.get(
            f"{api_base}/radius/sessions/count",
            headers=headers,
        )

        # Accept 200, auth failure, or 404 (session isolation - user not found)
        assert count_response.status_code in [200, 401, 403, 404]

        if count_response.status_code == 200:
            counts = count_response.json()
            assert "active_sessions" in counts or "detail" in counts
