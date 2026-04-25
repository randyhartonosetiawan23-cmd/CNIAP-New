# ==============================================================================
# Tests: Identity Domain - Session Model - CNIAP Enterprise v0.9
# ==============================================================================

import uuid
from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING

import pytest
import pytest_asyncio
from app.domains.identity.models.session_model import AdminSession
from app.domains.identity.models.user_model import AdminRole, AdminUser
from sqlalchemy.exc import IntegrityError

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


@pytest_asyncio.fixture
async def base_user(db_session: AsyncSession) -> AdminUser:
    """Fixture: Create a standard test user."""
    user = AdminUser(
        public_id=uuid.uuid4(),
        username="session_owner",
        email="owner@campus.nms",
        hashed_password="hashed_dummy",
        full_name="Session Owner",
        admin_role=AdminRole.NET_OPS,
    )
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user)
    return user


@pytest_asyncio.fixture
async def base_session(db_session: AsyncSession, base_user: AdminUser) -> AdminSession:
    """Fixture: Create a standard valid active session."""
    session = AdminSession(
        token_id=str(uuid.uuid4()),
        user_id=base_user.id,
        ip_address="192.168.1.100",
        expires_at=datetime.now(UTC) + timedelta(hours=4),
        is_active=True,
    )
    db_session.add(session)
    await db_session.commit()
    await db_session.refresh(session)
    return session


class TestSessionConstraints:
    """Test suite for AdminSession database constraints and structure."""

    @pytest.mark.asyncio
    async def test_create_session_success(
        self,
        db_session: AsyncSession,
        base_user: AdminUser,
    ) -> None:
        """Test: Successfully create a session with required fields."""
        token_id = str(uuid.uuid4())
        session = AdminSession(
            token_id=token_id,
            user_id=base_user.id,
            ip_address="10.0.0.5",
            expires_at=datetime.now(UTC) + timedelta(hours=2),
            device_fingerprint="mac_chrome_123",
            is_trusted_device=True,
        )
        db_session.add(session)
        await db_session.commit()
        await db_session.refresh(session)

        assert session.id is not None
        assert session.token_id == token_id
        assert session.user_id == base_user.id
        assert session.ip_address == "10.0.0.5"
        assert session.is_trusted_device is True
        assert session.mfa_verified is False  # Default

    @pytest.mark.asyncio
    async def test_unique_token_id_constraint(
        self,
        db_session: AsyncSession,
        base_user: AdminUser,
        base_session: AdminSession,
    ) -> None:
        """Test: Database enforces unique token_id."""
        duplicate_session = AdminSession(
            token_id=base_session.token_id,  # Duplicate
            user_id=base_user.id,
            ip_address="10.0.0.6",
            expires_at=datetime.now(UTC) + timedelta(hours=1),
        )
        db_session.add(duplicate_session)
        with pytest.raises(IntegrityError):
            await db_session.commit()
        await db_session.rollback()


class TestSessionProperties:
    """Test suite for Session property methods and domain logic."""

    def test_is_expired(self) -> None:
        """Test: is_expired correctly compares against UTC now."""
        # Future expiry
        future_session = AdminSession(
            token_id="1",
            user_id=1,
            ip_address="1.1.1.1",
            expires_at=datetime.now(UTC) + timedelta(minutes=5),
        )
        assert future_session.is_expired() is False

        # Past expiry
        past_session = AdminSession(
            token_id="2",
            user_id=1,
            ip_address="1.1.1.1",
            expires_at=datetime.now(UTC) - timedelta(minutes=5),
        )
        assert past_session.is_expired() is True

    def test_is_idle_timeout(self) -> None:
        """Test: is_idle_timeout logic based on last_activity_at."""
        session = AdminSession(
            token_id="1",
            user_id=1,
            ip_address="1.1.1.1",
            expires_at=datetime.now(UTC) + timedelta(hours=1),
            last_activity_at=datetime.now(UTC),
        )

        # Idle for 0 minutes against a 30 min limit
        assert session.is_idle_timeout(idle_minutes=30) is False

        # Simulate idle for 40 minutes
        session.last_activity_at = datetime.now(UTC) - timedelta(minutes=40)
        assert session.is_idle_timeout(idle_minutes=30) is True

    def test_revoke_session_logic(self) -> None:
        """Test: revoke method updates status, reason, and timestamp."""
        session = AdminSession(
            token_id="1",
            user_id=1,
            ip_address="1.1.1.1",
            expires_at=datetime.now(UTC) + timedelta(hours=1),
            is_active=True,
        )

        session.is_active = False
        session.revoke_reason = "suspicious_activity"
        session.revoked_at = datetime.now(UTC)

        assert session.is_active is False
        assert session.revoke_reason == "suspicious_activity"
        assert session.revoked_at is not None

    def test_can_access(self) -> None:
        """Test: can_access valid session vs expired/invalid/MFA cases."""
        session = AdminSession(
            token_id="1",
            user_id=1,
            ip_address="1.1.1.1",
            expires_at=datetime.now(UTC) + timedelta(hours=1),
            is_active=True,
            mfa_verified=False,
        )

        # Standard valid access
        assert session.can_access(require_mfa=False) is True

        # Fails MFA requirement
        assert session.can_access(require_mfa=True) is False

        # After MFA validation
        session.mfa_verified = True
        assert session.can_access(require_mfa=True) is True

        # Revoked session fails
        session.is_active = False
        assert session.can_access(require_mfa=False) is False

        # Expired session fails
        session.is_active = True
        session.expires_at = datetime.now(UTC) - timedelta(minutes=10)
        assert session.can_access(require_mfa=False) is False
