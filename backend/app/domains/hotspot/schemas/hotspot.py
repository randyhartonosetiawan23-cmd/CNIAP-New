"""
Hotspot Platform Schemas - Campus NMS vNext
Standard: OWASP ASVS + GDPR Compliance + Zero Trust
Matches: models/hotspot.py
"""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

# ==============================================================================
# ENUMS (Mirror from models)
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


class DeviceStatus(str, Enum):
    """Status of registered user devices."""

    ACTIVE = "active"
    BLOCKED = "blocked"
    EXPIRED = "expired"


class VoucherStatus(str, Enum):
    ACTIVE = "active"
    USED = "used"
    EXPIRED = "expired"
    VOID = "void"


# ==============================================================================
# 1. OAUTH IDENTITY SCHEMAS
# ==============================================================================


class UserOAuthIdentityBase(BaseModel):
    """Base schema for OAuth identity."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    provider: OAuthProvider = Field(..., description="OAuth provider")
    email: str = Field(..., max_length=255, description="Email from OAuth provider")
    email_verified: bool = Field(default=False, description="Whether email is verified")
    consent_given: bool = Field(
        default=True, description="User consented to data storage"
    )


class UserOAuthIdentityCreate(UserOAuthIdentityBase):
    """Schema for creating OAuth identity via OAuth callback."""

    provider_user_id: str = Field(
        ..., max_length=255, description="User ID from OAuth provider (sub claim)"
    )
    profile_data: dict[str, Any] = Field(
        default_factory=dict, description="OAuth profile data"
    )
    access_token_hash: str | None = Field(
        default=None, description="Hashed access token"
    )
    refresh_token_encrypted: str | None = Field(
        default=None, description="Encrypted refresh token"
    )
    token_expires_at: datetime | None = None


class UserOAuthIdentityRead(UserOAuthIdentityBase):
    """Schema for reading OAuth identity (response)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str = Field(..., description="Internal RADIUS username")
    is_active: bool
    last_login_at: datetime | None = None
    created_at: datetime


class UserOAuthIdentityUpdate(BaseModel):
    """Schema for updating OAuth identity."""

    model_config = ConfigDict(extra="forbid")

    is_active: bool | None = None
    consent_given: bool | None = None
    profile_data: dict[str, Any] | None = None


# ==============================================================================
# 2. ACCESS DEVICE SCHEMAS
# ==============================================================================


class AccessDeviceBase(BaseModel):
    """Base schema for registered devices."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    mac_address: str = Field(
        ...,
        max_length=17,
        pattern=r"^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$",
        description="MAC address (XX:XX:XX:XX:XX:XX)",
    )
    device_name: str | None = Field(
        default=None, max_length=100, description="User-friendly device name"
    )
    device_type: str | None = Field(
        default=None, max_length=50, description="smartphone, laptop, tablet"
    )

    @field_validator("mac_address", mode="before")
    @classmethod
    def normalize_mac(cls, v: str) -> str:
        """Normalize MAC to uppercase with colons."""
        if v:
            v = v.upper().replace("-", ":").replace(".", ":")
        return v


class AccessDeviceCreate(AccessDeviceBase):
    """Schema for registering a new device."""

    oauth_identity_id: int = Field(..., description="Owner OAuth identity ID")
    is_auto_login_enabled: bool = Field(
        default=True, description="Allow auto-login via MAC"
    )


class AccessDeviceRead(AccessDeviceBase):
    """Schema for reading device info (response)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    oauth_identity_id: int
    status: DeviceStatus
    is_auto_login_enabled: bool
    last_seen_at: datetime | None = None
    last_seen_ap: str | None = None
    last_ip_address: str | None = None
    created_at: datetime


class AccessDeviceUpdate(BaseModel):
    """Schema for updating device."""

    model_config = ConfigDict(extra="forbid")

    device_name: str | None = None
    device_type: str | None = None
    status: DeviceStatus | None = None
    is_auto_login_enabled: bool | None = None


# ==============================================================================
# 3. AUTH EVENT SCHEMAS (Read-only for audit)
# ==============================================================================


class AuthEventRead(BaseModel):
    """Schema for reading auth events (audit log)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    mac_address: str | None = None
    event_type: AuthEventType
    event_result: str
    event_message: str | None = None
    ip_address: str | None = None
    nas_identifier: str | None = None
    oauth_provider: OAuthProvider | None = None
    created_at: datetime
    is_anonymized: bool = False


class AuthEventListResponse(BaseModel):
    """Paginated list of auth events."""

    items: list[AuthEventRead]
    total: int
    page: int
    page_size: int


# ==============================================================================
# 4. VOUCHER & EVENT SCHEMAS
# ==============================================================================


class VoucherTemplateBase(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str = Field(..., max_length=100)
    description: str | None = None
    session_timeout_minutes: int = Field(default=60, ge=0)
    simultaneous_use: int = Field(default=1, ge=1)
    max_down_kbps: int = Field(default=1024, ge=0)
    max_up_kbps: int = Field(default=1024, ge=0)
    max_data_mb: int = Field(default=0, ge=0)
    price: float = Field(default=0.0, ge=0)


class VoucherTemplateCreate(VoucherTemplateBase):
    pass


class VoucherTemplateRead(VoucherTemplateBase):
    model_config = ConfigDict(from_attributes=True)
    id: int


class VoucherGenerateRequest(BaseModel):
    template_id: int
    count: int = Field(default=1, ge=1, le=1000)


class VoucherRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    status: VoucherStatus
    batch_id: str
    template_id: int
    template_name: str | None = None
    created_at: datetime
    expires_at: datetime | None = None
    first_used_at: datetime | None = None
    used_by_mac: str | None = None


class VoucherUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: VoucherStatus | None = None
    expires_at: datetime | None = None
    used_by_mac: str | None = None


class WifiEventBase(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(..., max_length=100)
    description: str | None = None
    start_time: datetime
    end_time: datetime
    ssid: str | None = None
    default_bandwidth_mbps: int = Field(default=5)
    organizer_email: str | None = None


class WifiEventCreate(WifiEventBase):
    pass


class WifiEventRead(WifiEventBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime


class EventGuestRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    email: str
    is_present: bool
    voucher: VoucherRead | None = None
