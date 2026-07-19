"""[SECURITY] Session Management Schemas - CNIAP Enterprise v0.9
[OWASP ASVS V3.2] Session Binding & Management Requirements
[ZERO-TRUST] Server-side session tracking with device binding
"""

# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve Pydantic schema field types at runtime.
# REASON  : Pydantic 2.13 requires schema field types while generating OpenAPI.
# IMPACT  : OpenAPI metadata only; request and response JSON contracts unchanged.
# REF     : none

from datetime import datetime

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    model_validator,
)

# ==============================================================================
# SESSION READ SCHEMAS
# ==============================================================================


class SessionRead(BaseModel):
    """[OWASP ASVS V3.2] Representasi sesi aktif user.

    Digunakan untuk:
    - Menampilkan daftar sesi aktif di UI (Security Dashboard)
    - Memungkinkan user me-revoke sesi dari device lain

    Security Note:
    - Token ID partial (hanya 8 karakter pertama) untuk identifikasi tanpa expose full token
    """

    model_config = ConfigDict(from_attributes=True)

    id: int = Field(..., description="Internal session ID.")
    token_id_partial: str = Field(
        ...,
        description="8 karakter pertama dari JWT ID (untuk identifikasi).",
    )

    # [AUDIT] Context
    ip_address: str | None = Field(default=None, description="IP saat login.")
    user_agent: str | None = Field(default=None, description="Browser/client info.")
    device_fingerprint: str | None = Field(
        default=None,
        description="Device fingerprint hash.",
    )

    # [ZERO-TRUST] Geolocation (jika tersedia)
    country_code: str | None = Field(default=None, description="Negara (ISO 3166-1).")
    city: str | None = Field(default=None, description="Kota (dari GeoIP).")

    # [AUDIT] Timestamps
    created_at: datetime = Field(..., description="Waktu login.")
    last_activity_at: datetime | None = Field(
        default=None,
        description="Aktivitas terakhir (sliding window).",
    )
    expires_at: datetime = Field(..., description="Waktu kadaluarsa absolut.")

    # [SECURITY] Status
    is_active: bool = Field(..., description="Apakah sesi masih valid.")
    is_current: bool = Field(
        default=False,
        description="True jika ini adalah sesi yang sedang digunakan.",
    )
    mfa_verified: bool = Field(
        default=False,
        description="Apakah MFA sudah diverifikasi di sesi ini.",
    )


class SessionListResponse(BaseModel):
    """[OWASP ASVS V3.3] Response daftar sesi aktif user.

    Digunakan untuk:
    - Security dashboard "Where you're logged in"
    - Bulk session management
    """

    model_config = ConfigDict(from_attributes=True)

    sessions: list[SessionRead] = Field(
        default_factory=list,
        description="Daftar sesi aktif user.",
    )
    total_count: int = Field(
        default=0,
        description="Total jumlah sesi aktif.",
    )
    current_session_id: int | None = Field(
        default=None,
        description="ID sesi yang sedang digunakan untuk request ini.",
    )


# ==============================================================================
# SESSION MANAGEMENT SCHEMAS
# ==============================================================================


class SessionRevokeRequest(BaseModel):
    """[OWASP ASVS V3.3] Request untuk me-revoke sesi spesifik.

    Security Features:
    - Bisa revoke by session ID atau token ID partial
    - Opsi revoke semua sesi kecuali current
    """

    model_config = ConfigDict(extra="forbid")

    session_id: int | None = Field(
        default=None,
        description="ID sesi yang akan di-revoke.",
    )
    token_id_partial: str | None = Field(
        default=None,
        min_length=8,
        max_length=8,
        description="8 karakter pertama JWT ID (alternatif identifier).",
    )
    revoke_all_except_current: bool = Field(
        default=False,
        description="Jika True, revoke semua sesi kecuali yang sedang digunakan.",
    )

    @model_validator(mode="after")
    def validate_has_identifier(self) -> SessionRevokeRequest:
        """[SECURITY] Validasi: minimal satu identifier harus diisi."""
        if (
            not self.session_id
            and not self.token_id_partial
            and not self.revoke_all_except_current
        ):
            msg = "Harus mengisi session_id, token_id_partial, atau revoke_all_except_current."
            raise ValueError(msg)
        return self


class SessionRevokeResponse(BaseModel):
    """Response setelah revoke sesi."""

    success: bool = True
    message: str = "Sesi berhasil di-revoke."
    sessions_revoked: int = Field(
        default=1,
        description="Jumlah sesi yang di-revoke.",
    )


class SessionStatsResponse(BaseModel):
    """[AUDIT] Statistik sesi untuk admin dashboard.
    """

    model_config = ConfigDict(from_attributes=True)

    total_active_sessions: int = Field(
        default=0,
        description="Total sesi aktif di seluruh sistem.",
    )
    unique_users: int = Field(
        default=0,
        description="Jumlah user dengan sesi aktif.",
    )
    sessions_last_hour: int = Field(
        default=0,
        description="Sesi baru dalam 1 jam terakhir.",
    )
    suspicious_sessions: int = Field(
        default=0,
        description="Sesi dengan anomali (geo mismatch, rapid switching).",
    )
