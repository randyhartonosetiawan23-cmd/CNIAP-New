"""
Tests for identity/services/session_service.py — AdminSession lifecycle.
Covers: create_session, validate_session, revoke_session, revoke_all_user_sessions,
        get_user_sessions, cleanup_expired_sessions, update_activity.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING

import pytest
from app.domains.identity.models.session_model import AdminSession
from app.domains.identity.services.session_service import (
    SessionService,
    session_service,
)

if TYPE_CHECKING:
    from app.domains.identity.models.user_model import AdminUser
    from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# HELPERS
# ==============================================================================


async def create_test_session(
    db_session: AsyncSession,
    user: AdminUser,
    *,
    is_active: bool = True,
    expires_offset_hours: int = 8,
) -> AdminSession:
    """Helper to create a real AdminSession in the test database."""
    svc = SessionService()
    token_id = svc.generate_token_id()

    admin_session = AdminSession(
        token_id=token_id,
        user_id=user.id,
        ip_address="10.0.0.1",
        user_agent="pytest/1.0",
        is_active=is_active,
        expires_at=datetime.now(UTC) + timedelta(hours=expires_offset_hours),
    )
    db_session.add(admin_session)
    await db_session.commit()
    await db_session.refresh(admin_session)
    return admin_session


# ==============================================================================
# GENERATE TOKEN ID
# ==============================================================================


class TestGenerateTokenId:
    def test_token_id_is_unique(self):
        ids = {session_service.generate_token_id() for _ in range(100)}
        assert len(ids) == 100

    def test_token_id_length(self):
        token_id = session_service.generate_token_id()
        assert 20 <= len(token_id) <= 64


# ==============================================================================
# CREATE SESSION
# ==============================================================================


class TestCreateSession:
    @pytest.mark.asyncio
    async def test_create_basic_session(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = SessionService()

        admin_session = await svc.create_session(
            db_session,
            user=superuser,
            ip_address="10.0.0.1",
        )

        assert admin_session is not None
        assert admin_session.user_id == superuser.id
        assert admin_session.ip_address == "10.0.0.1"
        assert admin_session.is_active is True
        assert admin_session.expires_at > datetime.now(UTC)

    @pytest.mark.asyncio
    async def test_create_session_with_device(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = SessionService()

        admin_session = await svc.create_session(
            db_session,
            user=superuser,
            ip_address="10.0.0.1",
            user_agent="Chrome/120",
            device_fingerprint="fp_abc123",
            device_name="Chrome on Linux",
        )

        assert admin_session.user_agent == "Chrome/120"
        assert admin_session.device_fingerprint == "fp_abc123"
        assert admin_session.device_name == "Chrome on Linux"

    @pytest.mark.asyncio
    async def test_create_session_with_mfa_verified(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = SessionService()

        admin_session = await svc.create_session(
            db_session,
            user=superuser,
            ip_address="10.0.0.1",
            mfa_verified=True,
        )

        assert admin_session.mfa_verified is True
        assert admin_session.mfa_verified_at is not None

    @pytest.mark.asyncio
    async def test_create_session_custom_max_age(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = SessionService()

        admin_session = await svc.create_session(
            db_session,
            user=superuser,
            ip_address="10.0.0.1",
            max_age_hours=24,
        )

        expected_expiry = datetime.now(UTC) + timedelta(hours=24)
        diff = abs((admin_session.expires_at - expected_expiry).total_seconds())
        assert diff < 5  # Allow 5s tolerance


# ==============================================================================
# VALIDATE SESSION
# ==============================================================================


class TestValidateSession:
    @pytest.mark.asyncio
    async def test_validate_active_session(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = SessionService()
        admin_session = await create_test_session(db_session, superuser)

        result = await svc.validate_session(db_session, admin_session.token_id)
        assert result is not None
        assert result.token_id == admin_session.token_id

    @pytest.mark.asyncio
    async def test_validate_expired_session_returns_none(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = SessionService()
        admin_session = await create_test_session(
            db_session,
            superuser,
            expires_offset_hours=-1,  # Already expired
        )

        result = await svc.validate_session(db_session, admin_session.token_id)
        assert result is None

    @pytest.mark.asyncio
    async def test_validate_revoked_session_returns_none(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = SessionService()
        admin_session = await create_test_session(
            db_session,
            superuser,
            is_active=False,
        )

        result = await svc.validate_session(db_session, admin_session.token_id)
        assert result is None

    @pytest.mark.asyncio
    async def test_validate_nonexistent_token_returns_none(
        self,
        db_session: AsyncSession,
    ):
        svc = SessionService()
        result = await svc.validate_session(db_session, "nonexistent-token-id")
        assert result is None

    @pytest.mark.asyncio
    async def test_validate_session_requires_mfa(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = SessionService()
        # Session WITHOUT mfa_verified
        admin_session = await create_test_session(db_session, superuser)

        result = await svc.validate_session(
            db_session,
            admin_session.token_id,
            require_mfa=True,
        )
        assert result is None  # MFA not verified → blocked


# ==============================================================================
# REVOKE SESSION
# ==============================================================================


class TestRevokeSession:
    @pytest.mark.asyncio
    async def test_revoke_session_by_id(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = SessionService()
        admin_session = await create_test_session(db_session, superuser)

        revoked = await svc.revoke_session(db_session, admin_session.id, "logout")

        assert revoked is not None
        assert revoked.is_active is False
        assert revoked.revoke_reason == "logout"
        assert revoked.revoked_at is not None

    @pytest.mark.asyncio
    async def test_revoke_nonexistent_session_returns_none(
        self,
        db_session: AsyncSession,
    ):
        svc = SessionService()
        result = await svc.revoke_session(db_session, 999999, "logout")
        assert result is None

    @pytest.mark.asyncio
    async def test_revoke_all_user_sessions(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = SessionService()

        # Create 3 sessions for superuser
        await create_test_session(db_session, superuser)
        await create_test_session(db_session, superuser)
        await create_test_session(db_session, superuser)

        revoked_count = await svc.revoke_all_user_sessions(
            db_session,
            superuser.id,
            "password_change",
        )

        assert revoked_count >= 3

    @pytest.mark.asyncio
    async def test_revoke_all_excludes_current_session(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = SessionService()

        s1 = await create_test_session(db_session, superuser)
        await create_test_session(db_session, superuser)

        # Exclude s1 (the "current" session)
        revoked_count = await svc.revoke_all_user_sessions(
            db_session,
            superuser.id,
            "security_event",
            exclude_session_id=s1.id,
        )

        assert revoked_count >= 1  # At least s2 revoked

        # s1 should still be active
        await db_session.refresh(s1)
        assert s1.is_active is True


# ==============================================================================
# GET USER SESSIONS
# ==============================================================================


class TestGetUserSessions:
    @pytest.mark.asyncio
    async def test_get_all_sessions(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = SessionService()

        await create_test_session(db_session, superuser)
        await create_test_session(db_session, superuser, is_active=False)

        sessions = await svc.get_user_sessions(db_session, superuser.id)
        assert len(sessions) >= 2

    @pytest.mark.asyncio
    async def test_get_active_sessions_only(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = SessionService()

        await create_test_session(db_session, superuser)
        revoked = await create_test_session(db_session, superuser, is_active=False)

        sessions = await svc.get_user_sessions(
            db_session,
            superuser.id,
            active_only=True,
        )
        active_ids = [s.id for s in sessions]
        assert revoked.id not in active_ids
        assert all(s.is_active is True for s in sessions)


# ==============================================================================
# UPDATE ACTIVITY
# ==============================================================================


class TestUpdateActivity:
    @pytest.mark.asyncio
    async def test_update_activity_refreshes_timestamp(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = SessionService()
        admin_session = await create_test_session(db_session, superuser)

        original_activity = admin_session.last_activity_at

        import asyncio

        await asyncio.sleep(0.1)  # Ensure time passes

        await svc.update_activity(db_session, admin_session)

        await db_session.refresh(admin_session)
        assert admin_session.last_activity_at >= original_activity


# ==============================================================================
# CLEANUP EXPIRED SESSIONS
# ==============================================================================


class TestCleanupExpiredSessions:
    @pytest.mark.asyncio
    async def test_cleanup_marks_expired_as_inactive(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = SessionService()

        # Create an expired session
        expired = await create_test_session(
            db_session,
            superuser,
            expires_offset_hours=-2,
        )
        active = await create_test_session(
            db_session,
            superuser,
            expires_offset_hours=8,
        )

        count = await svc.cleanup_expired_sessions(db_session)
        assert count >= 1  # At least one expired session cleaned up

        await db_session.refresh(expired)
        await db_session.refresh(active)

        assert expired.is_active is False
        assert active.is_active is True
