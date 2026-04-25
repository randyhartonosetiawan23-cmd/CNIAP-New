import uuid
from typing import TYPE_CHECKING

import pytest
from app.domains.identity.models.user_model import AdminUser
from app.domains.identity.schemas.role_schema import RoleCreate
from app.domains.identity.services.role_service import role_service

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


@pytest.mark.asyncio
class TestRoleService:
    """Tests for RoleService."""

    async def test_get_by_name(self, db_session: AsyncSession) -> None:
        """Test retrieving role by name."""
        # Setup
        role_in = RoleCreate(
            name="Custom Role",
            slug="custom_role",
            description="Test custom role",
            permissions=["device:read"],
        )
        fake_uuid = uuid.uuid4()
        await role_service.create(db_session, obj_in=role_in, created_by=fake_uuid)

        # Test
        role = await role_service.get_by_name(db_session, "Custom Role")
        assert role is not None
        assert role.name == "Custom Role"
        assert role.slug == "custom_role"

    async def test_get_by_slug(self, db_session: AsyncSession) -> None:
        """Test retrieving role by slug."""
        # Setup
        role_in = RoleCreate(
            name="Another Role",
            slug="another_role",
            description="Test another role",
            permissions=["device:write"],
        )
        fake_uuid = uuid.uuid4()
        await role_service.create(db_session, obj_in=role_in, created_by=fake_uuid)

        # Test
        role = await role_service.get_by_slug(db_session, "another_role")
        assert role is not None
        assert role.slug == "another_role"

    async def test_safe_delete_system_role_fails(
        self,
        db_session: AsyncSession,
    ) -> None:
        """Test that system roles cannot be deleted."""
        # Setup
        role_in = RoleCreate(
            name="System Role",
            slug="sys_role",
            description="System Role",
            # is_system is not in schema, so we set it later
        )
        fake_uuid = uuid.uuid4()
        role = await role_service.create(
            db_session,
            obj_in=role_in,
            created_by=fake_uuid,
        )

        # Manually set is_system = True in DB
        role.is_system = True
        db_session.add(role)
        await db_session.commit()

        # Test
        with pytest.raises(ValueError, match="System roles cannot be deleted"):
            await role_service.safe_delete(db_session, role.id)

    async def test_safe_delete_used_role_fails(self, db_session: AsyncSession) -> None:
        """Test that roles assigned to users cannot be deleted."""
        # 1. Create Role
        role_in = RoleCreate(
            name="Used Role",
            slug="used_role",
            description="Role used by user",
        )
        fake_uuid = uuid.uuid4()
        role = await role_service.create(
            db_session,
            obj_in=role_in,
            created_by=fake_uuid,
        )

        # 2. Assign to User
        # Need to create User manually or via service, avoiding circular deps if possible
        # Import local to avoid top-level issues

        user = AdminUser(
            username="role_user",
            email="role@user.com",
            full_name="Role User",
            hashed_password="hash",
            role_id=role.id,
        )
        # Note: created_by/updated_by for User might be optional or string?
        # Check User model? User model created_by is NOT defined in the snippet I saw earlier (except via mixin?)
        # Let's assume defaults work.

        db_session.add(user)
        await db_session.commit()  # Commit to persistent store relation

        # We need to refresh role to see the user relation?
        # Role.users is lazy="selectin", so await refresh is good.
        await db_session.refresh(role, ["users"])

        # Test
        with pytest.raises(ValueError, match="Role is assigned to users"):
            await role_service.safe_delete(db_session, role.id)

    async def test_safe_delete_success(self, db_session: AsyncSession) -> None:
        """Test successful deletion of unused non-system role."""
        # Setup
        role_in = RoleCreate(
            name="Delete Me",
            slug="delete_me",
            description="To be deleted",
        )
        fake_uuid = uuid.uuid4()
        role = await role_service.create(
            db_session,
            obj_in=role_in,
            created_by=fake_uuid,
        )

        # Test
        await role_service.safe_delete(db_session, role.id)

        # Verify
        deleted = await role_service.get(db_session, role.id)
        assert deleted is None
