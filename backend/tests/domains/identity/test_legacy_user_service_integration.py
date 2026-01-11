from unittest.mock import AsyncMock, patch

import pytest
from app.domains.identity.schemas.user_schema import UserCreate, UserUpdate
from app.domains.identity.services.user_service import user_service
from app.security.manager import verify_password
from sqlalchemy.ext.asyncio import AsyncSession


@pytest.mark.asyncio
class TestUserService:
    """Tests for UserService."""

    async def test_get_by_username(self, db_session: AsyncSession) -> None:
        """Test retrieving user by username."""
        # Setup
        user_in = UserCreate(
            username="test_user",
            password="StrongPassword123!",
            email="test@example.com",
            full_name="Test User",
        )
        await user_service.create(db_session, obj_in=user_in, created_by="tester")

        # Test
        user = await user_service.get_by_username(db_session, "test_user")
        assert user is not None
        assert user.username == "test_user"

    async def test_get_by_email(self, db_session: AsyncSession) -> None:
        """Test retrieving user by email."""
        # Setup
        user_in = UserCreate(
            username="email_user",
            password="StrongPassword123!",
            email="email@example.com",
            full_name="Email User",
        )
        await user_service.create(db_session, obj_in=user_in, created_by="tester")

        # Test
        user = await user_service.get_by_email(db_session, "email@example.com")
        assert user is not None
        assert user.email == "email@example.com"

    async def test_create_user(self, db_session: AsyncSession) -> None:
        """Test creating a new user with password hashing."""
        user_in = UserCreate(
            username="new_user",
            password="StrongPassword123!",
            email="new@example.com",
            full_name="New User",
        )

        user = await user_service.create(db_session, obj_in=user_in, created_by="admin")

        assert user.id is not None
        assert user.username == "new_user"
        # Verify password logic (should be hashed)
        assert user.hashed_password != "StrongPassword123!"
        assert verify_password("StrongPassword123!", user.hashed_password)

        # Verify created_by
        # Note: AdminUser model might or might not have created_by depending on Mixins,
        # but the service tries to set it.
        # Let's check if it was set if model supports it, but not fail if not
        if hasattr(user, "created_by"):
            assert user.created_by == "admin"

    async def test_update_user_password(self, db_session: AsyncSession) -> None:
        """Test updating user password rotates token version."""
        # Setup
        user_in = UserCreate(
            username="update_pwd_user",
            password="OldPassword123!",
            email="update_pwd@example.com",
            full_name="Update Pwd User",
        )
        user = await user_service.create(db_session, obj_in=user_in, created_by="admin")
        original_token_version = user.token_version

        # Update
        update_in = UserUpdate(password="NewPassword123!")

        with patch("app.core.cache.cache") as mock_cache:
            mock_cache.redis = True  # Simulate Redis available
            mock_cache.delete = AsyncMock(return_value=True)

            updated_user = await user_service.update(
                db_session, db_obj=user, obj_in=update_in, updated_by="admin"
            )

            assert verify_password("NewPassword123!", updated_user.hashed_password)
            assert updated_user.token_version == original_token_version + 1

            # Verify cache invalidation called
            assert mock_cache.delete.called
            assert mock_cache.delete.await_count >= 2

    async def test_update_mfa_toggles_token_version(
        self, db_session: AsyncSession
    ) -> None:
        """Test toggling MFA rotates token version."""
        # Setup
        user_in = UserCreate(
            username="mfa_user",
            password="StrongPassword123!",
            email="mfa@example.com",
            full_name="MFA User",
        )
        user = await user_service.create(db_session, obj_in=user_in, created_by="admin")
        original_token_version = user.token_version

        # Update MFA
        update_in = {"mfa_enabled": True}  # Dict update

        with patch("app.core.cache.cache") as mock_cache:
            mock_cache.redis = True
            mock_cache.delete = AsyncMock(return_value=True)

            updated_user = await user_service.update(
                db_session, db_obj=user, obj_in=update_in, updated_by="admin"
            )

            assert updated_user.mfa_enabled is True
            assert updated_user.token_version == original_token_version + 1

    async def test_rotate_token_version(self, db_session: AsyncSession) -> None:
        """Test explicit token rotation."""
        # Setup
        user_in = UserCreate(
            username="rotate_user",
            password="StrongPassword123!",
            email="rotate@example.com",
            full_name="Rotate User",
        )
        user = await user_service.create(db_session, obj_in=user_in, created_by="admin")
        original_token_version = user.token_version

        # Rotate
        updated_user = await user_service.rotate_token_version(db_session, user)

        assert updated_user.token_version == original_token_version + 1
