"""[SECURITY] Authentication Flow Schemas - CNIAP Enterprise v0.9
[OWASP ASVS V2] Authentication Verification Requirements
[ZERO-TRUST] Device fingerprinting and session binding
"""

import re
from typing import TYPE_CHECKING

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    SecretStr,
    field_validator,
)

from datetime import datetime

if TYPE_CHECKING:
    pass

from app.domains.identity.schemas.user_schema import UserWithPermissions

# ==============================================================================
# LOGIN REQUEST SCHEMAS
# ==============================================================================


class LoginRequest(BaseModel):
    """[OWASP ASVS V2.1] Schema untuk request login.

    Security Features:
    - Password menggunakan SecretStr (tidak bocor ke logs/traceback)
    - OTP code divalidasi formatnya
    - Device fingerprint untuk Zero Trust session binding
    """

    model_config = ConfigDict(
        extra="forbid",  # [SECURITY] Mass assignment protection
        str_strip_whitespace=True,
    )

    username: str = Field(
        ...,
        min_length=3,
        max_length=64,
        description="Username atau Email admin.",
        examples=["admin", "john.doe@campus.edu"],
    )

    # [OWASP ASVS V2.1.1] Password handling
    password: SecretStr = Field(
        ...,
        min_length=1,
        description="Password plaintext (akan diverifikasi, TIDAK disimpan).",
    )

    # [OWASP ASVS V2.8] MFA Support
    otp_code: str | None = Field(
        default=None,
        min_length=6,
        max_length=8,
        description="Kode TOTP 6-8 digit (jika MFA aktif).",
    )

    # [ZERO-TRUST] Device Fingerprinting for session binding
    device_fingerprint: str | None = Field(
        default=None,
        max_length=128,
        description="Client-generated device fingerprint (FingerprintJS/browser hash).",
    )

    # [AUDIT] Client metadata for security logging
    client_ip: str | None = Field(
        default=None,
        max_length=45,  # IPv6 max length
        description="Client IP (biasanya diisi oleh gateway/middleware).",
    )
    user_agent: str | None = Field(
        default=None,
        max_length=512,
        description="User-Agent header untuk audit trail.",
    )

    # --------------------------------------------------------------------------
    # Validators
    # --------------------------------------------------------------------------

    @field_validator("otp_code")
    @classmethod
    def validate_otp_format(cls, v: str | None) -> str | None:
        """[OWASP ASVS V2.8.1] Validate OTP is numeric only."""
        if v is None:
            return None
        if not re.match(r"^\d{6,8}$", v):
            msg = "Kode OTP harus berupa 6-8 digit angka."
            raise ValueError(msg)
        return v

    @field_validator("username")
    @classmethod
    def sanitize_username(cls, v: str) -> str:
        """[SECURITY] Sanitize username input:
        - Prevent log injection via newlines
        - Normalize whitespace
        """
        if any(char in v for char in ["\n", "\r", "\t", "\x00"]):
            msg = "Username mengandung karakter kontrol terlarang."
            raise ValueError(msg)
        return v.strip().lower()


class LoginWithMFARequest(LoginRequest):
    """[OWASP ASVS V2.8] Extended login for mandatory MFA flows.
    Used when user has MFA enabled and OTP is required.
    """

    otp_code: str = Field(
        ...,
        min_length=6,
        max_length=8,
        description="TOTP code 6-8 digits (REQUIRED for users with MFA enabled).",
    )


# ==============================================================================
# LOGIN RESPONSE SCHEMAS
# ==============================================================================


class LoginResponse(BaseModel):
    """[OWASP ASVS V3.2] Response login sukses dengan session binding.

    Mengembalikan:
    - Access Token (JWT)
    - User profile dengan permissions
    - Session metadata untuk client-side tracking
    """

    model_config = ConfigDict(from_attributes=True)

    # [SECURITY] Token data
    access_token: str = Field(..., description="JWT access token.")
    token_type: str = Field(default="bearer")
    expires_in: int = Field(
        default=3600,
        description="Token validity in seconds.",
    )
    refresh_token: str | None = Field(
        default=None,
        description="Refresh token (jika refresh flow diaktifkan).",
    )

    # [ZERO-TRUST] User profile with permissions snapshot
    user: UserWithPermissions = Field(
        ...,
        description="Profil user dengan daftar permission aktif.",
    )

    # [AUDIT] Session info for client
    session_id: str | None = Field(
        default=None,
        description="Server-side session ID (untuk revocation tracking).",
    )


class MFARequiredResponse(BaseModel):
    """[OWASP ASVS V2.8] Response ketika MFA diperlukan.

    Digunakan untuk 2-step login flow:
    1. User submit username/password → Server return MFARequiredResponse
    2. User submit OTP → Server return LoginResponse
    """

    model_config = ConfigDict(extra="ignore")

    mfa_required: bool = Field(default=True)
    mfa_type: str = Field(
        default="totp",
        description="Tipe MFA yang harus diverifikasi (totp, sms, email).",
    )
    session_token: str = Field(
        ...,
        description="Temporary session token untuk step 2 (valid 5 menit).",
    )
    expires_at: datetime = Field(
        ...,
        description="Waktu kadaluarsa session token.",
    )


class MFAVerifyRequest(BaseModel):
    """[OWASP ASVS V2.8] Request verifikasi MFA (step 2 of 2-step login).
    """

    model_config = ConfigDict(extra="forbid")

    session_token: str = Field(
        ...,
        description="Temporary session token dari MFARequiredResponse.",
    )
    otp_code: str = Field(
        ...,
        min_length=6,
        max_length=8,
        description="Kode OTP dari authenticator app.",
    )

    @field_validator("otp_code")
    @classmethod
    def validate_otp(cls, v: str) -> str:
        if not re.match(r"^\d{6,8}$", v):
            msg = "Kode OTP harus berupa 6-8 digit angka."
            raise ValueError(msg)
        return v


# ==============================================================================
# LOGOUT SCHEMAS
# ==============================================================================


class LogoutRequest(BaseModel):
    """[OWASP ASVS V3.3] Request logout dengan opsi revoke semua sesi.
    """

    model_config = ConfigDict(extra="forbid")

    revoke_all_sessions: bool = Field(
        default=False,
        description="Jika True, revoke semua sesi user di semua device.",
    )
    refresh_token: str | None = Field(
        default=None,
        description="Refresh token untuk di-invalidate (jika ada).",
    )


class LogoutResponse(BaseModel):
    """Response logout sukses."""

    success: bool = True
    message: str = "Logout berhasil."
    sessions_revoked: int = Field(
        default=1,
        description="Jumlah sesi yang di-revoke.",
    )


# ==============================================================================
# PASSWORD MANAGEMENT SCHEMAS
# ==============================================================================


class PasswordChangeRequest(BaseModel):
    """[SECURITY] Password change request - uses request body, NOT query params."""

    current_password: SecretStr = Field(
        ...,
        description="Current password for verification",
    )
    new_password: SecretStr = Field(
        ...,
        min_length=12,
        description="New password (min 12 chars)",
    )

    @field_validator("new_password")
    @classmethod
    def validate_complexity(cls, v: SecretStr) -> SecretStr:
        """[OWASP ASVS V2.1.7] Enforce password complexity."""
        password = v.get_secret_value()
        if not re.search(r"[A-Z]", password):
            msg = "Password must contain at least one uppercase letter."
            raise ValueError(msg)
        if not re.search(r"[a-z]", password):
            msg = "Password must contain at least one lowercase letter."
            raise ValueError(msg)
        if not re.search(r"\d", password):
            msg = "Password must contain at least one digit."
            raise ValueError(msg)
        if not re.search(r"[!@#$%^&*(),.?\":{}|<>]", password):
            msg = "Password must contain at least one special character."
            raise ValueError(msg)
        return v


class PasswordResetExpiredRequest(BaseModel):
    """[SECURITY] Reset expired password request - uses request body, NOT query params."""

    username: str = Field(..., description="Username or email")
    current_password: SecretStr = Field(..., description="Current (expired) password")
    new_password: SecretStr = Field(
        ...,
        min_length=12,
        description="New password (min 12 chars)",
    )

    @field_validator("new_password")
    @classmethod
    def validate_complexity(cls, v: SecretStr) -> SecretStr:
        """[OWASP ASVS V2.1.7] Enforce password complexity."""
        password = v.get_secret_value()
        if not re.search(r"[A-Z]", password):
            msg = "Password must contain at least one uppercase letter."
            raise ValueError(msg)
        if not re.search(r"[a-z]", password):
            msg = "Password must contain at least one lowercase letter."
            raise ValueError(msg)
        if not re.search(r"\d", password):
            msg = "Password must contain at least one digit."
            raise ValueError(msg)
        if not re.search(r"[!@#$%^&*(),.?\":{}|<>]", password):
            msg = "Password must contain at least one special character."
            raise ValueError(msg)
        return v


# [SECURITY] Rebuild models for Pydantic V2 to resolve forward references
LoginResponse.model_rebuild()
