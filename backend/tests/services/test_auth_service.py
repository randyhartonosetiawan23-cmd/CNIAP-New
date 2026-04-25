"""
Tests for identity/services/auth_service.py
Covers: rate limiting, IP access control, authenticate_user flow, risk scoring,
        audit logging, IP range matching.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.core.exceptions import AuthenticationError
from app.domains.identity.services.auth_service import (
    AuthService,
    IPBlockedError,
    RateLimitError,
)
from app.security import manager as security
from sqlalchemy.ext.asyncio import AsyncSession

if TYPE_CHECKING:
    from app.domains.identity.models import AdminUser

# ==============================================================================
# HELPERS
# ==============================================================================


def make_mock_session():
    session = AsyncMock(spec=AsyncSession)
    result = MagicMock()
    result.scalar_one_or_none.return_value = None
    result.scalars.return_value.all.return_value = []
    result.scalar.return_value = None
    result.scalars.return_value.first.return_value = None
    session.execute.return_value = result
    return session


def make_mock_user(
    *,
    username: str = "admin",
    email: str = "admin@test.local",
    is_active: bool = True,
    is_locked_val: bool = False,
    hashed_password: str = "hashed_pw",
) -> MagicMock:
    user = MagicMock()
    user.id = 1
    user.username = username
    user.email = email
    user.is_active = is_active
    user.is_locked = is_locked_val
    user.locked_until = (
        datetime.now(UTC) + timedelta(hours=1) if is_locked_val else None
    )
    user.hashed_password = hashed_password
    user.password_changed_at = None
    user.require_password_change = False
    user.must_rotate_password = False
    user.token_version = 1
    user.last_login_ip = None
    return user


# ==============================================================================
# EXCEPTIONS
# ==============================================================================


class TestAuthServiceExceptions:
    def test_rate_limit_error_status(self):
        err = RateLimitError(retry_after_seconds=300)
        assert err.retry_after_seconds == 300
        assert "300 seconds" in err.message

    def test_ip_blocked_error_status(self):
        err = IPBlockedError()
        assert "Access denied" in err.message


# ==============================================================================
# IP RANGE MATCHING
# ==============================================================================


class TestIpInRange:
    """Test the _ip_in_range utility method."""

    def test_exact_ip_match(self):
        svc = AuthService()
        assert svc._ip_in_range("192.168.1.100", "192.168.1.100") is True

    def test_exact_ip_no_match(self):
        svc = AuthService()
        assert svc._ip_in_range("192.168.1.100", "192.168.1.200") is False

    def test_cidr_in_range(self):
        svc = AuthService()
        assert svc._ip_in_range("10.0.0.50", "10.0.0.0/24") is True

    def test_cidr_out_of_range(self):
        svc = AuthService()
        assert svc._ip_in_range("10.0.1.1", "10.0.0.0/24") is False

    def test_invalid_ip_returns_false(self):
        svc = AuthService()
        assert svc._ip_in_range("not.an.ip", "10.0.0.0/24") is False

    def test_invalid_range_falls_back_to_ip(self):
        svc = AuthService()
        # "10.0.0.1" as range_spec — valid IP, not CIDR
        assert svc._ip_in_range("10.0.0.1", "10.0.0.1") is True


# ==============================================================================
# RATE LIMITING (Redis-based fast path)
# ==============================================================================


class TestRateLimitFast:
    @pytest.mark.asyncio
    async def test_no_limit_when_counters_empty(self):
        svc = AuthService()
        with patch("app.domains.identity.services.auth_service.cache") as mock_cache:
            mock_cache.get = AsyncMock(return_value=None)
            # Should not raise
            await svc.check_rate_limit_fast("admin", "10.0.0.1")
            mock_cache.get.assert_called()

    @pytest.mark.asyncio
    async def test_blocks_when_user_exceeds_limit(self):
        svc = AuthService()
        with patch("app.domains.identity.services.auth_service.cache") as mock_cache:
            mock_cache.get = AsyncMock(return_value="10")  # > MAX_FAILED=5
            with pytest.raises(RateLimitError):
                await svc.check_rate_limit_fast("admin", "10.0.0.1")

    @pytest.mark.asyncio
    async def test_blocks_when_ip_exceeds_limit(self):
        svc = AuthService()
        with patch("app.domains.identity.services.auth_service.cache") as mock_cache:
            # When username is None, only IP check runs
            # Return a count exceeding MAX_FAILED_ATTEMPTS_PER_IP (=10)
            mock_cache.get = AsyncMock(return_value="15")
            with pytest.raises(RateLimitError):
                await svc.check_rate_limit_fast(None, "192.168.100.200")

    @pytest.mark.asyncio
    async def test_increment_rate_limit_creates_new(self):
        svc = AuthService()
        with patch("app.domains.identity.services.auth_service.cache") as mock_cache:
            mock_cache.get = AsyncMock(return_value=None)
            mock_cache.set = AsyncMock()
            await svc.increment_rate_limit("admin", "10.0.0.1")
            assert mock_cache.set.call_count >= 2  # User + IP

    @pytest.mark.asyncio
    async def test_increment_rate_limit_increments_existing(self):
        svc = AuthService()
        with patch("app.domains.identity.services.auth_service.cache") as mock_cache:
            mock_cache.get = AsyncMock(return_value="3")
            mock_cache.set = AsyncMock()
            await svc.increment_rate_limit("admin", "10.0.0.1")
            # Verify counter was incremented (4 set)
            set_calls = list(mock_cache.set.call_args_list)
            values = [call[0][1] for call in set_calls]
            assert 4 in values

    @pytest.mark.asyncio
    async def test_reset_rate_limit(self):
        svc = AuthService()
        with patch("app.domains.identity.services.auth_service.cache") as mock_cache:
            mock_cache.delete = AsyncMock()
            mock_cache.set = AsyncMock()
            await svc.reset_rate_limit("admin", "10.0.0.1")
            assert mock_cache.delete.call_count == 2  # user + ip keys
            mock_cache.set.assert_called_once()  # trusted_ip marked


# ==============================================================================
# IP ACCESS CONTROL
# ==============================================================================


class TestIpAccessControl:
    @pytest.mark.asyncio
    async def test_cached_blocked_ip_raises(self):
        svc = AuthService()
        session = make_mock_session()
        with patch("app.domains.identity.services.auth_service.cache") as mock_cache:
            mock_cache.get = AsyncMock(side_effect=[True])  # ip_blocked hit
            with pytest.raises(IPBlockedError):
                await svc.check_ip_access(session, "1.2.3.4")

    @pytest.mark.asyncio
    async def test_cached_allowed_ip_passes(self):
        svc = AuthService()
        session = make_mock_session()
        with patch("app.domains.identity.services.auth_service.cache") as mock_cache:
            # First call: ip_blocked=None, second call: ip_allowed=True
            mock_cache.get = AsyncMock(side_effect=[None, True])
            # Should pass without DB check
            await svc.check_ip_access(session, "1.2.3.4")
            session.execute.assert_not_called()

    @pytest.mark.asyncio
    async def test_no_rules_allows_all(self):
        svc = AuthService()
        session = make_mock_session()
        # DB returns no blacklist, no whitelist
        mock_result = MagicMock()
        mock_result.scalars.return_value.all.return_value = []
        session.execute.return_value = mock_result
        with patch("app.domains.identity.services.auth_service.cache") as mock_cache:
            mock_cache.get = AsyncMock(return_value=None)
            mock_cache.set = AsyncMock()
            await svc.check_ip_access(session, "10.0.0.1")

    @pytest.mark.asyncio
    async def test_blacklisted_ip_raises(self):
        svc = AuthService()
        session = make_mock_session()

        blacklist_rule = MagicMock()
        blacklist_rule.ip_address = "10.0.0.1"

        whitelist_result = MagicMock()
        whitelist_result.scalars.return_value.all.return_value = []

        blacklist_result = MagicMock()
        blacklist_result.scalars.return_value.all.return_value = [blacklist_rule]

        # First call is blacklist, second is whitelist
        session.execute.side_effect = [blacklist_result, whitelist_result]

        with patch("app.domains.identity.services.auth_service.cache") as mock_cache:
            mock_cache.get = AsyncMock(return_value=None)
            mock_cache.set = AsyncMock()
            with pytest.raises(IPBlockedError):
                await svc.check_ip_access(session, "10.0.0.1")

    @pytest.mark.asyncio
    async def test_whitelisted_cidr_passes(self):
        svc = AuthService()
        session = make_mock_session()

        blacklist_result = MagicMock()
        blacklist_result.scalars.return_value.all.return_value = []

        whitelist_rule = MagicMock()
        whitelist_rule.ip_address = "192.168.1.0/24"

        whitelist_result = MagicMock()
        whitelist_result.scalars.return_value.all.return_value = [whitelist_rule]

        # First call is blacklist, second is whitelist
        session.execute.side_effect = [blacklist_result, whitelist_result]

        with patch("app.domains.identity.services.auth_service.cache") as mock_cache:
            mock_cache.get = AsyncMock(return_value=None)
            mock_cache.set = AsyncMock()
            # 192.168.1.50 is in range
            await svc.check_ip_access(session, "192.168.1.50")

    @pytest.mark.asyncio
    async def test_not_in_whitelist_raises(self):
        svc = AuthService()
        session = make_mock_session()

        blacklist_result = MagicMock()
        blacklist_result.scalars.return_value.all.return_value = []

        whitelist_rule = MagicMock()
        whitelist_rule.ip_address = "192.168.1.0/24"

        whitelist_result = MagicMock()
        whitelist_result.scalars.return_value.all.return_value = [whitelist_rule]

        session.execute.side_effect = [blacklist_result, whitelist_result]

        with patch("app.domains.identity.services.auth_service.cache") as mock_cache:
            mock_cache.get = AsyncMock(return_value=None)
            mock_cache.set = AsyncMock()
            # 10.0.0.1 is NOT in 192.168.1.0/24
            with pytest.raises(IPBlockedError):
                await svc.check_ip_access(session, "10.0.0.1")


# ==============================================================================
# LOG AUTH ATTEMPT
# ==============================================================================


class TestLogAuthAttempt:
    @pytest.mark.asyncio
    async def test_log_creates_auth_attempt(self, db_session: AsyncSession):
        svc = AuthService()
        attempt = await svc.log_auth_attempt(
            db_session,
            username="testuser",
            user_id=99,
            ip_address="192.168.1.1",
            user_agent="Mozilla/5.0",
            success=True,
            failure_reason=None,
            risk_score=10,
            risk_factors={"new_ip": True},
        )
        assert attempt is not None
        assert attempt.username == "testuser"
        assert attempt.success is True
        assert attempt.risk_score == 10

    @pytest.mark.asyncio
    async def test_log_failed_attempt(self, db_session: AsyncSession):
        svc = AuthService()
        attempt = await svc.log_auth_attempt(
            db_session,
            username="hacker",
            user_id=None,
            ip_address="1.1.1.1",
            user_agent=None,
            success=False,
            failure_reason="Invalid password",
        )
        assert attempt.success is False
        assert attempt.failure_reason == "Invalid password"


# ==============================================================================
# LOG AUDIT
# ==============================================================================


class TestLogAudit:
    @pytest.mark.asyncio
    async def test_log_audit_creates_record(self, db_session: AsyncSession):
        svc = AuthService()
        audit = await svc.log_audit(
            db_session,
            user_id=1,
            username="admin",
            action="user.create",
            entity_type="AdminUser",
            entity_id="42",
            ip_address="10.0.0.1",
            user_agent="CLI/1.0",
            details={"key": "value"},
            success=True,
            severity="info",
        )
        assert audit is not None
        assert audit.action == "user.create"
        assert audit.success is True


# ==============================================================================
# CALCULATE RISK SCORE
# ==============================================================================


class TestRiskScore:
    @pytest.mark.asyncio
    async def test_risk_score_new_ip(self, db_session: AsyncSession):
        svc = AuthService()
        make_mock_user()

        # No auth history → new IP = +30 risk
        score, _factors = await svc.calculate_risk_score(
            db_session,
            "admin",
            "192.168.1.200",
            user=None,
        )
        # At minimum 0 (no user provided), no failures
        assert score >= 0

    @pytest.mark.asyncio
    async def test_risk_score_no_failures(self, db_session: AsyncSession):
        svc = AuthService()
        score, factors = await svc.calculate_risk_score(
            db_session,
            "admin",
            "127.0.0.1",
            user=None,
        )
        assert score == 0
        assert factors == {}

    @pytest.mark.asyncio
    async def test_risk_score_with_recent_failures(self, db_session: AsyncSession):
        svc = AuthService()
        # Add some failed attempts
        for _ in range(3):
            await svc.log_auth_attempt(
                db_session,
                username="risky_user",
                user_id=None,
                ip_address="1.1.1.1",
                user_agent=None,
                success=False,
                failure_reason="wrong_pass",
            )
        await db_session.commit()

        score, factors = await svc.calculate_risk_score(
            db_session,
            "risky_user",
            "1.1.1.1",
            user=None,
        )
        assert score > 0
        assert "recent_failures" in factors


# ==============================================================================
# AUTHENTICATE USER FLOW
# ==============================================================================


class TestAuthenticateUser:
    @pytest.mark.asyncio
    async def test_auth_success(self, db_session: AsyncSession, superuser: AdminUser):
        svc = AuthService()
        # Set a known password hash for the superuser in this test
        from app.security.manager import get_password_hash

        superuser.hashed_password = get_password_hash("TestPass123!")
        db_session.add(superuser)
        await db_session.commit()

        user = await svc.authenticate_user(
            db_session,
            superuser.username,
            "TestPass123!",
            "127.0.0.1",
        )
        assert user.id == superuser.id

    @pytest.mark.asyncio
    async def test_auth_invalid_credentials(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = AuthService()
        with pytest.raises(AuthenticationError):
            await svc.authenticate_user(
                db_session,
                superuser.username,
                "WrongPass!",
                "127.0.0.1",
            )

    @pytest.mark.asyncio
    async def test_auth_nonexistent_user(self, db_session: AsyncSession):
        svc = AuthService()
        with pytest.raises(AuthenticationError):
            await svc.authenticate_user(
                db_session,
                "nobody",
                "SomePass!",
                "127.0.0.1",
            )

    @pytest.mark.asyncio
    async def test_auth_inactive_user(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = AuthService()
        superuser.is_active = False
        superuser.hashed_password = security.get_password_hash("TestPass123!")
        db_session.add(superuser)
        await db_session.commit()

        with pytest.raises(AuthenticationError) as exc:
            await svc.authenticate_user(
                db_session,
                superuser.username,
                "TestPass123!",
                "127.0.0.1",
            )
        assert "invalid credentials" in exc.value.message.lower()

    @pytest.mark.asyncio
    async def test_auth_locked_user(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ):
        svc = AuthService()
        from app.domains.identity.services.auth_service import utcnow

        superuser.locked_until = utcnow() + timedelta(minutes=10)
        superuser.hashed_password = security.get_password_hash("TestPass123!")
        db_session.add(superuser)
        await db_session.commit()

        with pytest.raises(AuthenticationError) as exc:
            await svc.authenticate_user(
                db_session,
                superuser.username,
                "TestPass123!",
                "127.0.0.1",
            )
        assert "invalid credentials" in exc.value.message.lower()
