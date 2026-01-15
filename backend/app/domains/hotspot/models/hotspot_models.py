"""
Hotspot Platform Models - Campus NMS vNext
Standard: OWASP ASVS + GDPR Compliance + Zero Trust
Features: OAuth Identity, Device Management, Auth Events
"""

# [CRITICAL] Do NOT use 'from __future__ import annotations' here.
# Use explicit typing.Optional, typing.List, typing.Dict for compatibility.

from datetime import UTC, datetime
from enum import Enum
from typing import TYPE_CHECKING, Any

from sqlalchemy import (
    BigInteger,
    Column,
    DateTime,
    Index,
    String,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, Relationship, SQLModel

if TYPE_CHECKING:
    pass


def utcnow() -> datetime:
    """Helper timestamp UTC timezone-aware."""
    return datetime.now(UTC)


# ==============================================================================
# ENUMS
# ==============================================================================


class OAuthProvider(str, Enum):
    """Supported OAuth providers."""

    GOOGLE = "google"
    MICROSOFT = "microsoft"
    FACEBOOK = "facebook"
    GITHUB = "github"


class AuthEventType(str, Enum):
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
    REGISTER = "register"  # Guest self-registration
    VOUCHER_LOGIN = "voucher_login"
    SYSTEM = "system"  # System events (ZTP, Maintenance)
    DISCOVERY = "discovery"  # SNMP Discovery events


class VoucherStatus(str, Enum):
    ACTIVE = "active"
    USED = "used"
    EXPIRED = "expired"
    VOID = "void"


class DeviceStatus(str, Enum):
    """Status of registered user devices."""

    ACTIVE = "active"
    BLOCKED = "blocked"
    EXPIRED = "expired"


# ==============================================================================
# 1. OAUTH IDENTITY (Google/Microsoft Link)
# ==============================================================================


class UserOAuthIdentity(SQLModel, table=True):
    """
    [HOTSPOT] OAuth identity linked to a campus user.

    Use Case:
    - Mahasiswa login via Google (@mhs.politala.ac.id)
    - System auto-creates RADIUS user based on email domain policy
    - This table links OAuth identity to internal username

    Security (OWASP ASVS):
    - V2.7.1: OAuth provider verification
    - V2.10.1: Secure credential storage
    - V8.2.2: Data classification (PII)

    GDPR Compliance:
    - Email stored for identification
    - profile_data may contain PII (name, picture)
    - Consent tracked for privacy compliance
    """

    __tablename__ = "user_oauth_identities"
    __table_args__ = (
        UniqueConstraint("provider", "provider_user_id", name="uq_oauth_provider_user"),
        Index("ix_oauth_username", "username"),
        Index("ix_oauth_email", "email"),
        Index("ix_oauth_profile_data", "profile_data", postgresql_using="gin"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # Internal username (maps to radcheck.username)
    username: str = Field(
        index=True,
        max_length=64,
        nullable=False,
        description="Internal RADIUS username (e.g., oauth_12345@mhs.politala.ac.id)",
    )

    # OAuth Provider Info
    provider: OAuthProvider = Field(
        index=True,
        description="OAuth provider (google, microsoft, etc.)",
    )
    provider_user_id: str = Field(
        max_length=255,
        nullable=False,
        description="User ID from OAuth provider (sub claim)",
    )

    # User Identity (PII - handle with care)
    email: str = Field(
        index=True,
        max_length=255,
        nullable=False,
        description="Email from OAuth provider (used for domain policy matching)",
    )
    email_verified: bool = Field(
        default=False,
        description="Whether email is verified by OAuth provider",
    )

    # [GDPR] Profile data from OAuth (optional, consent required)
    profile_data: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
        description="OAuth profile data (name, picture). Requires consent.",
    )

    # Consent Tracking (GDPR Article 7)
    consent_given: bool = Field(
        default=True,
        description="User consented to profile data storage",
    )
    consent_given_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )

    # Status
    is_active: bool = Field(
        default=True,
        index=True,
        description="Whether OAuth link is active",
    )

    # Tokens (encrypted at rest in production)
    # Note: Only store refresh token if needed for offline access
    access_token_hash: str | None = Field(
        default=None,
        max_length=255,
        description="Hashed access token (for validation only)",
    )
    refresh_token_encrypted: str | None = Field(
        default=None,
        sa_column=Column(String(512)),
        description="Encrypted refresh token (if offline access needed)",
    )
    token_expires_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )

    # Session Info
    last_login_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )
    last_login_ip: str | None = Field(
        default=None,
        max_length=45,
    )

    # Audit
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True), server_default=text("now()"), nullable=False
        ),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )

    # Relationships (to be added when User model is ready)
    devices: list["AccessDevice"] = Relationship(
        back_populates="oauth_identity", sa_relationship_kwargs={"lazy": "selectin"}
    )

    def __repr__(self) -> str:
        return (
            f"<UserOAuthIdentity(provider='{self.provider}', "
            f"email='{self.email}', username='{self.username}')>"
        )


# ==============================================================================
# 2. ACCESS DEVICE (Registered MAC Addresses)
# ==============================================================================


class AccessDevice(SQLModel, table=True):
    """
    [HOTSPOT] User-registered devices (MAC addresses) for auto-login.

    Use Case:
    - User registers device MAC via self-service portal
    - Device limit per user based on email domain policy
    - MAC cached in Redis for fast RADIUS lookup

    Security:
    - MAC spoofing detection via AP correlation
    - Device limit enforcement (Zero Trust)
    - Audit trail for device changes
    """

    __tablename__ = "access_devices"
    __table_args__ = (
        UniqueConstraint("mac_address", name="uq_access_device_mac"),
        Index("ix_access_device_oauth", "oauth_identity_id"),
        Index("ix_access_device_status", "status"),
        Index("ix_access_device_last_seen", "last_seen_at"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # Owner (via OAuth identity)
    oauth_identity_id: int = Field(
        foreign_key="user_oauth_identities.id",
        nullable=False,
        index=True,
    )

    # Device Identity
    mac_address: str = Field(
        unique=True,
        index=True,
        max_length=17,
        nullable=False,
        description="Normalized MAC (XX:XX:XX:XX:XX:XX)",
    )
    device_name: str | None = Field(
        default=None,
        max_length=100,
        description="User-friendly name (e.g., 'iPhone Budi')",
    )
    device_type: str | None = Field(
        default=None,
        max_length=50,
        description="Device type (smartphone, laptop, tablet)",
    )

    # Status
    status: DeviceStatus = Field(
        default=DeviceStatus.ACTIVE,
        index=True,
    )

    # Auto-login (MAC caching)
    is_auto_login_enabled: bool = Field(
        default=True,
        description="If True, device can bypass captive portal",
    )
    cache_expires_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
        description="When Redis cache entry should expire",
    )

    # Last Activity (updated by accounting)
    last_seen_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )
    last_seen_ap: str | None = Field(
        default=None,
        max_length=128,
        description="Last AP (Called-Station-ID)",
    )
    last_ip_address: str | None = Field(
        default=None,
        max_length=45,
    )

    # Fingerprint (for device type detection)
    dhcp_fingerprint: str | None = Field(
        default=None,
        max_length=255,
        description="DHCP fingerprint for device identification",
    )
    user_agent: str | None = Field(
        default=None,
        max_length=512,
        description="Last User-Agent from captive portal",
    )

    def __repr__(self) -> str:
        return (
            f"<AccessDevice(mac='{self.mac_address}', "
            f"user='{self.oauth_identity_id}', status={self.status})>"
        )

    # Audit
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True), server_default=text("now()"), nullable=False
        ),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )
    registered_from_ip: str | None = Field(
        default=None,
        max_length=45,
    )

    # Relationships
    oauth_identity: UserOAuthIdentity = Relationship(
        back_populates="devices", sa_relationship_kwargs={"lazy": "selectin"}
    )


# ==============================================================================
# 3. AUTH EVENT (User-Facing Audit Log)
# ==============================================================================


class AuthEvent(SQLModel, table=True):
    """
    [AUDIT] User-facing authentication events.

    Different from AdminLoginEvent (which tracks admin portal access).
    This table tracks hotspot user authentication events.

    Use Cases:
    - User can view their login history in self-service portal
    - Security team can investigate suspicious activity
    - Compliance reporting

    OWASP ASVS V7.1.1: Audit logging for authentication events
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
    oauth_provider: OAuthProvider | None = Field(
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
            DateTime(timezone=True), server_default=text("now()"), nullable=False
        ),
    )

    # [GDPR] Privacy flags
    is_anonymized: bool = Field(
        default=False,
        description="True if PII has been anonymized",
    )


# ==============================================================================
# 4. PASSWORD RESET TOKEN (Self-Service)
# ==============================================================================


class HotspotPasswordResetToken(SQLModel, table=True):
    """
    [HOTSPOT] One-time password reset tokens for guests/vouchers.

    Use Case:
    - User forgets password
    - Requests reset via email (username assumed to be email)
    - Receives link with token
    """

    __tablename__ = "hotspot_reset_tokens"
    __table_args__ = (
        Index("ix_hotspot_reset_token", "token", unique=True),
        Index("ix_hotspot_reset_username", "username"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # User Identity (Email/Username)
    username: str = Field(
        max_length=255,
        nullable=False,
        index=True,
    )

    # Token
    token: str = Field(
        max_length=128,
        unique=True,
        nullable=False,
        index=True,
    )

    # Lifecycle
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True), server_default=text("now()"), nullable=False
        ),
    )
    expires_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    used: bool = Field(default=False)
    used_at: datetime | None = Field(
        default=None, sa_column=Column(DateTime(timezone=True))
    )

    ip_address: str | None = Field(default=None, max_length=45)

    def is_valid(self) -> bool:
        if self.used:
            return False
        return utcnow() <= self.expires_at


# ==============================================================================
# 5. VOUCHER SYSTEM
# ==============================================================================


class VoucherTemplate(SQLModel, table=True):
    """
    [HOTSPOT] Templates for generating bulk vouchers.
    """

    __tablename__ = "voucher_templates"

    id: int | None = Field(default=None, primary_key=True)
    name: str = Field(max_length=100, unique=True, index=True)
    description: str | None = Field(default=None)

    # RADIUS Limits
    session_timeout_minutes: int = Field(default=60)  # Session-Timeout
    simultaneous_use: int = Field(default=1)  # Simultaneous-Use

    # Bandwidth Limits (WISPr)
    max_down_kbps: int = Field(default=1024)
    max_up_kbps: int = Field(default=1024)

    # Data Limits (Coova/Chilli/Mikrotik)
    max_data_mb: int = Field(default=0, description="0 = Unlimited")

    price: float = Field(default=0.0)

    # Relationships
    vouchers: list["HotspotVoucher"] = Relationship(
        back_populates="template", sa_relationship_kwargs={"lazy": "selectin"}
    )


class HotspotVoucher(SQLModel, table=True):
    """
    [HOTSPOT] Individual access vouchers.
    Technically a RADIUS user where username==code.
    """

    __tablename__ = "hotspot_vouchers"
    __table_args__ = (
        Index("ix_hotspot_voucher_code", "code", unique=True),
        Index("ix_hotspot_voucher_batch", "batch_id"),
        Index(
            "ix_hotspot_voucher_status_template_created",
            "status",
            "template_id",
            "created_at",
        ),
    )

    id: int | None = Field(default=None, primary_key=True)

    code: str = Field(max_length=20, unique=True, index=True, description="Login Code")
    status: VoucherStatus = Field(default=VoucherStatus.ACTIVE, index=True)

    template_id: int = Field(foreign_key="voucher_templates.id")
    batch_id: str = Field(index=True, description="UUID for bulk generation grouping")

    # Usage Tracking
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    expires_at: datetime | None = Field(
        default=None, sa_column=Column(DateTime(timezone=True))
    )

    first_used_at: datetime | None = Field(
        default=None, sa_column=Column(DateTime(timezone=True))
    )
    used_by_mac: str | None = Field(default=None, max_length=17)

    # Relationships
    template: VoucherTemplate = Relationship(back_populates="vouchers")

    # Link to Event Guest (Optional)
    guest_id: int | None = Field(default=None, foreign_key="event_guests.id")
    guest: "EventGuest" = Relationship(
        back_populates="voucher", sa_relationship_kwargs={"lazy": "selectin"}
    )


# ==============================================================================
# 6. EVENT WIFI SYSTEM
# ==============================================================================


class WifiEvent(SQLModel, table=True):
    """
    [HOTSPOT] Temporary Wi-Fi access for Events.
    """

    __tablename__ = "wifi_events"

    id: int | None = Field(default=None, primary_key=True)
    name: str = Field(max_length=100)
    description: str | None = Field(default=None)

    start_time: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False)
    )
    end_time: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False)
    )

    # Configuration
    ssid: str | None = Field(default=None, description="Dedicated SSID if applicable")

    # Default Limits for this event
    default_bandwidth_mbps: int = Field(default=5)

    organizer_email: str | None = Field(default=None)

    created_at: datetime = Field(
        default_factory=utcnow, sa_column=Column(DateTime(timezone=True))
    )

    guests: list["EventGuest"] = Relationship(
        back_populates="event", sa_relationship_kwargs={"lazy": "selectin"}
    )


class EventGuest(SQLModel, table=True):
    """
    [HOTSPOT] Invited guest for an event.
    """

    __tablename__ = "event_guests"
    __table_args__ = (
        UniqueConstraint("event_id", "email", name="uq_event_guest_email"),
    )

    id: int | None = Field(default=None, primary_key=True)
    event_id: int = Field(foreign_key="wifi_events.id")

    name: str = Field(max_length=100)
    email: str = Field(max_length=255)
    phone: str | None = Field(default=None, max_length=20)

    # Check-in status
    is_present: bool = Field(default=False)
    checked_in_at: datetime | None = Field(
        default=None, sa_column=Column(DateTime(timezone=True))
    )

    # Relationships
    event: WifiEvent = Relationship(back_populates="guests")
    voucher: HotspotVoucher | None = Relationship(
        back_populates="guest", sa_relationship_kwargs={"lazy": "selectin"}
    )
