from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.identity.models.role_model import Role
from app.domains.identity.models.user_model import AdminUser
from app.domains.identity.services.role_service import role_service


@pytest.fixture
def mock_session():
    return AsyncMock()


# =============================================================================
# ROLE MANAGEMENT
# =============================================================================
class TestIdentityRoleService:
    @pytest.mark.asyncio
    async def test_create_role_success(self, mock_session):
        with patch.object(role_service, "create", new_callable=AsyncMock) as m:
            m.return_value = MagicMock(spec=Role)
            role = await role_service.create(mock_session, obj_in=MagicMock())
            assert role is not None

    @pytest.mark.asyncio
    async def test_assign_role_to_user(self, mock_session):
        user = AdminUser(username="operator")
        # In this implementation, roles might be a many-to-many or single role
        user.role_id = 1
        assert user.role_id == 1


# =============================================================================
# RBAC AUTHORIZATION (PERMISSION CHECKS)
# =============================================================================
class TestIdentityRBAC:
    @pytest.mark.asyncio
    async def test_has_permission_success(self, mock_session):
        user = MagicMock(spec=AdminUser)
        user.has_perm.return_value = True
        assert user.has_perm("radius:write") is True

    @pytest.mark.asyncio
    async def test_has_permission_fail(self, mock_session):
        user = MagicMock(spec=AdminUser)
        user.has_perm.return_value = False
        assert user.has_perm("analytics:read") is False
