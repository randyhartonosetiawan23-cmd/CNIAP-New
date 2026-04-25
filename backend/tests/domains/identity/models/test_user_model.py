# ==============================================================================
# Tests: Identity Domain - AdminUser Model - CNIAP Enterprise v0.9
# ==============================================================================

import uuid
from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING

import pytest
import pytest_asyncio
from app.domains.identity.models.role_model import AdminRole
from app.domains.identity.models.user_model import AdminUser
from sqlalchemy.exc import IntegrityError
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


@pytest_asyncio.fixture
async def base_user(db_session: AsyncSession) -> AdminUser:
    """Fixture: Create a standard test user."""
    user = AdminUser(
        public_id=uuid.uuid4(),
        username="testuser_base",
        email="base@campus.nms",
        hashed_password="hashed_dummy_password",
        full_name="Base Test User",
        admin_role=AdminRole.NET_OPS,
    )
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user)
    return user


class TestAdminUserConstraints:
    """Test suite for AdminUser database constraints and defaults."""

    @pytest.mark.asyncio
    async def test_create_user_success(self, db_session: AsyncSession) -> None:
        """Test: Successfully create a user with all required fields."""
        new_user = AdminUser(
            public_id=uuid.uuid4(),
            username="valid_user",
            email="valid@campus.nms",
            hashed_password="hashed_dummy",
            full_name="Valid User",
            admin_role=AdminRole.SUPER_ADMIN,
        )
        db_session.add(new_user)
        await db_session.commit()
        await db_session.refresh(new_user)

        assert new_user.id is not None
        assert new_user.username == "valid_user"
        # Test defaults
        assert new_user.is_active is True
        assert new_user.is_deleted is False
        assert new_user.failed_login_count == 0
        assert new_user.mfa_enabled is False
        assert new_user.version == 1

    @pytest.mark.asyncio
    async def test_unique_username_constraint(
        self,
        db_session: AsyncSession,
        base_user: AdminUser,
    ) -> None:
        """Test: Database enforces unique username."""
        duplicate_user = AdminUser(
            public_id=uuid.uuid4(),
            username=base_user.username,  # Duplicate
            email="different@campus.nms",
            hashed_password="hash",
            full_name="Duplicate Name",
            admin_role=AdminRole.NET_OPS,
        )
        db_session.add(duplicate_user)
        with pytest.raises(IntegrityError):
            await db_session.commit()
        await db_session.rollback()

    @pytest.mark.asyncio
    async def test_unique_email_constraint(
        self,
        db_session: AsyncSession,
        base_user: AdminUser,
    ) -> None:
        """Test: Database enforces unique email."""
        duplicate_user = AdminUser(
            public_id=uuid.uuid4(),
            username="different_username",
            email=base_user.email,  # Duplicate
            hashed_password="hash",
            full_name="Duplicate Email",
            admin_role=AdminRole.NET_OPS,
        )
        db_session.add(duplicate_user)
        with pytest.raises(IntegrityError):
            await db_session.commit()
        await db_session.rollback()

    @pytest.mark.asyncio
    async def test_soft_delete(
        self,
        db_session: AsyncSession,
        base_user: AdminUser,
    ) -> None:
        """Test: Soft delete does not remove the record but sets is_deleted=True."""
        base_user.is_deleted = True
        db_session.add(base_user)
        await db_session.commit()

        # Query directly to bypass any service-level filters
        stmt = select(AdminUser).where(AdminUser.id == base_user.id)
        result = await db_session.execute(stmt)
        user_in_db = result.scalar_one()

        assert user_in_db.is_deleted is True
        assert user_in_db.is_active is True  # DB state check


class TestAdminUserProperties:
    """Test suite for AdminUser property methods and domain logic."""

    def test_is_superuser_property(self) -> None:
        """Test: is_superuser property logic."""
        super_admin = AdminUser(
            username="super",
            email="s@a.c",
            admin_role=AdminRole.SUPER_ADMIN,
        )
        admin = AdminUser(username="admin", email="a@a.c", admin_role=AdminRole.NET_OPS)

        assert super_admin.is_superuser is True
        assert admin.is_superuser is False

    def test_is_locked_property(self) -> None:
        """Test: is_locked property logic based on locked_until."""
        user = AdminUser(username="locked_user", email="l@a.c")

        # Not locked initially
        assert user.is_locked is False

        # Locked in the future
        user.locked_until = datetime.now(UTC) + timedelta(minutes=15)
        assert user.is_locked is True

        # Lock expired in the past
        user.locked_until = datetime.now(UTC) - timedelta(minutes=5)
        assert user.is_locked is False

    def test_can_login_property(self) -> None:
        """Test: can_login requires active and not locked and not deleted."""
        user = AdminUser(
            username="user",
            email="u@a.c",
            is_active=True,
            is_deleted=False,
        )
        assert user.can_login() is True

        user.is_active = False
        assert user.can_login() is False

        user.is_active = True
        user.is_deleted = True
        assert user.can_login() is False

        # Reset and mock lock
        user.is_deleted = False
        user.locked_until = datetime.now(UTC) + timedelta(minutes=15)
        assert user.can_login() is False

    @pytest.mark.asyncio
    async def test_register_login_failure(
        self,
        db_session: AsyncSession,
        base_user: AdminUser,
    ) -> None:
        """Test: Domain logic for registering login failure and locking."""
        initial_count = base_user.failed_login_count

        base_user.register_login_failure(max_attempts=3, lock_minutes=15)
        assert base_user.failed_login_count == initial_count + 1
        assert base_user.locked_until is None

        base_user.register_login_failure(max_attempts=3, lock_minutes=15)
        assert base_user.failed_login_count == initial_count + 2
        assert base_user.locked_until is None

        # 3rd failure locks the account
        base_user.register_login_failure(max_attempts=3, lock_minutes=15)
        assert base_user.failed_login_count == initial_count + 3
        assert base_user.locked_until is not None
        assert base_user.is_locked is True

    @pytest.mark.asyncio
    async def test_register_login_success(
        self,
        db_session: AsyncSession,
        base_user: AdminUser,
    ) -> None:
        """Test: Domain logic for successful login resets counters."""
        base_user.failed_login_count = 5
        base_user.locked_until = datetime.now(UTC) + timedelta(minutes=10)

        base_user.register_login_success()

        assert base_user.failed_login_count == 0
        assert base_user.locked_until is None
        assert base_user.last_login_at is not None

    def test_register_login_success_with_ip(self) -> None:
        """Test: register_login_success records IP address when provided."""
        user = AdminUser(username="user", email="u@b.c")
        user.register_login_success(ip="10.0.0.1")
        assert user.last_login_ip == "10.0.0.1"

    def test_has_perm_superuser_bypasses_role(self) -> None:
        """Test: Superuser always returns True for any permission."""
        user = AdminUser(
            username="su",
            email="su@a.c",
            admin_role=AdminRole.SUPER_ADMIN,
        )
        # No role_obj set, but superuser bypasses check
        assert user.has_perm("radius:read") is True
        assert user.has_perm("iam:write") is True

    def test_has_perm_no_role_returns_false(self) -> None:
        """Test: Non-superuser with no role_obj returns False."""
        user = AdminUser(
            username="viewer",
            email="v@a.c",
            admin_role=AdminRole.VIEWER,
        )
        # role_obj is None
        assert user.has_perm("radius:read") is False

    def test_mark_password_changed_clears_flags(self) -> None:
        """Test: mark_password_changed resets both require_password_change and must_rotate_password."""
        user = AdminUser(
            username="pw_user",
            email="pw@a.c",
            require_password_change=True,
            must_rotate_password=True,
        )
        user.mark_password_changed()

        assert user.require_password_change is False
        assert user.must_rotate_password is False
        # Timestamp should be refreshed
        assert user.password_changed_at is not None
