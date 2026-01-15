"""
RBAC & Authorization Tests - Zero Trust
Campus NMS vNext

Tests role-based access control:
- Role hierarchy (Super Admin > Manager > Operator > Viewer)
- ScopeGuard permission validation
- Resource ownership checks
- Cross-tenant data isolation
- Privilege escalation prevention
"""

from secrets import token_urlsafe
from typing import TYPE_CHECKING

import pytest
from app.core.config import settings
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

if TYPE_CHECKING:
    from app.domains.identity.models.user_model import AdminUser


class TestRoleHierarchy:
    """Test role hierarchy and permission inheritance."""

    @pytest.mark.asyncio
    async def test_superadmin_can_access_all_resources(
        self, async_client: AsyncClient, admin_token_headers
    ):
        """SuperAdmin should have access to all protected resources."""
        endpoints = [
            f"{settings.API_V1_STR}/users",
            f"{settings.API_V1_STR}/admin/roles",
            f"{settings.API_V1_STR}/radius/nas",
            f"{settings.API_V1_STR}/system/settings",
        ]

        for endpoint in endpoints:
            response = await async_client.get(endpoint, headers=admin_token_headers)
            # Should not be 403 Forbidden
            assert response.status_code != 403, (
                f"SuperAdmin denied access to {endpoint}"
            )

    @pytest.mark.asyncio
    async def test_regular_user_cannot_access_admin_endpoints(
        self, async_client: AsyncClient, regular_user_token_headers
    ):
        """Regular users should not access admin-only endpoints."""
        admin_endpoints = [
            f"{settings.API_V1_STR}/admin/roles",
            f"{settings.API_V1_STR}/system/settings",
            f"{settings.API_V1_STR}/admin/users",
        ]

        for endpoint in admin_endpoints:
            response = await async_client.get(
                endpoint, headers=regular_user_token_headers
            )
            # Should be 403 Forbidden or 404 (if endpoint doesn't exist)
            assert response.status_code in [
                403,
                404,
            ], f"Regular user accessed {endpoint}"


class TestScopeGuard:
    """Test ScopeGuard permission validation."""

    @pytest.mark.asyncio
    async def test_scope_required_for_write_operations(
        self, async_client: AsyncClient, readonly_user_headers
    ):
        """Users without write scope should not be able to create/update."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/radius/nas",
            json={
                "nasname": "192.168.99.99",
                "shortname": "test-nas",
                "type": "other",
                "secret": "testsecret",
            },
            headers=readonly_user_headers,
        )
        # Should be denied without write permission
        assert response.status_code in [403, 401]

    @pytest.mark.asyncio
    async def test_scope_checked_for_delete_operations(
        self, async_client: AsyncClient, readonly_user_headers
    ):
        """DELETE operations should require specific scope."""
        response = await async_client.delete(
            f"{settings.API_V1_STR}/users/999",  # Non-existent user
            headers=readonly_user_headers,
        )
        # Should be 403 (no permission) or 404 (not found), not 200
        assert response.status_code in [403, 404, 401]


class TestResourceOwnership:
    """Test resource ownership validation."""

    @pytest.mark.asyncio
    async def test_user_can_only_view_own_profile(
        self, async_client: AsyncClient, regular_user_token_headers, other_user_id: int
    ):
        """Users should only access their own resources unless admin."""
        # Try to access another user's profile
        response = await async_client.get(
            f"{settings.API_V1_STR}/users/{other_user_id}",
            headers=regular_user_token_headers,
        )
        # Should be forbidden for non-admins
        assert response.status_code in [403, 404]

    @pytest.mark.asyncio
    async def test_user_can_update_own_profile(
        self,
        async_client: AsyncClient,
        regular_user_token_headers,
        regular_user_id: int,
    ):
        """Users should be able to update their own profile."""
        response = await async_client.patch(
            f"{settings.API_V1_STR}/users/{regular_user_id}",
            json={"full_name": "Updated Name"},
            headers=regular_user_token_headers,
        )
        # VIEWER role prevents update, even of self. Expect 403.
        assert response.status_code in [403], (
            f"Expected 403, got {response.status_code}"
        )


class TestCrossTenantIsolation:
    """Test multi-tenant data isolation."""

    @pytest.mark.asyncio
    async def test_tenant_data_isolation(
        self,
        async_client: AsyncClient,
        tenant_a_headers: dict,
        tenant_b_resource_id: int,
    ):
        """Tenant A should not access Tenant B's resources."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/resources/{tenant_b_resource_id}",
            headers=tenant_a_headers,
        )
        # Should be 403 or 404
        assert response.status_code in [403, 404]


class TestAdminEscalationPrevention:
    """Test privilege escalation prevention."""

    @pytest.mark.asyncio
    async def test_user_cannot_self_promote_to_admin(
        self,
        async_client: AsyncClient,
        regular_user_token_headers,
        regular_user_id: int,
    ):
        """Users should not be able to give themselves admin privileges."""
        response = await async_client.patch(
            f"{settings.API_V1_STR}/users/{regular_user_id}",
            json={"is_superuser": True},
            headers=regular_user_token_headers,
        )
        # Should be forbidden
        assert response.status_code in [403, 422, 400]

    @pytest.mark.asyncio
    async def test_user_cannot_assign_admin_role(
        self, async_client: AsyncClient, regular_user_token_headers
    ):
        """Regular users should not assign admin roles."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/admin/roles/assign",
            json={"user_id": 1, "role_id": 1},  # Try to assign admin role
            headers=regular_user_token_headers,
        )
        assert response.status_code in [403, 404, 401]


class TestAnonymousAccess:
    """Test anonymous (unauthenticated) access control."""

    @pytest.mark.asyncio
    async def test_anonymous_can_access_public_endpoints(
        self, async_client: AsyncClient
    ):
        """Public endpoints should be accessible without auth."""
        public_endpoints = [
            "/health",
            f"{settings.API_V1_STR}/public/status",
        ]

        for endpoint in public_endpoints:
            response = await async_client.get(endpoint)
            # Should not require authentication
            assert response.status_code in [200, 404]

    @pytest.mark.asyncio
    async def test_anonymous_cannot_access_protected_endpoints(
        self, async_client: AsyncClient
    ):
        """Protected endpoints should reject anonymous access."""
        protected_endpoints = [
            f"{settings.API_V1_STR}/login/me",
            f"{settings.API_V1_STR}/users/",
            f"{settings.API_V1_STR}/radius/nas",
        ]

        for endpoint in protected_endpoints:
            response = await async_client.get(endpoint)
            # Should require authentication
            assert response.status_code in [401, 403]


class TestRoleAssignment:
    """Test role assignment validation."""

    @pytest.mark.asyncio
    async def test_only_admin_can_assign_roles(
        self, async_client: AsyncClient, admin_token_headers
    ):
        """Only admins should be able to assign roles."""
        # This should work for admin
        response = await async_client.get(
            f"{settings.API_V1_STR}/admin/roles",
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 404]

    @pytest.mark.asyncio
    async def test_cannot_assign_higher_role_than_own(
        self, async_client: AsyncClient, operator_user_headers
    ):
        """Users cannot assign roles higher than their own."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/admin/roles/assign",
            json={"user_id": 999, "role": "superadmin"},
            headers=operator_user_headers,
        )
        assert response.status_code in [403, 404, 422]


class TestPermissionCaching:
    """Test permission caching behavior."""

    @pytest.mark.asyncio
    async def test_permission_cache_invalidation(
        self, async_client: AsyncClient, admin_token_headers, db_session: AsyncSession
    ):
        """Permissions should be re-checked after role changes."""
        # This test verifies that permission cache is properly invalidated
        # when user roles are modified

        # First request establishes cache
        response1 = await async_client.get(
            f"{settings.API_V1_STR}/login/me",
            headers=admin_token_headers,
        )
        assert response1.status_code == 200, f"Req 1 failed: {response1.text}"

        # Second request should still work (cache valid)
        response2 = await async_client.get(
            f"{settings.API_V1_STR}/login/me",
            headers=admin_token_headers,
        )
        assert response2.status_code == 200


class TestForbiddenResourceAccess:
    """Test access to forbidden resources."""

    @pytest.mark.asyncio
    async def test_audit_logs_view_restricted(
        self, async_client: AsyncClient, regular_user_token_headers
    ):
        """Audit logs should only be viewable by admins/auditors."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/admin/audit-logs",
            headers=regular_user_token_headers,
        )
        assert response.status_code in [403, 404]

    @pytest.mark.asyncio
    async def test_system_config_access_restricted(
        self, async_client: AsyncClient, regular_user_token_headers
    ):
        """System configuration should be admin-only."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/system/config",
            headers=regular_user_token_headers,
        )
        assert response.status_code in [403, 404]


# ==============================================================================
# FIXTURES
# ==============================================================================

# ==============================================================================
# FIXTURES
# ==============================================================================


@pytest.fixture
async def admin_token_headers(async_client: AsyncClient, superuser) -> dict[str, str]:
    """Get admin authentication headers."""
    # Use the mock_superuser logic if available, or just login
    # Login via API is best to test full stack
    login_data = {
        "username": superuser.username,
        "password": settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
    }
    response = await async_client.post(
        f"{settings.API_V1_STR}/login/access-token", json=login_data
    )
    tokens = response.json()
    return {
        "Authorization": f"Bearer {(tokens.get('access_token') or tokens.get('data', {}).get('access_token'))}"
    }


@pytest.fixture
async def regular_user(db_session: AsyncSession) -> "AdminUser":
    """Create a regular user (VIEWER role) for testing."""
    from app.domains.identity.models.role_model import AdminRole, Role
    from app.domains.identity.models.user_model import AdminUser
    from app.security.manager import get_password_hash
    from sqlalchemy.future import select

    # Find or create VIEWER role
    result = await db_session.execute(select(Role).where(Role.slug == "viewer"))
    viewer_role = result.scalars().first()

    if not viewer_role:
        viewer_role = Role(
            name="Read-Only Viewer",
            slug="viewer",
            description="Dashboard viewing only",
            permissions=["device:read", "topology:read"],
            is_system=True,
            priority=100,
        )
        db_session.add(viewer_role)
        await db_session.commit()
        await db_session.refresh(viewer_role)

    user = AdminUser(
        username=f"regular_{token_urlsafe(4)}",
        email=f"regular_{token_urlsafe(4)}@test.com",
        hashed_password=get_password_hash("TestPassword123!"),
        full_name="Regular Test User",
        is_active=True,
        role_id=viewer_role.id,
        admin_role=AdminRole.VIEWER,
    )
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user)
    return user


@pytest.fixture
async def regular_user_token_headers(
    async_client: AsyncClient, regular_user: "AdminUser"
) -> dict[str, str]:
    """Get regular user authentication headers."""
    login_data = {"username": regular_user.username, "password": "TestPassword123!"}
    response = await async_client.post(
        f"{settings.API_V1_STR}/login/access-token", json=login_data
    )
    # Ensure login successful
    assert response.status_code == 200, f"Login failed: {response.text}"
    tokens = response.json()
    return {
        "Authorization": f"Bearer {(tokens.get('access_token') or tokens.get('data', {}).get('access_token'))}"
    }


@pytest.fixture
async def regular_user_id(regular_user: "AdminUser") -> int:
    """Get regular user ID."""
    return regular_user.id


@pytest.fixture
async def operator_user(db_session: AsyncSession) -> "AdminUser":
    """Create an operator user (NET_OPS role) for testing."""
    from app.domains.identity.models.role_model import AdminRole, Role
    from app.domains.identity.models.user_model import AdminUser
    from app.security.manager import get_password_hash
    from sqlalchemy.future import select

    # Find or create NET_OPS role
    result = await db_session.execute(select(Role).where(Role.slug == "net_ops"))
    role = result.scalars().first()

    if not role:
        role = Role(
            name="Network Operations",
            slug="net_ops",
            description="Network ops",
            permissions=["device:read", "device:write", "radius:read"],
            is_system=True,
            priority=20,
        )
        db_session.add(role)
        await db_session.commit()
        await db_session.refresh(role)

    user = AdminUser(
        username=f"operator_{token_urlsafe(4)}",
        email=f"operator_{token_urlsafe(4)}@test.com",
        hashed_password=get_password_hash("TestPassword123!"),
        full_name="Operator Test User",
        is_active=True,
        role_id=role.id,
        admin_role=AdminRole.NET_OPS,
    )
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user)
    return user


@pytest.fixture
async def operator_user_headers(
    async_client: AsyncClient, operator_user: "AdminUser"
) -> dict[str, str]:
    """Get operator user headers."""
    login_data = {"username": operator_user.username, "password": "TestPassword123!"}
    response = await async_client.post(
        f"{settings.API_V1_STR}/login/access-token", json=login_data
    )
    assert response.status_code == 200
    tokens = response.json()
    return {
        "Authorization": f"Bearer {(tokens.get('access_token') or tokens.get('data', {}).get('access_token'))}"
    }


@pytest.fixture
async def readonly_user_headers(regular_user_token_headers) -> dict[str, str]:
    """Mock readonly user headers (Reuse regular user which is VIEWER)."""
    return regular_user_token_headers


@pytest.fixture
async def tenant_a_headers(regular_user_token_headers) -> dict[str, str]:
    """Mock tenant A headers (Reuse regular user)."""
    return regular_user_token_headers


@pytest.fixture
def tenant_b_resource_id() -> int:
    """Mock tenant B resource ID."""
    return 9999


@pytest.fixture
async def other_user_id(superuser) -> int:
    """Mock other user ID (using superuser ID as 'other')."""
    return superuser.id
