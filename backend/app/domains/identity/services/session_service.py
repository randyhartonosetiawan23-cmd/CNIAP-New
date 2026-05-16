"""Session Management Service - CNIAP Enterprise v0.9
Standard: OWASP ASVS V3 (Session Management)
Features: JWT tracking, device fingerprinting, session revocation
"""

import secrets
from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING

from sqlalchemy import and_, or_
from sqlalchemy.exc import SQLAlchemyError
from sqlmodel import select
from structlog import get_logger

from app.domains.identity.models.session_model import AdminSession

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

    from app.domains.identity.models.user_model import AdminUser

logger = get_logger("service.session")


def utcnow() -> datetime:
    """Helper UTC timezone-aware timestamp."""
    return datetime.now(UTC)


class SessionService:
    """Service layer for AdminSession management.

    Responsibilities:
    - Create sessions on login
    - Validate session on each request
    - Revoke sessions (logout, password change, security event)
    - Cleanup expired sessions (background job)
    - Track device fingerprints for Zero Trust

    Security:
    - All sessions have absolute expiry (max 24h)
    - Idle timeout configurable per session
    - Device fingerprinting for trusted device tracking
    - Geolocation tracking for anomaly detection
    """

    @staticmethod
    def generate_token_id() -> str:
        """Generate cryptographically secure token ID (JWT jti claim)."""
        return secrets.token_urlsafe(32)

    async def create_session(
        self,
        session: AsyncSession,
        *,
        user: AdminUser,
        ip_address: str,
        user_agent: str | None = None,
        device_fingerprint: str | None = None,
        device_name: str | None = None,
        geo_country: str | None = None,
        geo_city: str | None = None,
        geo_lat: float | None = None,
        geo_lon: float | None = None,
        mfa_verified: bool = False,
        max_age_hours: int = 8,
        skip_trusted_check: bool = True,  # [PERF] Skip by default for faster login
    ) -> AdminSession:
        """Create new admin session.

        Args:
            session: DB session
            user: Authenticated user
            ip_address: Client IP
            user_agent: Browser User-Agent
            device_fingerprint: Browser fingerprint hash
            device_name: User-friendly device name
            geo_*: Geolocation data
            mfa_verified: Whether MFA was completed
            max_age_hours: Session absolute expiry (default 8h)

        Returns:
            Created AdminSession with token_id for JWT jti

        """
        token_id = self.generate_token_id()
        now = utcnow()
        expires_at = now + timedelta(hours=max_age_hours)

        # [PERF] Check if device is trusted (optional, skipped by default for login speed)
        is_trusted = False
        if device_fingerprint and not skip_trusted_check:
            is_trusted = await self._is_trusted_device(
                session,
                user.id,
                device_fingerprint,
            )

        admin_session = AdminSession(
            token_id=token_id,
            user_id=user.id,
            ip_address=ip_address,
            user_agent=user_agent,
            device_fingerprint=device_fingerprint,
            device_name=device_name,
            is_trusted_device=is_trusted,
            geo_country=geo_country,
            geo_city=geo_city,
            geo_lat=geo_lat,
            geo_lon=geo_lon,
            created_at=now,
            expires_at=expires_at,
            last_activity_at=now,
            is_active=True,
            mfa_verified=mfa_verified,
            mfa_verified_at=now if mfa_verified else None,
        )

        session.add(admin_session)

        try:
            await session.commit()
            # [PERF] Skip refresh - token_id is already set, id is only needed for logging
        except SQLAlchemyError:
            await session.rollback()
            logger.exception(
                "session.create.failed",
                user_id=user.id,
                ip=ip_address,
            )
            raise

        logger.info(
            "session.create.success",
            session_id=admin_session.id,
            user_id=user.id,
            username=user.username,
            ip=ip_address,
            trusted_device=is_trusted,
            expires_at=expires_at.isoformat(),
        )

        return admin_session

    async def _is_trusted_device(
        self,
        session: AsyncSession,
        user_id: int,
        device_fingerprint: str,
    ) -> bool:
        """Check if device fingerprint has successful session history.

        Criteria: At least 3 successful logins from this device in past 30 days
        """
        threshold_date = utcnow() - timedelta(days=30)

        stmt = (
            select(AdminSession)
            .where(
                and_(
                    AdminSession.user_id == user_id,
                    AdminSession.device_fingerprint == device_fingerprint,
                    AdminSession.created_at > threshold_date,
                    AdminSession.is_active,
                ),
            )
            .limit(3)
        )

        result = await session.execute(stmt)
        sessions = result.scalars().all()

        return len(sessions) >= 3

    async def validate_session(
        self,
        session: AsyncSession,
        token_id: str,
        *,
        require_mfa: bool = False,
    ) -> AdminSession | None:
        """Validate session by token_id (JWT jti claim).

        Args:
            session: DB session
            token_id: JWT jti claim
            require_mfa: Whether to enforce MFA verification

        Returns:
            AdminSession if valid, None otherwise

        Validation checks:
        - Session exists
        - is_active = True
        - Not expired (absolute expiry)
        - MFA verified (if required)

        """
        stmt = select(AdminSession).where(AdminSession.token_id == token_id)
        result = await session.execute(stmt)
        admin_session = result.scalars().first()

        if not admin_session:
            logger.debug("session.validate.not_found", token_id=token_id[:8])
            return None

        if not admin_session.can_access(require_mfa=require_mfa):
            logger.warning(
                "session.validate.denied",
                session_id=admin_session.id,
                user_id=admin_session.user_id,
                is_active=admin_session.is_active,
                expired=admin_session.is_expired(),
                mfa_verified=admin_session.mfa_verified,
                require_mfa=require_mfa,
            )
            return None

        logger.debug(
            "session.validate.success",
            session_id=admin_session.id,
            user_id=admin_session.user_id,
        )

        return admin_session

    async def update_activity(
        self,
        session: AsyncSession,
        admin_session: AdminSession,
    ) -> None:
        """Update last_activity_at timestamp.
        Uses direct SQL for performance and to avoid ORM/Lazy-load issues.
        """
        from sqlalchemy import update

        now = utcnow()
        admin_session.last_activity_at = now

        try:
            # [PERF] Use direct update to avoid ORM overhead & lazy-load triggers
            stmt = (
                update(AdminSession)
                .where(AdminSession.id == admin_session.id)
                .values(last_activity_at=now)
            )
            await session.execute(stmt)
            await session.commit()
        except SQLAlchemyError:
            await session.rollback()
            logger.warning(
                "session.update_activity.failed",
                session_id=admin_session.id,
            )
            # Non-critical, ignore to keep user moving

    async def revoke_session(
        self,
        session: AsyncSession,
        session_id: int,
        reason: str,
    ) -> AdminSession | None:
        """Revoke (logout) specific session.

        Args:
            session: DB session
            session_id: AdminSession ID
            reason: Revocation reason (logout, password_change, admin_revoke, etc.)

        Returns:
            Revoked session or None if not found

        """
        stmt = select(AdminSession).where(AdminSession.id == session_id)
        result = await session.execute(stmt)
        admin_session = result.scalars().first()

        if not admin_session:
            logger.warning("session.revoke.not_found", session_id=session_id)
            return None

        admin_session.is_active = False
        admin_session.revoked_at = utcnow()
        admin_session.revoke_reason = reason

        session.add(admin_session)

        try:
            await session.commit()
            await session.refresh(admin_session)
        except SQLAlchemyError:
            await session.rollback()
            logger.exception(
                "session.revoke.failed",
                session_id=session_id,
            )
            raise

        logger.info(
            "session.revoke.success",
            session_id=session_id,
            user_id=admin_session.user_id,
            reason=reason,
        )

        return admin_session

    async def revoke_all_user_sessions(
        self,
        session: AsyncSession,
        user_id: int,
        reason: str,
        *,
        exclude_session_id: int | None = None,
    ) -> int:
        """Revoke all active sessions for a user.

        Use cases:
        - Password change (keep current session)
        - Account compromise (revoke all)
        - Security policy enforcement

        Args:
            session: DB session
            user_id: AdminUser ID
            reason: Revocation reason
            exclude_session_id: Session ID to keep active (optional)

        Returns:
            Number of sessions revoked

        """
        stmt = select(AdminSession).where(
            and_(
                AdminSession.user_id == user_id,
                AdminSession.is_active,
            ),
        )

        if exclude_session_id:
            stmt = stmt.where(AdminSession.id != exclude_session_id)

        result = await session.execute(stmt)
        sessions_to_revoke = result.scalars().all()

        now = utcnow()
        revoked_count = 0

        for admin_session in sessions_to_revoke:
            admin_session.is_active = False
            admin_session.revoked_at = now
            admin_session.revoke_reason = reason
            session.add(admin_session)
            revoked_count += 1

        try:
            await session.commit()
        except SQLAlchemyError:
            await session.rollback()
            logger.exception(
                "session.revoke_all.failed",
                user_id=user_id,
            )
            raise

        logger.info(
            "session.revoke_all.success",
            user_id=user_id,
            revoked_count=revoked_count,
            reason=reason,
            excluded_session=exclude_session_id,
        )

        return revoked_count

    async def get_user_sessions(
        self,
        session: AsyncSession,
        user_id: int,
        *,
        active_only: bool = False,
    ) -> list[AdminSession]:
        """Get all sessions for a user.

        Args:
            session: DB session
            user_id: AdminUser ID
            active_only: If True, only return active sessions

        Returns:
            List of AdminSession

        """
        stmt = select(AdminSession).where(AdminSession.user_id == user_id)

        if active_only:
            stmt = stmt.where(AdminSession.is_active)

        stmt = stmt.order_by(AdminSession.created_at.desc())

        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def cleanup_expired_sessions(
        self,
        session: AsyncSession,
    ) -> int:
        """Background job: Mark expired sessions as inactive.

        Run this hourly via TaskIQ scheduler.

        Returns:
            Number of sessions marked as revoked

        """
        now = utcnow()

        stmt = select(AdminSession).where(
            and_(
                AdminSession.is_active,
                or_(
                    AdminSession.expires_at < now,  # Absolute expiry
                    # Could also check idle timeout here if needed
                ),
            ),
        )

        result = await session.execute(stmt)
        expired_sessions = result.scalars().all()

        revoked_count = 0
        for admin_session in expired_sessions:
            admin_session.is_active = False
            admin_session.revoked_at = now
            admin_session.revoke_reason = "expired"
            session.add(admin_session)
            revoked_count += 1

        try:
            await session.commit()
        except SQLAlchemyError:
            await session.rollback()
            logger.exception("session.cleanup.failed")
            raise

        if revoked_count > 0:
            logger.info(
                "session.cleanup.success",
                revoked_count=revoked_count,
            )

        return revoked_count


# Singleton instance
session_service = SessionService()
