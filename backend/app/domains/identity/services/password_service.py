"""
Password Security Service - CNIAP Enterprise v2.3.0
Standard: OWASP ASVS V2.1 (Password Security)
Features: Password history, strength validation, secure reset tokens
"""


import re
import secrets
from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING

from sqlalchemy import and_
from sqlalchemy.exc import SQLAlchemyError
from sqlmodel import select
from structlog import get_logger

from app.core.config import settings
from app.domains.identity.models.password_model import (
    PasswordHistory,
    PasswordResetToken,
)
from app.domains.identity.models.user_model import AdminUser
from app.security.manager import get_password_hash, verify_password

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.password")


def utcnow() -> datetime:
    """Helper UTC timezone-aware timestamp."""
    return datetime.now(UTC)


class PasswordStrengthError(ValueError):
    """Raised when password doesn't meet strength requirements."""


class PasswordReuseError(ValueError):
    """Raised when password was previously used."""


class PasswordService:
    """
    Service layer for password management.

    Responsibilities:
    - Password strength validation (ASVS V2.1.1)
    - Password history tracking (ASVS V2.1.8)
    - Password reset token generation
    - Secure password change flow

    Security Standards:
    - Minimum 12 characters (NIST 800-63B)
    - At least 1 uppercase, 1 lowercase, 1 digit, 1 special char
    - No common passwords (check against dictionary)
    - No password reuse (last 24 passwords)
    - Reset tokens: 15-30 min expiry, single use
    """

    # Password requirements (from centralized config)
    MIN_LENGTH = settings.PASSWORD_MIN_LENGTH
    MAX_LENGTH = settings.PASSWORD_MAX_LENGTH
    REQUIRE_UPPERCASE = settings.PASSWORD_REQUIRE_UPPERCASE
    REQUIRE_LOWERCASE = settings.PASSWORD_REQUIRE_LOWERCASE
    REQUIRE_DIGIT = settings.PASSWORD_REQUIRE_DIGIT
    REQUIRE_SPECIAL = settings.PASSWORD_REQUIRE_SPECIAL
    SPECIAL_CHARS = settings.PASSWORD_SPECIAL_CHARS

    # History retention
    MAX_HISTORY_COUNT = 24

    # Reset token settings
    RESET_TOKEN_EXPIRY_MINUTES = 30

    @classmethod
    def validate_password_strength(cls, password: str) -> None:
        """
        Validate password meets strength requirements.

        OWASP ASVS V2.1.1: Password strength meter
        OWASP ASVS V2.1.7: Minimum length 12 characters

        Args:
            password: Plaintext password to validate

        Raises:
            PasswordStrengthError: If password doesn't meet requirements
        """
        errors: list[str] = []

        # Length check
        if len(password) < cls.MIN_LENGTH:
            errors.append(f"Password must be at least {cls.MIN_LENGTH} characters long")

        if len(password) > cls.MAX_LENGTH:
            errors.append(f"Password must not exceed {cls.MAX_LENGTH} characters")

        # Complexity checks
        if cls.REQUIRE_UPPERCASE and not re.search(r"[A-Z]", password):
            errors.append("Password must contain at least one uppercase letter")

        if cls.REQUIRE_LOWERCASE and not re.search(r"[a-z]", password):
            errors.append("Password must contain at least one lowercase letter")

        if cls.REQUIRE_DIGIT and not re.search(r"\d", password):
            errors.append("Password must contain at least one digit")

        if cls.REQUIRE_SPECIAL and not re.search(r'[!@#$%^&*(),.?":{}|<>]', password):
            errors.append("Password must contain at least one special character")

        # Common password check (basic)
        # NOTE: Future enhancement - check against common password list (e.g., Have I Been Pwned API)
        common_patterns = [
            r"password",
            r"123456",
            r"qwerty",
            r"admin",
            r"letmein",
            r"welcome",
            r"monkey",
            r"dragon",
            r"master",
            r"login",
        ]

        for pattern in common_patterns:
            if re.search(pattern, password, re.IGNORECASE):
                errors.append(f"Password contains common pattern: {pattern}")
                break

        if errors:
            raise PasswordStrengthError("; ".join(errors))

    async def check_password_history(
        self,
        session: AsyncSession,
        user_id: int,
        new_password: str,
    ) -> bool:
        """
        Check if password was used before (last 24 passwords).

        OWASP ASVS V2.1.8: Password history of at least 24 previous passwords

        Args:
            session: DB session
            user_id: AdminUser ID
            new_password: Plaintext password to check

        Returns:
            True if password was used before, False otherwise
        """
        # Get last 24 password hashes
        stmt = (
            select(PasswordHistory)
            .where(PasswordHistory.user_id == user_id)
            .order_by(PasswordHistory.changed_at.desc())
            .limit(self.MAX_HISTORY_COUNT)
        )

        result = await session.execute(stmt)
        history_entries = result.scalars().all()

        # Check if new password matches any historical hash
        for entry in history_entries:
            if verify_password(new_password, entry.password_hash):
                logger.warning(
                    "password.history.reuse_detected",
                    user_id=user_id,
                    last_used=entry.changed_at.isoformat(),
                )
                return True

        return False

    async def change_password(
        self,
        session: AsyncSession,
        user: AdminUser,
        new_password: str,
        *,
        changed_by: str = "admin_self",
        changed_from_ip: str | None = None,
    ) -> None:
        """
        Change user password with history tracking.

        Flow:
        1. Validate password strength
        2. Check password history (no reuse)
        3. Save old password to history
        4. Update user password
        5. Mark password changed, increment token version
        6. Revoke all sessions (optional, handled by caller)

        Args:
            session: DB session
            user: AdminUser to change password for
            new_password: New plaintext password
            changed_by: Who initiated change (admin_self, admin_reset, etc.)
            changed_from_ip: IP address of password change request

        Raises:
            PasswordStrengthError: If password doesn't meet requirements
            PasswordReuseError: If password was previously used
        """
        # 1. Validate strength
        self.validate_password_strength(new_password)

        # 2. Check history
        is_reused = await self.check_password_history(session, user.id, new_password)
        if is_reused:
            msg = "Password was previously used. Please choose a different password."
            raise PasswordReuseError(msg)

        # 3. Save current password to history
        if user.hashed_password:  # Skip if setting first password
            history_entry = PasswordHistory(
                user_id=user.id,
                password_hash=user.hashed_password,
                changed_at=user.password_changed_at,
                changed_by=changed_by,
                changed_from_ip=changed_from_ip,
            )
            session.add(history_entry)

        # 4. Update user password
        new_hash = get_password_hash(new_password)
        user.hashed_password = new_hash
        user.mark_password_changed()

        # 5. Increment token version (invalidate all JWTs)
        user.token_version += 1

        session.add(user)

        try:
            await session.commit()
            await session.refresh(user)
        except SQLAlchemyError:
            await session.rollback()
            logger.exception(
                "password.change.failed",
                user_id=user.id,
            )
            raise

        logger.info(
            "password.change.success",
            user_id=user.id,
            username=user.username,
            changed_by=changed_by,
            ip=changed_from_ip,
        )

    async def cleanup_old_history(
        self,
        session: AsyncSession,
    ) -> int:
        """
        Background job: Remove password history entries beyond retention limit.

        For each user, keep only last 24 passwords.
        Run daily via TaskIQ scheduler.

        Returns:
            Number of history entries deleted
        """
        # Get all users with password history
        stmt = select(AdminUser.id)
        result = await session.execute(stmt)
        user_ids = [row[0] for row in result.all()]

        deleted_count = 0

        for user_id in user_ids:
            # Get entries beyond retention limit
            stmt = (
                select(PasswordHistory)
                .where(PasswordHistory.user_id == user_id)
                .order_by(PasswordHistory.changed_at.desc())
                .offset(self.MAX_HISTORY_COUNT)
            )

            result = await session.execute(stmt)
            old_entries = result.scalars().all()

            for entry in old_entries:
                await session.delete(entry)
                deleted_count += 1

        try:
            await session.commit()
        except SQLAlchemyError:
            await session.rollback()
            logger.exception("password.cleanup_history.failed")
            raise

        if deleted_count > 0:
            logger.info(
                "password.cleanup_history.success",
                deleted_count=deleted_count,
            )

        return deleted_count

    async def generate_reset_token(
        self,
        session: AsyncSession,
        user: AdminUser,
        *,
        requested_from_ip: str | None = None,
    ) -> PasswordResetToken:
        """
        Generate password reset token.

        OWASP ASVS V2.1.11: Forgotten password without knowledge questions

        Args:
            session: DB session
            user: AdminUser requesting reset
            requested_from_ip: IP address of request

        Returns:
            PasswordResetToken with cryptographically random token
        """
        # Revoke any existing unused tokens for this user
        await self._revoke_pending_reset_tokens(session, user.id)

        # Generate secure random token
        token = secrets.token_urlsafe(32)

        # Create reset token with expiry
        now = utcnow()
        expires_at = now + timedelta(minutes=self.RESET_TOKEN_EXPIRY_MINUTES)

        reset_token = PasswordResetToken(
            user_id=user.id,
            token=token,
            created_at=now,
            expires_at=expires_at,
            used=False,
            requested_from_ip=requested_from_ip,
        )

        session.add(reset_token)

        try:
            await session.commit()
            await session.refresh(reset_token)
        except SQLAlchemyError:
            await session.rollback()
            logger.exception(
                "password.reset_token.generate.failed",
                user_id=user.id,
            )
            raise

        logger.info(
            "password.reset_token.generate.success",
            user_id=user.id,
            username=user.username,
            expires_at=expires_at.isoformat(),
        )

        return reset_token

    async def _revoke_pending_reset_tokens(
        self,
        session: AsyncSession,
        user_id: int,
    ) -> None:
        """Revoke all unused reset tokens for a user."""
        stmt = select(PasswordResetToken).where(
            and_(
                PasswordResetToken.user_id == user_id,
                not PasswordResetToken.used,
            ),
        )

        result = await session.execute(stmt)
        tokens = result.scalars().all()

        for token in tokens:
            token.used = True
            session.add(token)

    async def validate_reset_token(
        self,
        session: AsyncSession,
        token: str,
    ) -> PasswordResetToken | None:
        """
        Validate password reset token.

        Args:
            session: DB session
            token: Reset token string

        Returns:
            PasswordResetToken if valid, None otherwise
        """
        stmt = select(PasswordResetToken).where(PasswordResetToken.token == token)
        result = await session.execute(stmt)
        reset_token = result.scalars().first()

        if not reset_token:
            logger.warning("password.reset_token.not_found", token=token[:8])
            return None

        if not reset_token.is_valid():
            logger.warning(
                "password.reset_token.invalid",
                token_id=reset_token.id,
                used=reset_token.used,
                expired=(utcnow() > reset_token.expires_at),
            )
            return None

        return reset_token

    async def reset_password_with_token(
        self,
        session: AsyncSession,
        token: str,
        new_password: str,
        *,
        used_from_ip: str | None = None,
    ) -> AdminUser:
        """
        Reset password using valid reset token.

        Args:
            session: DB session
            token: Reset token string
            new_password: New plaintext password
            used_from_ip: IP address of reset request

        Returns:
            Updated AdminUser

        Raises:
            ValueError: If token invalid
            PasswordStrengthError: If password doesn't meet requirements
            PasswordReuseError: If password was previously used
        """
        # Validate token
        reset_token = await self.validate_reset_token(session, token)
        if not reset_token:
            msg = "Invalid or expired reset token"
            raise ValueError(msg)

        # Get user
        stmt = select(AdminUser).where(AdminUser.id == reset_token.user_id)
        result = await session.execute(stmt)
        user = result.scalars().first()

        if not user:
            msg = "User not found"
            raise ValueError(msg)

        # Change password
        await self.change_password(
            session,
            user,
            new_password,
            changed_by="user_forgot",
            changed_from_ip=used_from_ip,
        )

        # Mark token as used
        reset_token.used = True
        reset_token.used_at = utcnow()
        reset_token.used_from_ip = used_from_ip
        session.add(reset_token)

        try:
            await session.commit()
            await session.refresh(user)
        except SQLAlchemyError:
            await session.rollback()
            logger.exception(
                "password.reset_with_token.failed",
                token_id=reset_token.id,
            )
            raise

        logger.info(
            "password.reset_with_token.success",
            user_id=user.id,
            username=user.username,
            ip=used_from_ip,
        )

        return user


# Singleton instance
password_service = PasswordService()
