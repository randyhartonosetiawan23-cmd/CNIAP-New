# [CRITICAL] Do NOT use '' here.
"""
Password Security Models - CNIAP Enterprise v2.3.0
Standard: OWASP ASVS V2.1 (Password Security)
Feature: Password history & policy enforcement
"""

# Use explicit typing.Optional, typing.List, typing.Dict for compatibility.

from datetime import UTC, datetime

from sqlalchemy import Column, DateTime, ForeignKey, Index, Integer, text
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    """Helper timestamp UTC timezone-aware."""
    return datetime.now(UTC)


# ==============================================================================
# PASSWORD HISTORY TRACKING
# ==============================================================================


class PasswordHistory(SQLModel, table=True):
    """
    [SECURITY] Password history to prevent reuse.

    OWASP ASVS V2.1.8: Password history of at least 24 previous passwords
    OWASP ASVS V2.1.12: No common passwords

    Purpose:
    - Prevent password reuse (security compliance)
    - Track password change patterns (audit)
    - Enforce password rotation policies

    Retention:
    - Keep last 24 passwords per user
    - Auto-purge older entries (background job)
    """

    __tablename__ = "password_history"
    __table_args__ = (Index("ix_password_history_user_time", "user_id", "changed_at"),)

    id: int | None = Field(default=None, primary_key=True)

    user_id: int = Field(
        foreign_key="admin_users.id",
        nullable=False,
        index=True,
        description="AdminUser who changed password",
    )

    # Hashed password (same algorithm as AdminUser.hashed_password)
    # NEVER store plaintext! Use bcrypt/argon2id
    password_hash: str = Field(
        max_length=255,
        nullable=False,
        description="Bcrypt/Argon2 hash of previous password",
    )

    # Timestamp of password change
    changed_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
            index=True,
        ),
        description="When this password was set",
    )

    # Context: who/what triggered the change
    changed_by: str | None = Field(
        default=None,
        max_length=64,
        description="admin_self, admin_reset, system_force, user_forgot",
    )

    # Optional: IP address where password was changed
    changed_from_ip: str | None = Field(
        default=None,
        max_length=45,
        description="IP address of password change request",
    )

    def __repr__(self) -> str:
        return (
            f"<PasswordHistory(id={self.id}, user_id={self.user_id}, "
            f"changed_at={self.changed_at.isoformat()})>"
        )


# ==============================================================================
# PASSWORD RESET TOKENS
# ==============================================================================


class PasswordResetToken(SQLModel, table=True):
    """
    [SECURITY] One-time password reset tokens.

    OWASP ASVS V2.1.11: Forgotten password

    Flow:
    1. User requests reset → generate token
    2. Send token via email (secure link)
    3. User clicks link → validate token
    4. Set new password → expire token

    Security:
    - Short expiry (15-30 minutes)
    - Single use only
    - Cryptographically random
    """

    __tablename__ = "password_reset_tokens"
    __table_args__ = (
        Index("ix_password_reset_token", "token", unique=True),
        Index("ix_password_reset_user", "user_id"),
    )

    id: int | None = Field(default=None, primary_key=True)

    user_id: int = Field(
        sa_column=Column(
            Integer,
            ForeignKey("admin_users.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
    )

    # Cryptographically random token (e.g., secrets.token_urlsafe(32))
    token: str = Field(
        max_length=128,
        unique=True,
        nullable=False,
        index=True,
        description="URL-safe random token",
    )

    # Lifecycle
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )
    expires_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
        description="Token expiry (typically 15-30 minutes from creation)",
    )

    # Single use flag
    used: bool = Field(default=False, description="True after token is consumed")
    used_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )

    # Request context (for audit)
    requested_from_ip: str | None = Field(default=None, max_length=45)
    used_from_ip: str | None = Field(default=None, max_length=45)

    def is_valid(self) -> bool:
        """Check if token is usable (not expired, not used)."""
        if self.used:
            return False
        return utcnow() <= self.expires_at

    def __repr__(self) -> str:
        return (
            f"<PasswordResetToken(id={self.id}, user_id={self.user_id}, "
            f"used={self.used}, valid={self.is_valid()})>"
        )
