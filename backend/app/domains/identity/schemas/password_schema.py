"""[SECURITY] Password Management Schemas - CNIAP Enterprise v0.9
[OWASP ASVS V2.1] Credential Security Requirements
[ZERO-TRUST] Secure password change and reset flows
"""

# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve Pydantic schema field types at runtime.
# REASON  : Pydantic 2.13 requires schema field types while generating OpenAPI.
# IMPACT  : OpenAPI metadata only; request and response JSON contracts unchanged.
# REF     : none

import re
from datetime import datetime

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    SecretStr,
    field_validator,
    model_validator,
)

# ==============================================================================
# PASSWORD CHANGE SCHEMAS (Authenticated User)
# ==============================================================================


class PasswordChangeRequest(BaseModel):
    """[OWASP ASVS V2.1.7] Password change request by logged-in user.

    Security Features:
    - Must verify old password (prevents session hijacking abuse)
    - New password strength is validated
    - Uses SecretStr to prevent log leakage
    """

    model_config = ConfigDict(extra="forbid")

    current_password: SecretStr = Field(
        ...,
        description="Current password for verification.",
    )
    new_password: SecretStr = Field(
        ...,
        min_length=12,
        max_length=128,
        description="Password baru (minimal 12 karakter, kompleks).",
    )
    confirm_password: SecretStr = Field(
        ...,
        description="Konfirmasi password baru (harus sama dengan new_password).",
    )

    # --------------------------------------------------------------------------
    # Validators
    # --------------------------------------------------------------------------

    @model_validator(mode="after")
    def validate_passwords_match(self) -> PasswordChangeRequest:
        """Pastikan new_password dan confirm_password sama."""
        if (
            self.new_password.get_secret_value()
            != self.confirm_password.get_secret_value()
        ):
            msg = "Password baru dan konfirmasi tidak cocok."
            raise ValueError(msg)
        return self

    @field_validator("new_password")
    @classmethod
    def validate_password_strength(cls, v: SecretStr) -> SecretStr:
        """[OWASP ASVS V2.1.1] Password strength validation:
        - Minimal 12 karakter
        - Harus ada huruf besar
        - Harus ada huruf kecil
        - Harus ada angka
        - Harus ada karakter spesial
        """
        password = v.get_secret_value()

        if len(password) < 12:
            msg = "Password harus minimal 12 karakter."
            raise ValueError(msg)
        if not re.search(r"[A-Z]", password):
            msg = "Password harus mengandung huruf besar."
            raise ValueError(msg)
        if not re.search(r"[a-z]", password):
            msg = "Password harus mengandung huruf kecil."
            raise ValueError(msg)
        if not re.search(r"\d", password):
            msg = "Password harus mengandung angka."
            raise ValueError(msg)
        if not re.search(r"[!@#$%^&*(),.?\":{}|<>]", password):
            msg = "Password harus mengandung karakter spesial."
            raise ValueError(msg)

        return v


class PasswordChangeResponse(BaseModel):
    """Response setelah password berhasil diubah."""

    success: bool = True
    message: str = "Password berhasil diubah."
    require_relogin: bool = Field(
        default=True,
        description="Jika True, user harus login ulang dengan password baru.",
    )


# ==============================================================================
# PASSWORD RESET SCHEMAS (Forgot Password Flow)
# ==============================================================================


class PasswordResetRequest(BaseModel):
    """[OWASP ASVS V2.1.6] Request reset password (step 1 - request token).

    Security Features:
    - Tidak mengekspos apakah email/username terdaftar (anti-enumeration)
    - Rate limited di level API
    """

    model_config = ConfigDict(extra="forbid")

    email_or_username: str = Field(
        ...,
        min_length=3,
        max_length=100,
        description="Email atau username untuk reset password.",
    )

    @field_validator("email_or_username")
    @classmethod
    def sanitize_input(cls, v: str) -> str:
        """[SECURITY] Sanitize input untuk mencegah injection."""
        if any(char in v for char in ["\n", "\r", "\t", "\x00", "<", ">"]):
            msg = "Input mengandung karakter tidak valid."
            raise ValueError(msg)
        return v.strip().lower()


class PasswordResetRequestResponse(BaseModel):
    """Response setelah request reset password.

    [OWASP ASVS V2.1.6] Response harus identik terlepas dari apakah
    email/username ditemukan atau tidak (anti-enumeration).
    """

    success: bool = True
    message: str = Field(
        default="Jika email/username terdaftar, Anda akan menerima instruksi reset password.",
        description="Pesan generik untuk anti-enumeration.",
    )


class PasswordResetConfirm(BaseModel):
    """[OWASP ASVS V2.1.6] Request konfirmasi reset password (step 2 - set new password).

    Security Features:
    - Token validasi (one-time use)
    - Password baru divalidasi kekuatannya
    """

    model_config = ConfigDict(extra="forbid")

    token: str = Field(
        ...,
        min_length=32,
        max_length=128,
        description="Token reset password dari email.",
    )
    new_password: SecretStr = Field(
        ...,
        min_length=12,
        max_length=128,
        description="Password baru.",
    )
    confirm_password: SecretStr = Field(
        ...,
        description="Konfirmasi password baru.",
    )

    @model_validator(mode="after")
    def validate_passwords_match(self) -> PasswordResetConfirm:
        if (
            self.new_password.get_secret_value()
            != self.confirm_password.get_secret_value()
        ):
            msg = "Password baru dan konfirmasi tidak cocok."
            raise ValueError(msg)
        return self

    @field_validator("new_password")
    @classmethod
    def validate_password_strength(cls, v: SecretStr) -> SecretStr:
        """Reuse password strength validation."""
        return PasswordChangeRequest.validate_password_strength(v)

    @field_validator("token")
    @classmethod
    def validate_token_format(cls, v: str) -> str:
        """[SECURITY] Validate token is alphanumeric only."""
        if not re.match(r"^[a-zA-Z0-9_-]+$", v):
            msg = "Format token tidak valid."
            raise ValueError(msg)
        return v


class PasswordResetConfirmResponse(BaseModel):
    """Response setelah password berhasil di-reset."""

    success: bool = True
    message: str = "Password berhasil di-reset. Silakan login dengan password baru."


# ==============================================================================
# PASSWORD HISTORY SCHEMAS (Admin View)
# ==============================================================================


class PasswordHistoryRead(BaseModel):
    """[OWASP ASVS V2.1.8] Representasi riwayat password (untuk audit).

    Note: Hash TIDAK dikembalikan, hanya metadata.
    """

    model_config = ConfigDict(from_attributes=True)

    id: int
    changed_at: datetime = Field(..., description="Waktu perubahan password.")
    changed_by: str | None = Field(
        default=None,
        description="Siapa yang mengubah (self atau admin).",
    )
    changed_from_ip: str | None = Field(
        default=None,
        description="IP saat perubahan.",
    )
