"""
Tests for identity/services/user_service.py — AdminUser lifecycle and protection.
Covers: create, update, remove, get_by_username, get_by_email, rotate_token_version,
        and last_superuser_integrity protection.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest
from app.domains.identity.models.role_model import AdminRole, Role
from app.domains.identity.models.user_model import AdminUser
from app.domains.identity.schemas.user_schema import UserCreate, UserUpdate
from app.domains.identity.services.user_service import user_service
from pydantic import SecretStr
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# HELPERS
# ==============================================================================


async def ensure_super_role(db_session: AsyncSession) -> Role:
    """Ensure a Super Admin role exists in the database."""
    res = await db_session.execute(select(Role).where(Role.slug == "super_admin"))
    role = res.scalars().first()
    if not role:
        role = Role(
            name="Super Administrator",
            slug="super_admin",
            permissions=["*"],
            is_system=True,
        )
        db_session.add(role)
        await (
            db_session.flush()
        )  # Stay inside the test transaction; rollback will clean up
        await db_session.refresh(role)
    return role


# ==============================================================================
# LOOKUP TESTS
# ==============================================================================


class TestUserLookup:
    @pytest.mark.asyncio
    async def test_get_by_username(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        user = await user_service.get_by_username(db_session, superuser.username)
        assert user is not None
        assert user.id == superuser.id
        assert user.username == superuser.username

    @pytest.mark.asyncio
    async def test_get_by_email(self, db_session: AsyncSession, superuser: AdminUser):
        user = await user_service.get_by_email(db_session, superuser.email)
        assert user is not None
        assert user.id == superuser.id
        assert user.email == superuser.email

    @pytest.mark.asyncio
    async def test_lookup_nonexistent_returns_none(self, db_session: AsyncSession):
        assert await user_service.get_by_username(db_session, "missing_user") is None
        assert (
            await user_service.get_by_email(db_session, "missing@example.com") is None
        )


# ==============================================================================
# CREATE TESTS
# ==============================================================================


class TestUserCreate:
    @pytest.mark.asyncio
    async def test_create_user_success(self, db_session: AsyncSession):
        role = await ensure_super_role(db_session)
        user_in = UserCreate(
            username="new_admin",
            email="new@example.com",
            full_name="New Admin",
            password=SecretStr("StrongPass123!@#"),
            role_id=role.id,
        )

        user = await user_service.create(
            db_session,
            obj_in=user_in,
            created_by="tester",
        )

        assert user.id is not None
        assert user.username == "new_admin"
        assert user.hashed_password != "StrongPass123!@#"  # Must be hashed
        assert user.is_active is True

        # Verify in DB
        db_user = await db_session.get(AdminUser, user.id)
        assert db_user.email == "new@example.com"

    @pytest.mark.asyncio
    async def test_create_duplicate_username_fails(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        user_in = UserCreate(
            username=superuser.username,
            email="another@example.com",
            full_name="Duplicate",
            password=SecretStr("StrongPass123!@#"),
        )
        # Using pytest.raises(Exception) here but ideally it's IntegrityError
        try:
            await user_service.create(db_session, obj_in=user_in)
            await db_session.commit()
            pytest.fail("Should have raised IntegrityError")
        except Exception:
            await db_session.rollback()


# ==============================================================================
# UPDATE TESTS
# ==============================================================================


class TestUserUpdate:
    @pytest.mark.asyncio
    async def test_update_basic_info(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        update_in = UserUpdate(full_name="Updated Name", department="IT")
        updated = await user_service.update(
            db_session,
            db_obj=superuser,
            obj_in=update_in,
        )

        assert updated.full_name == "Updated Name"
        assert updated.department == "IT"

    @pytest.mark.asyncio
    async def test_update_password_rotates_token(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        old_version = superuser.token_version
        update_in = UserUpdate(password=SecretStr("NewStrongPass999!"))

        updated = await user_service.update(
            db_session,
            db_obj=superuser,
            obj_in=update_in,
        )

        assert updated.token_version == old_version + 1
        from app.security.manager import verify_password

        assert verify_password("NewStrongPass999!", updated.hashed_password) is True

    @pytest.mark.asyncio
    async def test_update_mfa_toggled_rotates_token(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        old_version = superuser.token_version
        # mfa_enabled is not in UserUpdate schema, use dict
        update_data = {"mfa_enabled": not superuser.mfa_enabled}

        updated = await user_service.update(
            db_session,
            db_obj=superuser,
            obj_in=update_data,
        )
        assert updated.token_version == old_version + 1

    @pytest.mark.asyncio
    async def test_update_protected_fields_ignored(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        # UserService explicitly pops protected fields from dict input
        update_data = {"id": 9999, "token_version": 500, "full_name": "Safe Name"}
        updated = await user_service.update(
            db_session,
            db_obj=superuser,
            obj_in=update_data,
        )

        assert updated.id != 9999
        assert updated.token_version != 500
        assert updated.full_name == "Safe Name"


# ==============================================================================
# INTEGRITY PROTECTION TESTS
# ==============================================================================


class TestUserIntegrity:
    @pytest.mark.asyncio
    async def test_cannot_deactivate_last_super_admin(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        # superuser fixture ensures there's only 1 super admin unless we add more
        update_in = UserUpdate(is_active=False)
        with pytest.raises(
            ValueError,
            match="Cannot deactivate the last active Super Administrator",
        ):
            await user_service.update(db_session, db_obj=superuser, obj_in=update_in)

    @pytest.mark.asyncio
    async def test_cannot_demote_last_super_admin(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        # admin_role is not in UserUpdate schema, use dict
        update_data = {"admin_role": AdminRole.VIEWER}
        with pytest.raises(
            ValueError,
            match="Cannot demote the last active Super Administrator",
        ):
            await user_service.update(db_session, db_obj=superuser, obj_in=update_data)

    @pytest.mark.asyncio
    async def test_can_deactivate_if_another_super_exists(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        # Create a second super admin
        role = await ensure_super_role(db_session)
        user2 = AdminUser(
            username="admin2",
            email="admin2@example.com",
            full_name="Admin Two",
            admin_role=AdminRole.SUPER_ADMIN,
            is_active=True,
            role_id=role.id,
            hashed_password="...",
        )
        db_session.add(user2)
        await db_session.flush()  # Don't commit; stay within test transaction

        # Now deactivating the first one should work
        update_in = UserUpdate(is_active=False)
        updated = await user_service.update(
            db_session,
            db_obj=superuser,
            obj_in=update_in,
        )
        assert updated.is_active is False


# ==============================================================================
# REMOVE TESTS
# ==============================================================================


class TestUserRemove:
    @pytest.mark.asyncio
    async def test_soft_remove_user(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        # Add another super admin first to allow removal of the first one
        role = await ensure_super_role(db_session)
        user2 = AdminUser(
            username="admin2",
            email="admin2@example.com",
            full_name="Admin Two",
            admin_role=AdminRole.SUPER_ADMIN,
            is_active=True,
            role_id=role.id,
            hashed_password="...",
        )
        db_session.add(user2)
        await db_session.flush()  # Don't commit; stay within test transaction

        removed = await user_service.remove(db_session, id=superuser.id)
        assert removed.is_deleted is True
        assert removed.deleted_at is not None

    @pytest.mark.asyncio
    async def test_cannot_remove_last_super_admin(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        with pytest.raises(
            ValueError,
            match="Cannot delete the last active Super Administrator",
        ):
            await user_service.remove(db_session, id=superuser.id)


# ==============================================================================
# SSO TESTS
# ==============================================================================


class TestUserSSO:
    @pytest.mark.asyncio
    async def test_create_sso_user(self, db_session: AsyncSession):
        await ensure_super_role(db_session)
        user = await user_service.create_sso_user(
            db_session,
            email="sso@example.com",
            username="sso_user",
            first_name="SSO",
            last_name="Test",
            role_slug="super_admin",
            sso_provider="google",
            sso_id="google-123",
        )

        assert user.email == "sso@example.com"
        assert user.sso_provider == "google"
        assert user.sso_id == "google-123"
        assert user.hashed_password == "!"  # Stub for SSO
        assert user.full_name == "SSO Test"


# ==============================================================================
# UTILITY TESTS
# ==============================================================================


class TestUserUtils:
    @pytest.mark.asyncio
    async def test_rotate_token_version(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        old_v = superuser.token_version
        updated = await user_service.rotate_token_version(db_session, db_obj=superuser)
        assert updated.token_version == old_v + 1
