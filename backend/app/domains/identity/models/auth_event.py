from enum import StrEnum
from typing import TYPE_CHECKING, Any

from sqlalchemy import BigInteger, Column, DateTime, Index, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel

from app.core.datetime_utils import utcnow

if TYPE_CHECKING:
    from datetime import datetime


class AuthEventType(StrEnum):
    """Types of authentication events for audit."""

    LOGIN_SUCCESS = "login_success"
    LOGIN_FAILED = "login_failed"
    LOGOUT = "logout"
    SESSION_EXPIRED = "session_expired"
    DEVICE_REGISTERED = "device_registered"
    DEVICE_REMOVED = "device_removed"
    OAUTH_LINKED = "oauth_linked"
    OAUTH_UNLINKED = "oauth_unlinked"
    MAC_CACHED = "mac_cached"
    CAPTIVE_BYPASS = "captive_bypass"
    REGISTER = "register"
    VOUCHER_LOGIN = "voucher_login"
    SYSTEM = "system"  # System events (ZTP, Maintenance)
    DISCOVERY = "discovery"  # SNMP Discovery events


class AuthEvent(SQLModel, table=True):
    """
    [AUDIT] User-facing authentication and system events.
    Moved from hotspot to identity to support cross-domain usage (ZTP).
    """

    __tablename__ = "auth_events"
    __table_args__ = (
        Index("ix_auth_event_username", "username"),
        Index("ix_auth_event_type_time", "event_type", "created_at"),
        Index("ix_auth_event_mac", "mac_address"),
        Index("ix_auth_event_extra_data", "extra_data", postgresql_using="gin"),
    )

    id: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, autoincrement=True, primary_key=True),
    )

    # Identity
    username: str = Field(
        index=True,
        max_length=64,
        nullable=False,
    )
    mac_address: str | None = Field(
        default=None,
        max_length=17,
    )

    # Event Details
    event_type: AuthEventType = Field(
        index=True,
        description="Type of authentication event",
    )
    event_result: str = Field(
        max_length=20,
        default="success",
        description="success, failed, or specific error code",
    )
    event_message: str | None = Field(
        default=None,
        max_length=500,
        description="Human-readable event description",
    )

    # Context
    ip_address: str | None = Field(
        default=None,
        max_length=45,
    )
    user_agent: str | None = Field(
        default=None,
        max_length=512,
    )
    nas_identifier: str | None = Field(
        default=None,
        max_length=128,
        description="AP/NAS that processed the auth",
    )

    # OAuth Context (if applicable)
    # Note: Import OAuthProvider here if needed, or keep as string for decoupling
    oauth_provider: str | None = Field(
        default=None,
    )

    # Extra data (for debugging/forensics)
    extra_data: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
    )

    # Timestamp
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )

    # [GDPR] Privacy flags
    is_anonymized: bool = Field(
        default=False,
        description="True if PII has been anonymized",
    )
