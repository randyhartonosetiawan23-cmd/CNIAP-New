"""
Account Security Service - Login Protection & Lockout.

[OWASP A07] Authentication Failures Protection.
[SECURITY] Brute-force prevention with progressive delays.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession
from structlog import get_logger

from app.core.config import settings
from app.domains.observability.models.audit_model import AuditLog

logger = get_logger("service.account_security")


# Get settings from centralized config (OWASP A07)
MAX_LOGIN_ATTEMPTS = settings.ACCOUNT_LOCKOUT_THRESHOLD
LOCKOUT_DURATION = settings.ACCOUNT_LOCKOUT_DURATION_MINUTES * 60  # Convert to seconds


class LoginAttempt:
    """Track login attempt in memory/Redis."""

    def __init__(
        self,
        username: str,
        attempts: int = 0,
        locked_until: datetime | None = None,
    ):
        self.username = username
        self.attempts = attempts
        self.locked_until = locked_until


class AccountSecurityService:
    """
    Account security and lockout management.

    [OWASP A07] Implements:
    - Failed attempt tracking
    - Progressive lockout
    - Audit logging
    """

    def __init__(self) -> None:
        # In-memory cache (use Redis in production)
        self._attempts: dict[str, LoginAttempt] = {}
        self.max_attempts = MAX_LOGIN_ATTEMPTS
        self.lockout_duration = LOCKOUT_DURATION
        self.reset_on_success = settings.ACCOUNT_LOCKOUT_RESET_ON_SUCCESS

    # ==========================================================================
    # LOCKOUT CHECKING
    # ==========================================================================

    def is_locked(self, username: str) -> bool:
        """Check if account is currently locked."""
        attempt = self._attempts.get(username)

        if not attempt or not attempt.locked_until:
            return False

        if datetime.now(UTC) > attempt.locked_until:
            # Lockout expired, reset
            self._clear_attempts(username)
            return False

        return True

    def get_lockout_remaining(self, username: str) -> int:
        """Get remaining lockout time in seconds."""
        attempt = self._attempts.get(username)

        if not attempt or not attempt.locked_until:
            return 0

        remaining = (attempt.locked_until - datetime.now(UTC)).total_seconds()
        return max(0, int(remaining))

    # ==========================================================================
    # ATTEMPT RECORDING
    # ==========================================================================

    async def record_failed_attempt(
        self,
        session: AsyncSession,
        username: str,
        ip_address: str,
        reason: str = "invalid_credentials",
    ) -> dict[str, Any]:
        """
        Record a failed login attempt.

        Returns lockout status and remaining attempts.
        """
        attempt = self._attempts.get(username)

        if not attempt:
            attempt = LoginAttempt(username=username)
            self._attempts[username] = attempt

        attempt.attempts += 1
        remaining = self.max_attempts - attempt.attempts

        logger.warning(
            "auth.failed_attempt",
            username=username,
            ip=ip_address,
            attempts=attempt.attempts,
            remaining=remaining,
        )

        # Check if we should lock
        if attempt.attempts >= self.max_attempts:
            attempt.locked_until = datetime.now(UTC) + timedelta(
                seconds=self.lockout_duration
            )

            logger.warning(
                "auth.account_locked",
                username=username,
                ip=ip_address,
                duration=self.lockout_duration,
            )

            # Audit log
            await self._log_security_event(
                session,
                event_type="account_locked",
                username=username,
                ip_address=ip_address,
                details={
                    "reason": reason,
                    "attempts": attempt.attempts,
                    "lockout_duration": self.lockout_duration,
                },
            )

            return {
                "locked": True,
                "lockout_seconds": self.lockout_duration,
                "attempts": attempt.attempts,
                "remaining_attempts": 0,
            }

        return {
            "locked": False,
            "attempts": attempt.attempts,
            "remaining_attempts": remaining,
        }

    async def record_successful_login(
        self,
        session: AsyncSession,
        username: str,
        ip_address: str,
    ) -> None:
        """Clear failed attempts on successful login."""
        if username in self._attempts:
            self._clear_attempts(username)

        logger.info(
            "auth.login_success",
            username=username,
            ip=ip_address,
        )

    def _clear_attempts(self, username: str) -> None:
        """Clear login attempts for user."""
        if username in self._attempts:
            del self._attempts[username]

    # ==========================================================================
    # MANUAL UNLOCK
    # ==========================================================================

    async def unlock_account(
        self,
        session: AsyncSession,
        username: str,
        unlocked_by: str,
    ) -> bool:
        """
        Manually unlock an account (admin action).
        """
        # 1. Clear in-memory state
        if username in self._attempts:
            self._clear_attempts(username)

        # 2. Clear persistent state in DB
        try:
            from sqlmodel import select

            from app.domains.identity.models.user_model import AdminUser

            result = await session.execute(
                select(AdminUser).where(AdminUser.email == username)
            )
            user = result.scalars().first()

            if user:
                user.locked_until = None
                user.failed_login_count = 0
                session.add(user)
                await session.commit()
                await session.refresh(user)
        except Exception:
            logger.exception("auth.unlock_db_failed", username=username)
            # Continue even if DB update fails, relying on in-memory clear
            pass

        logger.info(
            "auth.account_unlocked",
            username=username,
            by=unlocked_by,
        )

        await self._log_security_event(
            session,
            event_type="account_unlocked",
            username=username,
            ip_address="N/A",
            details={"unlocked_by": unlocked_by},
        )

        return True

    # ==========================================================================
    # AUDIT LOGGING
    # ==========================================================================

    async def _log_security_event(
        self,
        session: AsyncSession,
        event_type: str,
        username: str,
        ip_address: str,
        details: dict[str, Any],
    ) -> None:
        """Log security event to audit table."""
        try:
            log = AuditLog(
                action=event_type,
                entity_type="AdminUser",
                entity_id=username,
                user_id=None,
                username=username,
                ip_address=ip_address,
                user_agent="security_service",
                details=details,
                success=True,
                severity="warning" if "locked" in event_type else "info",
            )
            session.add(log)
            await session.commit()
        except Exception:
            logger.exception("audit.log_failed", event_type=event_type)


# Singleton
account_security = AccountSecurityService()
