"""
Tests for identity/services/password_service.py — OWASP ASVS V2.1 Compliance.
Covers: validate_password_strength, check_password_history, change_password,
        generate_reset_token, validate_reset_token, reset_password_with_token.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING
from unittest.mock import MagicMock, patch

import pytest
from app.domains.identity.services.password_service import (
    PasswordReuseError,
    PasswordService,
    PasswordStrengthError,
)

if TYPE_CHECKING:
    from app.domains.identity.models.user_model import AdminUser
    from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# HELPERS
# ==============================================================================


def make_mock_user(
    user_id: int = 1,
    username: str = "admin",
    hashed_password: str | None = None,
) -> MagicMock:
    from app.security.manager import get_password_hash

    user = MagicMock()
    user.id = user_id
    user.username = username
    user.email = f"{username}@test.local"
    user.hashed_password = hashed_password or get_password_hash("OldPassword123!")
    user.password_changed_at = None
    user.require_password_change = False
    user.must_rotate_password = False
    return user


# ==============================================================================
# PASSWORD STRENGTH VALIDATION
# ==============================================================================


class TestPasswordStrength:
    """OWASP ASVS V2.1.1 (strength) and V2.1.7 (12-char minimum)."""

    def test_valid_strong_password(self):
        # Should not raise
        PasswordService.validate_password_strength("StrongPass123!")

    def test_too_short_raises(self):
        with pytest.raises(PasswordStrengthError, match="12 characters"):
            PasswordService.validate_password_strength("Short1!")

    def test_no_uppercase_raises(self):
        with pytest.raises(PasswordStrengthError, match="uppercase"):
            PasswordService.validate_password_strength("lowercase123!!!!!")

    def test_no_lowercase_raises(self):
        with pytest.raises(PasswordStrengthError, match="lowercase"):
            PasswordService.validate_password_strength("UPPERCASE123!!!!!")

    def test_no_digit_raises(self):
        with pytest.raises(PasswordStrengthError, match="digit"):
            PasswordService.validate_password_strength("NoDigitsHere!!!!!")

    def test_no_special_char_raises(self):
        with pytest.raises(PasswordStrengthError, match="special"):
            PasswordService.validate_password_strength("NoSpecialChar1234")

    def test_passphrase_with_all_requirements(self):
        # Long, complex passphrase: should pass
        PasswordService.validate_password_strength("Correct-Horse-Battery-Staple9!")

    def test_empty_password_raises(self):
        with pytest.raises(PasswordStrengthError):
            PasswordService.validate_password_strength("")

    def test_too_long_raises(self):
        with pytest.raises(PasswordStrengthError, match="not exceed"):
            PasswordService.validate_password_strength("A" * 256)

    def test_common_pattern_raises(self):
        with pytest.raises(PasswordStrengthError, match="common pattern"):
            PasswordService.validate_password_strength("Monkey123!@#")


# ==============================================================================
# PASSWORD HISTORY
# ==============================================================================


class TestPasswordHistory:
    @pytest.mark.asyncio
    async def test_password_not_in_history_returns_false(
        self,
        db_session: AsyncSession,
    ):
        svc = PasswordService()
        user = make_mock_user(user_id=9001)

        # No history in DB → should return False (not reused)
        reused = await svc.check_password_history(db_session, user.id, "BrandNewPass1!")
        assert reused is False

    @pytest.mark.asyncio
    async def test_previously_used_password_detected(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        """Create a user and password history, then check for reuse."""
        from app.domains.identity.models.password_model import PasswordHistory
        from app.security.manager import get_password_hash

        old_password = "OldPassword123!"
        hashed = get_password_hash(old_password)

        # Insert history directly using correct field names
        history = PasswordHistory(user_id=superuser.id, password_hash=hashed)
        db_session.add(history)
        await db_session.commit()

        svc = PasswordService()
        reused = await svc.check_password_history(
            db_session,
            superuser.id,
            old_password,
        )
        assert reused is True


# ==============================================================================
# CHANGE PASSWORD
# ==============================================================================


class TestChangePassword:
    @pytest.mark.asyncio
    async def test_change_password_success(self, db_session: AsyncSession):
        """Test full password change flow with history tracking."""
        from app.domains.identity.models.user_model import AdminUser
        from app.security.manager import get_password_hash

        user = AdminUser(
            username="pw_change_test",
            email="pw_change@test.local",
            full_name="PW Change Test",
            hashed_password=get_password_hash("OldPassword123!"),
        )
        db_session.add(user)
        await db_session.commit()
        await db_session.refresh(user)

        svc = PasswordService()
        await svc.change_password(
            db_session,
            user,
            "NewStrongPass456@",
            changed_by="self",
            changed_from_ip="10.0.0.1",
        )

        await db_session.refresh(user)
        from app.security.manager import verify_password

        assert verify_password("NewStrongPass456@", user.hashed_password) is True
        assert user.password_changed_at is not None

    @pytest.mark.asyncio
    async def test_change_password_reuse_fails(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        """Reusing a previously changed password should raise PasswordReuseError."""
        svc = PasswordService()
        # First change: A → B (saves A's hash to history)
        await svc.change_password(db_session, superuser, "NewStrongPass456@")

        # Second change: B → C (saves B's hash to history)
        await svc.change_password(db_session, superuser, "AnotherPass789!")

        # Third attempt: try to reuse B — should be in history → raise PasswordReuseError
        with pytest.raises(PasswordReuseError):
            await svc.change_password(db_session, superuser, "NewStrongPass456@")

    @pytest.mark.asyncio
    async def test_change_password_weak_fails(self, db_session: AsyncSession):
        """Weak password should raise PasswordStrengthError."""
        from app.domains.identity.models.user_model import AdminUser
        from app.security.manager import get_password_hash

        user = AdminUser(
            username="pw_weak_test",
            email="pw_weak@test.local",
            full_name="PW Weak Test",
            hashed_password=get_password_hash("CurrentPassword1!"),
        )
        db_session.add(user)
        await db_session.commit()
        await db_session.refresh(user)

        svc = PasswordService()
        with pytest.raises(PasswordStrengthError):
            await svc.change_password(db_session, user, "weak")

    @pytest.mark.asyncio
    async def test_change_password_first_time(self, db_session: AsyncSession):
        """Branch coverage: setting password for user with no previous password."""
        from app.domains.identity.models.user_model import AdminUser

        user = AdminUser(
            username="first_pw_test",
            email="first@test.local",
            full_name="First PW Test",
            hashed_password="",  # Simulate empty
        )
        db_session.add(user)
        await db_session.commit()

        svc = PasswordService()
        await svc.change_password(db_session, user, "StrongPass123!@#")
        assert user.hashed_password != ""

    @pytest.mark.asyncio
    async def test_change_password_db_error_rollback(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = PasswordService()
        with patch.object(db_session, "commit", side_effect=Exception("DB FAIL")):
            with pytest.raises(Exception, match="DB FAIL"):
                await svc.change_password(db_session, superuser, "NewStrongPass456@")


# ==============================================================================
# CLEANUP HISTORY
# ==============================================================================


class TestCleanupHistory:
    @pytest.mark.asyncio
    async def test_cleanup_old_history(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        from app.domains.identity.models.password_model import PasswordHistory

        svc = PasswordService()
        # Add 30 history entries (limit is 24)
        for i in range(30):
            h = PasswordHistory(
                user_id=superuser.id,
                password_hash=f"hash_{i}",
                changed_at=datetime.now(UTC) - timedelta(days=i),
            )
            db_session.add(h)
        await db_session.commit()

        deleted = await svc.cleanup_old_history(db_session)
        assert deleted == 6  # 30 - 24

    @pytest.mark.asyncio
    async def test_cleanup_db_error_rollback(self, db_session: AsyncSession):
        svc = PasswordService()
        with patch.object(db_session, "commit", side_effect=Exception("DB FAIL")):
            with pytest.raises(Exception, match="DB FAIL"):
                await svc.cleanup_old_history(db_session)


# ==============================================================================
# RESET TOKEN
# ==============================================================================


class TestResetToken:
    @pytest.mark.asyncio
    async def test_generate_reset_token(self, db_session: AsyncSession):
        from app.domains.identity.models.user_model import AdminUser
        from app.security.manager import get_password_hash

        user = AdminUser(
            username="reset_token_test",
            email="reset@test.local",
            full_name="Reset Token Test",
            hashed_password=get_password_hash("Password123!"),
        )
        db_session.add(user)
        await db_session.commit()
        await db_session.refresh(user)

        svc = PasswordService()
        token = await svc.generate_reset_token(
            db_session,
            user,
            requested_from_ip="10.0.0.1",
        )

        assert token is not None
        assert len(token.token) >= 32  # Security tokens must be at least 32 chars

    @pytest.mark.asyncio
    async def test_validate_valid_reset_token(self, db_session: AsyncSession):
        from app.domains.identity.models.user_model import AdminUser
        from app.security.manager import get_password_hash

        user = AdminUser(
            username="reset_validate_test",
            email="reset_v@test.local",
            full_name="Reset Validate Test",
            hashed_password=get_password_hash("Password123!"),
        )
        db_session.add(user)
        await db_session.commit()
        await db_session.refresh(user)

        svc = PasswordService()
        token = await svc.generate_reset_token(db_session, user)

        result = await svc.validate_reset_token(db_session, token.token)
        assert result is not None
        assert result.user_id == user.id

    @pytest.mark.asyncio
    async def test_validate_invalid_token_returns_none(self, db_session: AsyncSession):
        svc = PasswordService()
        result = await svc.validate_reset_token(db_session, "invalid_token_string_xyz")
        assert result is None

    @pytest.mark.asyncio
    async def test_reset_password_with_valid_token(self, db_session: AsyncSession):
        from app.domains.identity.models.user_model import AdminUser
        from app.security.manager import get_password_hash, verify_password

        user = AdminUser(
            username="reset_full_test",
            email="reset_full@test.local",
            full_name="Reset Full Test",
            hashed_password=get_password_hash("OldPassword123!"),
        )
        db_session.add(user)
        await db_session.commit()
        await db_session.refresh(user)

        svc = PasswordService()
        token = await svc.generate_reset_token(db_session, user)

        result = await svc.reset_password_with_token(
            db_session,
            token.token,
            "BrandNewPass789@",
            used_from_ip="10.0.0.1",
        )

        assert result is not None
        await db_session.refresh(user)
        assert verify_password("BrandNewPass789@", user.hashed_password) is True

    @pytest.mark.asyncio
    async def test_reset_password_with_invalid_token_returns_none(
        self,
        db_session: AsyncSession,
    ):
        svc = PasswordService()
        # Invalid token raises ValueError (expected) or returns None depending on implementation
        try:
            result = await svc.reset_password_with_token(
                db_session,
                "nonexistent_token",
                "NewPass123!",
            )
            assert result is None
        except ValueError:
            pass

    @pytest.mark.asyncio
    async def test_generate_reset_token_db_error(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = PasswordService()
        with patch.object(db_session, "commit", side_effect=Exception("DB FAIL")):
            with pytest.raises(Exception, match="DB FAIL"):
                await svc.generate_reset_token(db_session, superuser)

    @pytest.mark.asyncio
    async def test_reset_password_token_invalid_logged(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = PasswordService()
        # Create expired/used token
        token = await svc.generate_reset_token(db_session, superuser)
        token.used = True
        db_session.add(token)
        await db_session.commit()

        result = await svc.validate_reset_token(db_session, token.token)
        assert result is None

    @pytest.mark.asyncio
    async def test_reset_password_with_token_user_not_found(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = PasswordService()
        token = await svc.generate_reset_token(db_session, superuser)

        # Mock session.execute to return None for the user query
        mock_result = MagicMock()
        mock_result.scalars.return_value.first.return_value = None

        # We need to be careful with patching session.execute because it's used for tokens too.
        # It's better to patch the specific call within the method if possible,
        # but here we can just use a sid_effect that returns different things based on the query.

        orig_execute = db_session.execute

        async def side_effect(stmt, *args, **kwargs):
            # If it's the AdminUser query (simple check on table/model in stmt)
            if "admin_users" in str(stmt).lower() and "where" in str(stmt).lower():
                return mock_result
            return await orig_execute(stmt, *args, **kwargs)

        with patch.object(db_session, "execute", side_effect=side_effect):
            with pytest.raises(ValueError, match="User not found"):
                await svc.reset_password_with_token(
                    db_session,
                    token.token,
                    "NewStrongPass123!",
                )

    @pytest.mark.asyncio
    async def test_reset_password_with_token_db_error(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = PasswordService()
        token = await svc.generate_reset_token(db_session, superuser)

        with patch.object(db_session, "commit", side_effect=Exception("DB FAIL")):
            with pytest.raises(Exception, match="DB FAIL"):
                await svc.reset_password_with_token(
                    db_session,
                    token.token,
                    "NewStrongPass123!",
                )
