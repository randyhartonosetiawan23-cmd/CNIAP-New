"""
JWT Security Enhancements - CNIAP Enterprise

[OWASP ASVS V3.5] Token-based Authentication
[NIST SP 800-63B] Digital Identity Guidelines

Enhancements:
- Token rotation support
- Fingerprint binding
- Revocation checking
- Secure refresh flow
"""

from __future__ import annotations

import hashlib
import secrets
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any

from structlog import get_logger

from app.core.config import settings

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("security.jwt_enhanced")


# ==============================================================================
# TOKEN FINGERPRINTING (Zero Trust)
# ==============================================================================


def generate_fingerprint(
    user_agent: str,
    ip_address: str,
    additional_data: str = "",
) -> str:
    """
    [Zero Trust] Generate token fingerprint for binding validation.

    Args:
        user_agent: Client user agent string
        ip_address: Client IP address
        additional_data: Additional binding data

    Returns:
        SHA256 fingerprint hash

    OWASP ASVS V3.5.1: Tokens bound to user context
    """
    data = f"{user_agent}|{ip_address}|{additional_data}"
    return hashlib.sha256(data.encode()).hexdigest()[:32]


def validate_fingerprint(
    stored_fingerprint: str,
    user_agent: str,
    ip_address: str,
    additional_data: str = "",
) -> bool:
    """
    [Zero Trust] Validate token fingerprint matches context.

    Args:
        stored_fingerprint: Fingerprint from token claims
        user_agent: Current client user agent
        ip_address: Current client IP
        additional_data: Additional binding data

    Returns:
        True if fingerprint matches
    """
    current_fingerprint = generate_fingerprint(user_agent, ip_address, additional_data)
    return secrets.compare_digest(stored_fingerprint, current_fingerprint)


# ==============================================================================
# TOKEN ROTATION
# ==============================================================================


class TokenRotationService:
    """
    [OWASP] Secure token rotation for refresh tokens.

    Features:
    - Single-use refresh tokens
    - Rotation detection
    - Grace period for concurrent requests
    """

    def __init__(self, redis_client: Any = None) -> None:
        self._redis = redis_client
        self.rotation_grace_period = 60  # seconds

    async def record_token_use(
        self,
        jti: str,
        user_id: str,
    ) -> bool:
        """
        Record refresh token usage for rotation tracking.

        Args:
            jti: Token unique identifier
            user_id: User ID

        Returns:
            True if this is first use, False if already used

        OWASP ASVS V3.5.2: Refresh token rotation
        """
        if not self._redis:
            logger.warning("jwt_enhanced.no_redis", action="record_token_use")
            return True

        key = f"token_used:{jti}"

        # Check if already used
        existing = await self._redis.get(key)
        if existing:
            # Token reuse detected!
            logger.warning(
                "jwt_enhanced.token_reuse_detected",
                jti=jti,
                user_id=user_id,
            )

            # Invalidate all tokens for this user (potential attack)
            await self.revoke_all_user_tokens(user_id)
            return False

        # Record usage with expiry (grace period + refresh token lifetime)
        # Convert days to seconds: days * 24 * 60 * 60
        refresh_lifetime = settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400
        ttl = refresh_lifetime + self.rotation_grace_period
        await self._redis.setex(key, ttl, datetime.now(UTC).isoformat())

        return True

    async def revoke_all_user_tokens(self, user_id: str) -> None:
        """
        [Zero Trust] Revoke all tokens for a user.

        Args:
            user_id: User ID to revoke tokens for

        OWASP ASVS V3.5.3: Token revocation
        """
        if not self._redis:
            logger.warning("jwt_enhanced.no_redis", action="revoke_all")
            return

        # Add user to revocation list
        key = f"user_revoked:{user_id}"
        await self._redis.setex(
            key,
            settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
            datetime.now(UTC).isoformat(),
        )

        logger.info(
            "jwt_enhanced.all_tokens_revoked",
            user_id=user_id,
        )

    async def is_user_revoked(self, user_id: str, issued_at: datetime) -> bool:
        """
        Check if user's tokens are revoked.

        Args:
            user_id: User ID
            issued_at: Token issued at timestamp

        Returns:
            True if token should be considered revoked
        """
        if not self._redis:
            return False

        key = f"user_revoked:{user_id}"
        revoked_at_str = await self._redis.get(key)

        if not revoked_at_str:
            return False

        try:
            revoked_at = datetime.fromisoformat(revoked_at_str.decode())
            return issued_at < revoked_at
        except Exception:
            return False


# ==============================================================================
# SESSION BINDING
# ==============================================================================


class SecureSessionBinding:
    """
    [Zero Trust] Bind sessions to device/network context.

    OWASP ASVS V3.7: Session management
    NIST SP 800-63B: Session binding
    """

    @staticmethod
    def create_session_hash(
        session_id: str,
        user_agent: str,
        ip_address: str,
    ) -> str:
        """
        Create secure session hash.

        Strategy: Split Hash
        Part 1: hash(session_id + user_agent) -> 32 chars
        Part 2: hash(ip_address) -> 32 chars
        Total: 64 chars
        """
        # Part 1: UA Binding (Strong)
        ua_data = f"{session_id}|{user_agent}"
        ua_hash = hashlib.sha256(ua_data.encode()).hexdigest()[:32]

        # Part 2: IP Binding (Variable)
        ip_hash = hashlib.sha256(ip_address.encode()).hexdigest()[:32]

        return f"{ua_hash}{ip_hash}"

    @staticmethod
    def validate_session_context(
        stored_hash: str,
        session_id: str,
        user_agent: str,
        ip_address: str,
        strict_ip: bool = False,
    ) -> bool:
        """
        Validate session context hasn't changed.

        Args:
            stored_hash: Original session hash (64 chars)
            session_id: Session ID
            user_agent: Current user agent
            ip_address: Current IP (ignored if strict_ip=False)
            strict_ip: Whether to enforce IP binding

        Returns:
            True if context is valid
        """
        if len(stored_hash) != 64:
            return False

        # Verify Part 1: UA
        current_ua_data = f"{session_id}|{user_agent}"
        current_ua_hash = hashlib.sha256(current_ua_data.encode()).hexdigest()[:32]
        stored_ua_part = stored_hash[:32]

        if not secrets.compare_digest(stored_ua_part, current_ua_hash):
            return False

        if strict_ip:
            # Verify Part 2: IP
            current_ip_hash = hashlib.sha256(ip_address.encode()).hexdigest()[:32]
            stored_ip_part = stored_hash[32:]
            return secrets.compare_digest(stored_ip_part, current_ip_hash)

        return True


# ==============================================================================
# AUDIT INTEGRATION
# ==============================================================================


async def log_security_event(
    session: AsyncSession,
    event_type: str,
    user_id: str | None,
    ip_address: str,
    user_agent: str,
    details: dict[str, Any],
    success: bool = True,
) -> None:
    """
    [OWASP ASVS V7] Log security event to audit trail.

    Args:
        session: Database session
        event_type: Type of event (login, logout, token_refresh, etc.)
        user_id: User ID if known
        ip_address: Client IP
        user_agent: Client user agent
        details: Additional event details
        success: Whether event was successful
    """
    try:
        from app.domains.observability.models.audit_model import AuditLog

        log = AuditLog(
            action=f"security.{event_type}",
            entity_type="Session",
            entity_id=str(user_id) if user_id else "anonymous",
            user_id=user_id,
            username=details.get("username", "unknown"),
            ip_address=ip_address,
            user_agent=user_agent,
            details=details,
            success=success,
            severity="warning" if not success else "info",
        )
        session.add(log)
        await session.commit()

    except Exception:
        logger.exception("jwt_enhanced.audit_log_failed", event_type=event_type)


# ==============================================================================
# EXPORTS
# ==============================================================================

__all__ = [
    "SecureSessionBinding",
    "TokenRotationService",
    "generate_fingerprint",
    "log_security_event",
    "validate_fingerprint",
]
