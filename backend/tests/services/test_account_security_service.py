"""
Tests for identity/services/account_security_service.py
Covers: failed attempt tracking, lockout logic, successful login reset, and manual unlock.
"""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING

import pytest
from app.domains.identity.services.account_security_service import (
    AccountSecurityService,
)
from app.domains.observability.models.audit_model import AuditLog
from sqlmodel import select

if TYPE_CHECKING:
    from app.domains.identity.models.user_model import AdminUser
    from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# LOCKOUT LOGIC TESTS
# ==============================================================================


class TestAccountLockout:
    def test_is_locked_initially_false(self):
        svc = AccountSecurityService()
        assert svc.is_locked("testuser") is False

    @pytest.mark.asyncio
    async def test_record_failed_attempts_triggers_lockout(
        self,
        db_session: AsyncSession,
    ):
        svc = AccountSecurityService()
        # Assume threshold is 5 (default in settings)
        threshold = svc.max_attempts

        # 1 to threshold-1 attempts
        for i in range(1, threshold):
            res = await svc.record_failed_attempt(db_session, "testuser", "10.0.0.1")
            assert res["locked"] is False
            assert res["attempts"] == i
            assert res["remaining_attempts"] == threshold - i

        # The threshold-th attempt should lock
        res = await svc.record_failed_attempt(db_session, "testuser", "10.0.0.1")
        assert res["locked"] is True
        assert svc.is_locked("testuser") is True
        assert res["lockout_seconds"] > 0

    @pytest.mark.asyncio
    async def test_is_locked_expires_after_duration(self, db_session: AsyncSession):
        svc = AccountSecurityService()
        svc.lockout_duration = 1  # 1 second for testing

        # Trigger lockout
        threshold = svc.max_attempts
        for _ in range(threshold):
            await svc.record_failed_attempt(db_session, "testuser", "10.0.0.1")

        assert svc.is_locked("testuser") is True

        # Wait for expiry
        await asyncio.sleep(1.1)
        assert svc.is_locked("testuser") is False

    def test_get_lockout_remaining(self):
        svc = AccountSecurityService()
        # Mock a locked attempt
        from app.domains.identity.services.account_security_service import LoginAttempt

        future = datetime.now(UTC) + timedelta(minutes=10)
        svc._attempts["testuser"] = LoginAttempt(
            "testuser",
            attempts=5,
            locked_until=future,
        )

        remaining = svc.get_lockout_remaining("testuser")
        assert 500 < remaining <= 600


# ==============================================================================
# SUCCESS FLOW TESTS
# ==============================================================================


class TestAccountSecuritySuccess:
    @pytest.mark.asyncio
    async def test_successful_login_clears_attempts(self, db_session: AsyncSession):
        svc = AccountSecurityService()
        await svc.record_failed_attempt(db_session, "testuser", "10.0.0.1")
        assert "testuser" in svc._attempts

        await svc.record_successful_login(db_session, "testuser", "10.0.0.1")
        assert "testuser" not in svc._attempts


# ==============================================================================
# MANUAL UNLOCK TESTS
# ==============================================================================


class TestAccountUnlock:
    @pytest.mark.asyncio
    async def test_unlock_account_clears_memory_and_db(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = AccountSecurityService()
        username = superuser.email  # unlock_account uses email for lookup in its logic

        # 1. Set bad state in memory
        from app.domains.identity.services.account_security_service import LoginAttempt

        svc._attempts[username] = LoginAttempt(
            username,
            attempts=10,
            locked_until=datetime.now(UTC),
        )

        # 2. Set bad state in DB
        superuser.failed_login_count = 10
        superuser.locked_until = datetime.now(UTC)
        db_session.add(superuser)
        await db_session.commit()

        # 3. Unlock
        result = await svc.unlock_account(
            db_session,
            username,
            unlocked_by="admin_user",
        )

        assert result is True
        assert username not in svc._attempts

        # 4. Verify DB cleared
        await db_session.refresh(superuser)
        assert superuser.failed_login_count == 0
        assert superuser.locked_until is None

    @pytest.mark.asyncio
    async def test_unlock_nonexistent_user_completes_silently(
        self,
        db_session: AsyncSession,
    ):
        svc = AccountSecurityService()
        # Should not raise even if user doesn't exist
        result = await svc.unlock_account(
            db_session,
            "missing@test.local",
            unlocked_by="admin",
        )
        assert result is True


# ==============================================================================
# AUDIT LOGGING TESTS
# ==============================================================================


class TestAccountSecurityAudit:
    @pytest.mark.asyncio
    async def test_lockout_creates_audit_log(self, db_session: AsyncSession):
        svc = AccountSecurityService()
        svc.max_attempts = 1

        await svc.record_failed_attempt(db_session, "audit_test", "1.2.3.4")

        # Verify audit log exists
        stmt = select(AuditLog).where(
            AuditLog.username == "audit_test",
            AuditLog.action == "account_locked",
        )
        res = await db_session.execute(stmt)
        log = res.scalars().first()

        assert log is not None
        assert log.ip_address == "1.2.3.4"
        assert log.details["attempts"] == 1
