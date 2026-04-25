# ==============================================================================
# Tests: Identity Domain - Role Model - CNIAP Enterprise v0.9
# ==============================================================================

import uuid
from typing import TYPE_CHECKING

import pytest
import pytest_asyncio
from app.domains.identity.models.auth_types_model import Permission
from app.domains.identity.models.role_model import DEFAULT_ROLES, Role
from app.domains.identity.models.user_model import AdminRole, AdminUser
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


@pytest_asyncio.fixture
async def base_role(db_session: AsyncSession) -> Role:
    """Fixture: Create a standard test role."""
    role = Role(
        id=uuid.uuid4(),
        name="Test Auditor",
        slug="test_auditor",
        permissions=[Permission.ANALYTICS_READ.value, Permission.IAM_READ.value],
        is_system=False,
    )
    db_session.add(role)
    await db_session.commit()
    await db_session.refresh(role)
    return role


class TestRoleConstraints:
    """Test suite for Role database constraints and defaults."""

    @pytest.mark.asyncio
    async def test_create_role_success(self, db_session: AsyncSession) -> None:
        """Test: Successfully create a role with required fields."""
        role = Role(
            name="Test Super Admin",
            slug="test_super_admin",
            permissions=["*"],
        )
        db_session.add(role)
        await db_session.commit()
        await db_session.refresh(role)

        assert role.id is not None
        assert role.name == "Test Super Admin"
        assert role.slug == "test_super_admin"
        # Test defaults
        assert role.is_system is False

    @pytest.mark.asyncio
    async def test_unique_name_constraint(
        self,
        db_session: AsyncSession,
        base_role: Role,
    ) -> None:
        """Test: Database enforces unique role name."""
        duplicate_role = Role(
            name=base_role.name,  # Duplicate name
            slug="different_slug",
            permissions=[Permission.ANALYTICS_READ.value],
        )
        db_session.add(duplicate_role)
        with pytest.raises(IntegrityError):
            await db_session.commit()
        await db_session.rollback()

    @pytest.mark.asyncio
    async def test_unique_slug_constraint(
        self,
        db_session: AsyncSession,
        base_role: Role,
    ) -> None:
        """Test: Database enforces unique role slug."""
        duplicate_role = Role(
            name="Different Name",
            slug=base_role.slug,  # Duplicate slug
            permissions=[Permission.ANALYTICS_READ.value],
        )
        db_session.add(duplicate_role)
        with pytest.raises(IntegrityError):
            await db_session.commit()
        await db_session.rollback()

    @pytest.mark.asyncio
    async def test_user_relationship(
        self,
        db_session: AsyncSession,
        base_role: Role,
    ) -> None:
        """Test: Role can be attached to multiple AdminUsers (One-to-Many)."""
        user1 = AdminUser(
            public_id=uuid.uuid4(),
            username="user_role_1",
            email="u1@campus.nms",
            hashed_password="hash",
            full_name="User 1",
            role_id=base_role.id,  # Link via FK
            admin_role=AdminRole.VIEWER,
        )
        user2 = AdminUser(
            public_id=uuid.uuid4(),
            username="user_role_2",
            email="u2@campus.nms",
            hashed_password="hash",
            full_name="User 2",
            role_id=base_role.id,  # Link via FK
            admin_role=AdminRole.VIEWER,
        )
        role_id = base_role.id
        db_session.add_all([user1, user2])
        await db_session.commit()
        db_session.expire_all()

        # Refresh role to populate users relationship
        stmt = select(Role).where(Role.id == role_id).options(selectinload(Role.users))
        result = await db_session.execute(stmt)
        refreshed_role = result.scalar_one()

        assert len(refreshed_role.users) == 2
        assert "user_role_1" in [u.username for u in refreshed_role.users]
        assert "user_role_2" in [u.username for u in refreshed_role.users]


class TestRoleProperties:
    """Test suite for Role property methods and domain logic."""

    def test_has_permission(self) -> None:
        """Test: has_permission checks single permissions."""
        role = Role(
            name="Ops",
            slug="ops",
            permissions=[Permission.IAM_READ.value, Permission.DEVICE_WRITE.value],
        )

        assert role.has_permission(Permission.IAM_READ.value) is True
        assert role.has_permission(Permission.DEVICE_WRITE.value) is True
        assert role.has_permission(Permission.IAM_WRITE.value) is False

    def test_has_all_permissions(self) -> None:
        """Test: has_all_permissions checks a subset of permissions."""
        role = Role(
            name="Ops",
            slug="ops",
            permissions=[
                Permission.IAM_READ.value,
                Permission.TOPOLOGY_READ.value,
                Permission.TOPOLOGY_WRITE.value,
            ],
        )

        assert (
            role.has_all_permissions(
                [Permission.IAM_READ.value, Permission.TOPOLOGY_READ.value],
            )
            is True
        )
        assert (
            role.has_all_permissions(
                [Permission.TOPOLOGY_WRITE.value, Permission.SYSTEM_MAINTENANCE.value],
            )
            is False
        )

    def test_permission_wildcard_all(self) -> None:
        """Test: Permission wildcard checks."""
        super_role = Role(name="Super", slug="super", permissions=["*"])

        # In current design, check if application treats ["*"] specially.
        # Actually Role.has_permission does an exact match `in self.permissions`.
        # If wildcard is handled elsewhere, the basic has_permission shouldn't artificially pass.
        assert super_role.has_permission("*") is True
        assert (
            super_role.has_permission(Permission.IAM_WRITE.value) is False
        )  # Logic handled at Service layer normally

    def test_can_be_deleted(self) -> None:
        """Test: System roles cannot be deleted."""
        custom_role = Role(
            name="Custom",
            slug="custom",
            permissions=["iam:read"],
            is_system=False,
        )
        system_role = Role(
            name="System",
            slug="system",
            permissions=["iam:read"],
            is_system=True,
        )

        assert custom_role.can_be_deleted() is True
        assert system_role.can_be_deleted() is False

    def test_validate_permissions(self) -> None:
        """Test: validate_permissions normalizes valid permissions and strips invalid ones."""
        # This function might need testing depending on implementation.
        role = Role(
            name="Test",
            slug="test",
            permissions=[
                Permission.IAM_READ.value,
                "invalid_permission_format",
            ],
        )

        is_valid, errors = role.validate_permissions()
        assert is_valid is False
        assert len(errors) > 0
        assert any("Unknown permission" in err for err in errors)


class TestRoleDefaults:
    """Test suite for DEFAULT_ROLES structure correctness."""

    def test_default_roles_structure(self) -> None:
        """Test: DEFAULT_ROLES dictionary is correctly structured."""
        assert isinstance(DEFAULT_ROLES, dict)
        assert len(DEFAULT_ROLES) >= 4  # Super Admin, Net Ops, Helpdesk, Auditor

        super_admin = DEFAULT_ROLES.get("super_admin")
        assert super_admin is not None
        assert super_admin["is_system"] is True
        assert "*" in super_admin["permissions"]


class TestRoleHelpers:
    """Tests for role priority, audit dict, and critical permission helpers."""

    def test_has_any_permission(self) -> None:
        """has_any_permission returns True if at least one perm matches."""
        role = Role(
            name="Limited",
            slug="limited",
            permissions=[Permission.IAM_READ.value],
        )
        assert (
            role.has_any_permission(
                [Permission.IAM_READ.value, Permission.DEVICE_WRITE.value],
            )
            is True
        )
        assert role.has_any_permission([Permission.DEVICE_WRITE.value]) is False

    def test_is_higher_priority_than(self) -> None:
        """Role with lower priority number is considered higher priority."""
        high_role = Role(name="High", slug="high", permissions=[], priority=1)
        low_role = Role(name="Low", slug="low", permissions=[], priority=20)
        assert high_role.is_higher_priority_than(low_role) is True
        assert low_role.is_higher_priority_than(high_role) is False

    def test_to_audit_dict_contains_required_keys(self) -> None:
        """to_audit_dict returns a dict with all expected audit fields."""
        role = Role(
            id=None,
            name="Test",
            slug="test",
            permissions=[Permission.IAM_READ.value],
            is_system=False,
            priority=10,
        )
        audit = role.to_audit_dict()
        assert "name" in audit
        assert "slug" in audit
        assert "permissions" in audit
        assert "is_system" in audit
        assert "priority" in audit

    def test_get_critical_permissions(self) -> None:
        """get_critical_permissions returns only critical permissions."""
        role = Role(
            name="Mixed",
            slug="mixed",
            # Mix critical and non-critical
            permissions=[
                Permission.IAM_READ.value,  # non-critical
                Permission.IAM_ROLE_MANAGE.value,  # critical [CRITICAL]
            ],
        )
        critical = role.get_critical_permissions()
        assert Permission.IAM_ROLE_MANAGE.value in critical
        # Non-critical should not be in critical list
        assert Permission.IAM_READ.value not in critical
