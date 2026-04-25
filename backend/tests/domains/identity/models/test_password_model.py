# ==============================================================================
# Tests: Identity Domain - Password Models - CNIAP Enterprise v0.9
# ==============================================================================

import uuid
from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING

import pytest
import pytest_asyncio
from app.domains.identity.models.password_model import (
    PasswordHistory,
    PasswordResetToken,
)
from app.domains.identity.models.user_model import AdminRole, AdminUser
from sqlalchemy.exc import IntegrityError

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


@pytest_asyncio.fixture
async def base_user_pw(db_session: AsyncSession) -> AdminUser:
    """Fixture: Create a standard test user for password history and tokens."""
    user = AdminUser(
        public_id=uuid.uuid4(),
        username="pw_owner",
        email="pw@campus.nms",
        hashed_password="hashed_dummy",
        full_name="Password Owner",
        admin_role=AdminRole.NET_OPS,
    )
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user)
    return user


class TestPasswordHistory:
    """Test suite for PasswordHistory model."""

    @pytest.mark.asyncio
    async def test_create_password_history(
        self,
        db_session: AsyncSession,
        base_user_pw: AdminUser,
    ) -> None:
        """Test: Successfully log a password change history."""
        history = PasswordHistory(
            user_id=base_user_pw.id,
            password_hash="new_hashed_password_v1",
            changed_by="admin_self",
            changed_from_ip="192.168.1.100",
        )
        db_session.add(history)
        await db_session.commit()
        await db_session.refresh(history)

        assert history.id is not None
        assert history.user_id == base_user_pw.id
        assert history.password_hash == "new_hashed_password_v1"
        assert history.changed_at is not None

    @pytest.mark.asyncio
    async def test_foreign_key_constraint(self, db_session: AsyncSession) -> None:
        """Test: Cannot link password history to non-existent user."""
        history = PasswordHistory(
            user_id=999999,  # Invalid
            password_hash="hash",
        )
        db_session.add(history)
        with pytest.raises(IntegrityError):
            await db_session.commit()
        await db_session.rollback()


class TestPasswordResetToken:
    """Test suite for PasswordResetToken model."""

    @pytest.mark.asyncio
    async def test_create_reset_token(
        self,
        db_session: AsyncSession,
        base_user_pw: AdminUser,
    ) -> None:
        """Test: Successfully create a password reset token."""
        token = PasswordResetToken(
            user_id=base_user_pw.id,
            token="secure_random_token_string",
            expires_at=datetime.now(UTC) + timedelta(minutes=15),
            requested_from_ip="10.0.0.2",
        )
        db_session.add(token)
        await db_session.commit()
        await db_session.refresh(token)

        assert token.id is not None
        assert token.user_id == base_user_pw.id
        assert token.token == "secure_random_token_string"
        assert token.used is False
        assert token.created_at is not None

    @pytest.mark.asyncio
    async def test_unique_token_constraint(
        self,
        db_session: AsyncSession,
        base_user_pw: AdminUser,
    ) -> None:
        """Test: Database enforces unique token string."""
        token1 = PasswordResetToken(
            user_id=base_user_pw.id,
            token="duplicate_token",
            expires_at=datetime.now(UTC) + timedelta(minutes=15),
        )
        token2 = PasswordResetToken(
            user_id=base_user_pw.id,
            token="duplicate_token",  # Duplicate
            expires_at=datetime.now(UTC) + timedelta(minutes=15),
        )
        db_session.add_all([token1, token2])
        with pytest.raises(IntegrityError):
            await db_session.commit()
        await db_session.rollback()

    def test_is_valid_property(self) -> None:
        """Test: is_valid domain logic checks used flag and expiry."""
        # 1. Valid token
        valid_token = PasswordResetToken(
            user_id=1,
            token="valid",
            expires_at=datetime.now(UTC) + timedelta(minutes=15),
            used=False,
        )
        assert valid_token.is_valid() is True

        # 2. Used token
        used_token = PasswordResetToken(
            user_id=1,
            token="used",
            expires_at=datetime.now(UTC) + timedelta(minutes=15),
            used=True,
        )
        assert used_token.is_valid() is False

        # 3. Expired token
        expired_token = PasswordResetToken(
            user_id=1,
            token="expired",
            expires_at=datetime.now(UTC) - timedelta(minutes=5),
            used=False,
        )
        assert expired_token.is_valid() is False
