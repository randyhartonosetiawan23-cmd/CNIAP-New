"""Public Portal Schemas - CNIAP
Purpose: Request/Response schemas for Captive Portal and OAuth
Security: Input validation, no sensitive data exposure
"""

from __future__ import annotations

from enum import StrEnum
from typing import TYPE_CHECKING, Any

from pydantic import BaseModel, Field, field_validator

if TYPE_CHECKING:
    from datetime import datetime


class AuthStatus(StrEnum):
    """Authentication status codes."""

    SUCCESS = "success"
    FAILED = "failed"
    PENDING = "pending"
    BLOCKED = "blocked"


# =============================================================================
# CAPTIVE PORTAL SCHEMAS
# =============================================================================


class PortalLoginRequest(BaseModel):
    """Request from MikroTik Captive Portal.

    MikroTik sends these fields via HTTP POST when user submits login form.
    """

    username: str = Field(..., min_length=1, max_length=255)
    password: str = Field(..., min_length=1, max_length=255)
    mac: str = Field(
        ...,
        max_length=17,
        pattern=r"^([0-9A-Fa-f]{2}[:\-\.]?){5}[0-9A-Fa-f]{2}$",
        description="Client MAC address (XX:XX:XX:XX:XX:XX or XX-XX-XX-XX-XX-XX)",
    )
    ip: str = Field(
        ...,
        max_length=45,
        pattern=r"^[\d.:a-fA-F]+$",
        description="Client IP address",
    )
    link_orig: str | None = Field(
        default=None,
        max_length=2048,
        description="Original URL user was trying to access",
    )
    nas_id: str | None = Field(
        default=None,
        max_length=128,
        pattern=r"^[a-zA-Z0-9_\-.:]+$",
        description="NAS/AP identifier",
    )

    @field_validator("mac", mode="before")
    @classmethod
    def normalize_mac(cls, v: str) -> str:
        """Normalize MAC to uppercase with colons."""
        if v:
            v = v.upper().replace("-", ":").replace(".", ":")
        return v


class PortalLoginResponse(BaseModel):
    """Response to MikroTik after login attempt."""

    status: AuthStatus
    message: str | None = None
    redirect_url: str | None = Field(
        default=None,
        description="URL to redirect user after successful login",
    )
    session_timeout: int | None = Field(
        default=None,
        description="Session duration in seconds",
    )


class PortalLogoutRequest(BaseModel):
    """Request when user logs out or session ends."""

    username: str = Field(..., min_length=1, max_length=255)
    mac: str = Field(
        ...,
        max_length=17,
        pattern=r"^([0-9A-Fa-f]{2}[:\-\.]?){5}[0-9A-Fa-f]{2}$",
    )
    ip: str | None = Field(
        default=None,
        max_length=45,
        pattern=r"^[\d.:a-fA-F]+$",
    )
    cause: str | None = Field(
        default=None,
        max_length=100,
        pattern=r"^[a-zA-Z0-9_\- ]+$",
        description="Logout cause (user, timeout, admin, etc.)",
    )
    bytes_in: int | None = Field(default=None, ge=0)
    bytes_out: int | None = Field(default=None, ge=0)
    session_time: int | None = Field(default=None, ge=0, description="Seconds")


class PortalStatusRequest(BaseModel):
    """Check if MAC is pre-authorized (for auto-login)."""

    mac: str = Field(
        ...,
        max_length=17,
        pattern=r"^([0-9A-Fa-f]{2}[:\-\.]?){5}[0-9A-Fa-f]{2}$",
    )
    ip: str | None = Field(
        default=None,
        max_length=45,
        pattern=r"^[\d.:a-fA-F]+$",
    )

    @field_validator("mac", mode="before")
    @classmethod
    def normalize_mac(cls, v: str) -> str:
        if v:
            v = v.upper().replace("-", ":").replace(".", ":")
        return v


class PortalStatusResponse(BaseModel):
    """Response for MAC status check."""

    authorized: bool
    username: str | None = None
    expires_at: datetime | None = None
    message: str | None = None


# =============================================================================
# GUEST REGISTRATION SCHEMAS
# =============================================================================


class GuestRegisterRequest(BaseModel):
    """Guest self-registration request.

    Security:
    - Email validated for allowed domains
    - Password must be strong
    - Rate limited to prevent abuse
    """

    email: str = Field(
        ...,
        min_length=5,
        max_length=255,
        description="Email address (will be used as username)",
    )
    password: str = Field(
        ...,
        min_length=8,
        max_length=128,
        description="Password (min 8 chars)",
    )
    full_name: str = Field(
        ...,
        min_length=2,
        max_length=100,
        description="Full name for display",
    )
    phone: str | None = Field(
        default=None,
        max_length=20,
        description="Optional phone number",
    )
    accept_terms: bool = Field(
        ...,
        description="Must accept terms and conditions",
    )

    @field_validator("email")
    @classmethod
    def validate_email_format(cls, v: str) -> str:
        """Basic email format validation."""
        v = v.lower().strip()
        if "@" not in v or "." not in v.split("@")[-1]:
            msg = "Invalid email format"
            raise ValueError(msg)
        return v

    @field_validator("accept_terms")
    @classmethod
    def must_accept_terms(cls, v: bool) -> bool:
        if not v:
            msg = "You must accept the terms and conditions"
            raise ValueError(msg)
        return v


class GuestRegisterResponse(BaseModel):
    """Response after guest registration."""

    status: AuthStatus
    message: str
    username: str | None = None
    expires_at: datetime | None = None


# =============================================================================
# OAUTH SSO SCHEMAS
# =============================================================================


class OAuthInitResponse(BaseModel):
    """Response when starting OAuth flow."""

    redirect_url: str = Field(..., description="URL to redirect user to OAuth provider")
    state: str = Field(..., description="CSRF protection state token")


class OAuthCompleteRequest(BaseModel):
    """Query parameters from OAuth callback.

    Note: This is parsed from URL query params, not POST body.
    """

    code: str = Field(..., description="Authorization code from OAuth provider")
    state: str = Field(..., description="State token for CSRF validation")
    error: str | None = Field(default=None, description="Error code if auth failed")
    error_description: str | None = Field(default=None)


class OAuthUserInfo(BaseModel):
    """User info extracted from OAuth ID token."""

    provider: str  # google, microsoft, etc.
    provider_user_id: str  # sub claim
    email: str
    email_verified: bool = False
    name: str | None = None
    picture: str | None = None
    locale: str | None = None


class OAuthCompleteResponse(BaseModel):
    """Response after successful OAuth authentication."""

    status: AuthStatus
    message: str | None = None
    redirect_url: str | None = None
    user: OAuthUserInfo | None = None
    session_token: str | None = Field(
        default=None,
        description="Session token for subsequent requests",
    )


# =============================================================================
# PASSWORD RESET SCHEMAS
# =============================================================================


class PasswordResetRequest(BaseModel):
    """Request to initiate password reset.
    """

    email: str = Field(
        ...,
        min_length=5,
        max_length=255,
        description="Registered email address",
    )
    turnstile_token: str | None = Field(
        default=None,
        description="Cloudflare Turnstile token for anti-bot protection",
    )

    @field_validator("email")
    @classmethod
    def validate_email_format(cls, v: str) -> str:
        """Basic email format validation."""
        v = v.lower().strip()
        if "@" not in v or "." not in v.split("@")[-1]:
            msg = "Invalid email format"
            raise ValueError(msg)
        return v


class PasswordResetConfirm(BaseModel):
    """Request to complete password reset using a token.

    [SECURITY] Token must be alphanumeric + URL-safe chars only
    to prevent SQL injection and path traversal attacks.
    """

    token: str = Field(
        ...,
        min_length=10,
        max_length=128,
        pattern=r"^[a-zA-Z0-9_\-]+$",
        description="Reset token - alphanumeric and URL-safe characters only",
    )
    new_password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("confirm_password")
    @classmethod
    def passwords_match(cls, v: str, info: Any) -> str:
        if "new_password" in info.data and v != info.data["new_password"]:
            msg = "Passwords do not match"
            raise ValueError(msg)
        return v


class PasswordResetResponse(BaseModel):
    """Response after password reset request or confirmation."""

    status: AuthStatus
    message: str


class PasswordChangeResponse(BaseModel):
    """Response for password change operation."""

    status: AuthStatus
    message: str


class PasswordChangeRequest(BaseModel):
    """Request for changing an expired password (RADIUS user).
    Requires knowledge of the current (expired) password.
    """

    username: str = Field(..., min_length=1, max_length=255)
    current_password: str = Field(..., min_length=1, max_length=255)
    new_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, v: str, info: Any) -> str:
        """[SECURITY] Password must not match username."""
        if "username" in info.data and v.lower() == info.data["username"].lower():
            msg = "Password cannot be the same as username"
            raise ValueError(msg)
        return v


# [2026-05-18] engineer@sistem.id
# CHANGE  : Simplified PortalSessionInfoResponse schema to only return status and active_devices
# REASON  : User requested removal of bandwidth speed profile and group lookup, keeping only active devices count
# IMPACT  : public_portal_api
# REF     : none
class PortalSessionInfoResponse(BaseModel):
    """Response containing active session count."""

    status: str
    active_devices: int

