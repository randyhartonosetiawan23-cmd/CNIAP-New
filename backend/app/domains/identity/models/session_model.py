"""
Session Management Models - CNIAP Enterprise v0.9
Standard: OWASP ASVS V3 (Session Management)
Feature: Server-side session tracking with JWT validation
"""

from datetime import UTC, datetime
from typing import TYPE_CHECKING, Optional

from sqlalchemy import Column, DateTime, Index, text
from sqlalchemy.orm import Mapped
from sqlmodel import Field, Relationship, SQLModel

if TYPE_CHECKING:
    from app.domains.identity.models.user_model import AdminUser


def utcnow() -> datetime:
    """Helper timestamp UTC timezone-aware."""
    return datetime.now(UTC)


# ==============================================================================
# ADMIN SESSION TRACKING
# ==============================================================================


class AdminSession(SQLModel, table=True):
    """
    [SECURITY] Admin session tracking for Zero Trust monitoring.
    Complements JWT tokens with server-side validation & revocation.

    OWASP ASVS V3.2: Session binding & invalidation
    OWASP ASVS V3.3: Token-based session management
    OWASP ASVS V3.5: Session timeout

    Use Cases:
    - JWT token revocation (logout, password change)
    - Concurrent session limiting
    - Suspicious activity detection (geo anomaly, device change)
    - Trusted device tracking
    """

    __tablename__ = "admin_sessions"
    __table_args__ = (
        Index("ix_session_user_id", "user_id"),
        Index("ix_session_token_id", "token_id", unique=True),
        Index("ix_session_active", "is_active", "expires_at"),
        Index("ix_session_device", "device_fingerprint"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # Session identity (JWT jti claim for revocation)
    token_id: str = Field(
        max_length=64,
        unique=True,
        nullable=False,
        index=True,
        description="JWT jti claim - unique token identifier for revocation",
    )

    # User reference
    user_id: int = Field(foreign_key="admin_users.id", nullable=False, index=True)

    # Session context
    ip_address: str = Field(
        max_length=45,
        nullable=False,
        description="Client IP at session creation",
    )
    user_agent: str | None = Field(
        default=None,
        max_length=512,
        description="Browser User-Agent string",
    )

    # [ZERO TRUST] Device fingerprinting for trusted device tracking
    device_fingerprint: str | None = Field(
        default=None,
        max_length=128,
        index=True,
        description="Browser fingerprint hash (canvas, WebGL, fonts, etc.)",
    )
    device_name: str | None = Field(
        default=None,
        max_length=128,
        description="User-friendly device name (e.g., 'Chrome on MacBook Pro')",
    )
    is_trusted_device: bool = Field(
        default=False,
        description="True if user marked this device as trusted",
    )

    # Geolocation (optional, via IP lookup at session creation)
    geo_country: str | None = Field(
        default=None,
        max_length=2,
        description="ISO country code",
    )
    geo_city: str | None = Field(default=None, max_length=128)
    geo_lat: float | None = Field(default=None)
    geo_lon: float | None = Field(default=None)

    # Session lifecycle
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
        description="Session start time",
    )
    expires_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False, index=True),
        description="Session absolute expiry (enforce server-side)",
    )
    last_activity_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
        description="Last API request timestamp (for idle timeout)",
    )

    # Session status
    is_active: bool = Field(
        default=True,
        index=True,
        description="False = session revoked/logged out",
    )
    revoked_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
        description="When session was terminated",
    )
    revoke_reason: str | None = Field(
        default=None,
        max_length=255,
        description="logout, admin_revoke, password_change, suspicious_activity, mfa_failed",
    )

    # [MFA] Multi-factor authentication tracking
    mfa_verified: bool = Field(
        default=False,
        description="True if MFA challenge passed during this session",
    )
    mfa_verified_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )

    # Relationship
    # [FIX] Mapped[...] required by SQLAlchemy 2.x — AdminUser imported under TYPE_CHECKING only
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    user: Mapped[Optional["AdminUser"]] = Relationship(  # noqa: UP045
        back_populates="sessions",
        sa_relationship_kwargs={"lazy": "selectin"},
    )

    def is_expired(self) -> bool:
        """Check if session has passed absolute expiry time."""
        return utcnow() > self.expires_at

    def is_idle_timeout(self, *, idle_minutes: int = 30) -> bool:
        """
        Check if session exceeded idle timeout.

        Args:
            idle_minutes: Maximum minutes of inactivity (keyword-only)
        """
        from datetime import timedelta

        idle_threshold = utcnow() - timedelta(minutes=idle_minutes)
        return self.last_activity_at < idle_threshold

    def can_access(self, *, require_mfa: bool = False) -> bool:
        """
        Validate if session is usable.

        Args:
            require_mfa: Whether to enforce MFA verification (keyword-only)

        Returns:
            True if session is active, not expired, and MFA satisfied
        """
        if not self.is_active:
            return False
        if self.is_expired():
            return False
        return not (require_mfa and not self.mfa_verified)

    def __repr__(self) -> str:
        return (
            f"<AdminSession(id={self.id}, token_id={self.token_id[:8]}..., "
            f"user_id={self.user_id}, active={self.is_active})>"
        )
