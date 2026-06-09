# [2026-05-19] randyhartonosetiawan23@mhs.politala.ac.id
# CHANGE  : Moved datetime import to top-level from TYPE_CHECKING
# REASON  : Fixes Pydantic runtime error: PortalStatusResponse is not fully defined
# IMPACT  : public api schemas
# REF     : none


from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from typing import TYPE_CHECKING, Any

from pydantic import BaseModel, Field, field_validator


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

    # [DATE: 2026-06-09] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Added strip validators for current_password and new_password.
    # REASON  : Defense-in-depth normalization at the backend. The root cause of persistent
    #           Access-Reject failures for user 199611122025212059 (Meriyani) was a leading
    #           space stored in radcheck.value (' Meriyani1996!'). The portal already trims
    #           on submit, but this validator ensures no whitespace is ever persisted even
    #           if the request comes from a non-updated client or direct API call.
    # IMPACT  : PasswordChangeRequest - both password fields are always whitespace-free before
    #           being passed to RadiusService.change_password().
    # REF     : portal.js + change-password.js trim fixes (same session 2026-06-09).
    @field_validator("current_password", "new_password", mode="before")
    @classmethod
    def strip_password_whitespace(cls, v: str) -> str:
        """Strip leading/trailing whitespace from password fields.

        Prevents accidental whitespace from copy-paste operations being stored
        in radcheck.value, which causes 100% Access-Reject on manual entry.
        """
        return str(v).strip() if v is not None else v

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

