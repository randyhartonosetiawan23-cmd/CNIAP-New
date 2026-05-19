import re
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, SecretStr, field_validator

from app.domains.radius.schemas.radius_common import RadiusAttribute

# ============================================================================
# Helper internal (password policy)
# ============================================================================


def _validate_password_strength(secret: SecretStr) -> SecretStr:
    """RADIUS password policy (Relaxed for Enterprise Campus Use Case):

    - Minimum 4 characters
    - Allows numeric-only passwords (PINs)
    """
    value = secret.get_secret_value()

    if len(value) < 4:
        msg = "Password too short (minimum 4 characters)."
        raise ValueError(msg)

    return secret


# ============================================================================
# Base - field bersama (Create & Read)
# ============================================================================


class RadiusUserBase(BaseModel):
    """Representasi user RADIUS di level API.

    Security Note:
    - Input username divalidasi dengan whitelist regex.
    """

    model_config = ConfigDict(
        extra="forbid",  # Tolak field liar di payload (hardening)
        str_strip_whitespace=True,  # Auto-strip spasi di awal/akhir
    )

    username: str = Field(
        ...,
        min_length=1,
        max_length=64,
        description="Username RADIUS unik.",
        examples=["john.doe", "guest_01"],
    )

    full_name: str | None = Field(
        default=None,
        max_length=100,
        description="Nama lengkap pengguna untuk identifikasi.",
        examples=["John Doe"],
    )

    department: str | None = Field(
        default=None,
        max_length=100,
        description="Departemen atau divisi pengguna (mis. 'Teknologi Informasi', 'Humas').",
        examples=["Teknologi Informasi"],
    )

    comment: str | None = Field(
        default=None,
        max_length=200,
        description="Catatan admin (mis. 'Mahasiswa PKL', 'Dosen tamu').",
    )

    @field_validator("username")
    @classmethod
    def validate_username(cls, v: str) -> str:
        """Hardening username (Whitelist Regex):
        Hanya huruf, angka, dan simbol aman: . _ - @
        """
        v = v.strip()

        # Regex whitelist (lebih aman daripada manual loop check)
        # ^ : start of string
        # [a-zA-Z0-9._@-]+ : allowed chars
        # $ : end of string
        if not re.match(r"^[a-zA-Z0-9._@:-]+$", v):
            msg = "Username mengandung karakter terlarang. Hanya huruf, angka, dan . _ - @ : yang diizinkan."
            raise ValueError(msg)

        return v


# ============================================================================
# Create - saat membuat user baru
# ============================================================================


class RadiusUserCreate(RadiusUserBase):
    """Payload pembuatan user RADIUS baru.

    Security Note:
    - Password menggunakan SecretStr agar tidak bocor di log.
    """

    # [SECURITY] SecretStr mencegah value asli tercetak di log/traceback
    password: SecretStr = Field(
        ...,
        min_length=4,
        max_length=128,
        description="Password plaintext (akan di-hash/disimpan sesuai config).",
    )

    groups: list[str] = Field(
        default_factory=list,
        description="List nama profile (radusergroup.groupname).",
    )

    custom_attributes: list[RadiusAttribute] = Field(
        default_factory=list,
        description="Atribut RADIUS tambahan per-user (opsional).",
    )

    # [2026-05-18] engineer@sistem.id
    # CHANGE  : Added is_active to RadiusUserCreate schema
    # REASON  : Prevent Pydantic validation failure when is_active is supplied in the frontend payload
    # IMPACT  : RadiusUserCreate validation
    # REF     : none
    is_active: bool = Field(
        default=True,
        description="Soft disable user (mis. nonaktifkan sementara).",
    )

    # [NOC-HARDENING] Advanced Provisioning (Optional overrides)
    bandwidth_limit_kbps: int | None = Field(default=None, description="Download limit override (Kbps).")
    upload_limit_kbps: int | None = Field(default=None, description="Upload limit override (Kbps).")
    data_quota_mb: int | None = Field(default=None, description="Monthly data quota (MB).")
    time_quota_hours: int | None = Field(default=None, description="Monthly time quota (Hours).")

    @field_validator("password")
    @classmethod
    def validate_password(cls, v: SecretStr) -> SecretStr:
        return _validate_password_strength(v)

    @field_validator("groups")
    @classmethod
    def normalize_groups(cls, v: list[str]) -> list[str]:
        """Normalisasi daftar group:
        - Trim whitespace
        - Buang string kosong
        - Validasi karakter aman (regex)
        """
        cleaned: list[str] = []
        for g in v:
            name = g.strip()
            if not name:
                continue

            # Validasi nama group (sama dengan username policy, minus @)
            if not re.match(r"^[a-zA-Z0-9._-]+$", name):
                msg = f"Nama group '{name}' mengandung karakter terlarang. Hanya huruf, angka, . _ - yang diizinkan."
                raise ValueError(msg)

            cleaned.append(name)

        return sorted(set(cleaned))


# ============================================================================
# Update - partial update untuk user RADIUS
# ============================================================================


class RadiusUserUpdate(BaseModel):
    """Partial update (PATCH) untuk user RADIUS."""

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    # Optional password update via SecretStr
    password: SecretStr | None = Field(
        default=None,
        min_length=4,
        max_length=128,
        description="Password baru (opsional).",
    )

    full_name: str | None = Field(
        default=None,
        max_length=100,
        description="Update nama lengkap.",
    )

    department: str | None = Field(
        default=None,
        max_length=100,
        description="Update departemen/divisi.",
    )

    comment: str | None = Field(
        default=None,
        max_length=200,
        description="Update catatan admin.",
    )

    groups: list[str] | None = Field(
        default=None,
        description="Override total daftar group (jika dikirim).",
    )

    is_active: bool | None = Field(
        default=None,
        description="Soft disable user (mis. nonaktifkan sementara).",
    )

    custom_attributes: list[RadiusAttribute] | None = Field(
        default=None,
        description="Daftar custom RADIUS attributes tambahan.",
    )

    # [NOC-HARDENING] Advanced Provisioning
    bandwidth_limit_kbps: int | None = Field(default=None, description="Download limit override (Kbps).")
    upload_limit_kbps: int | None = Field(default=None, description="Upload limit override (Kbps).")
    data_quota_mb: int | None = Field(default=None, description="Monthly data quota (MB).")
    time_quota_hours: int | None = Field(default=None, description="Monthly time quota (Hours).")

    @field_validator("password")
    @classmethod
    def validate_password(cls, v: SecretStr | None) -> SecretStr | None:
        if v is None:
            return None
        return _validate_password_strength(v)

    @field_validator("groups")
    @classmethod
    def normalize_groups(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return None

        cleaned: list[str] = []
        for g in v:
            name = g.strip()
            if not name:
                continue

            if not re.match(r"^[a-zA-Z0-9._-]+$", name):
                msg = f"Nama group '{name}' mengandung karakter terlarang."
                raise ValueError(msg)
            cleaned.append(name)

        return sorted(set(cleaned))


# ============================================================================
# Read - response yang keluar ke client
# ============================================================================


class RadiusUserRead(RadiusUserBase):
    """Representasi user RADIUS ke client.

    [ZERO TRUST]:
    - Password TIDAK PERNAH dikembalikan ke client.
    - Informasi sensitif lain di-filter.
    """

    id: int
    is_active: bool = Field(
        default=True,
        description="Status user: False berarti akun dinonaktifkan.",
    )

    groups: list[str] = Field(
        default_factory=list,
        description="Daftar profile yang ter-attach ke user.",
    )

    custom_attributes: list[RadiusAttribute] = Field(
        default_factory=list,
        description="Atribut RADIUS tambahan yang efektif pada user ini.",
    )

    # [NOC-HARDENING] Operational Telemetry
    active_sessions: int = Field(default=0, description="Jumlah sesi aktif saat ini.")
    total_usage_30d: int = Field(default=0, description="Total konsumsi data 30 hari terakhir (bytes).")

    # Audit Trail
    created_at: datetime | None = None
    created_by: str | None = None

    # [NOC-HARDENING] Advanced Provisioning (Reflected Current Policy)
    bandwidth_limit_kbps: int | None = Field(default=None, description="Effective download limit (Kbps).")
    upload_limit_kbps: int | None = Field(default=None, description="Effective upload limit (Kbps).")
    data_quota_mb: int | None = Field(default=None, description="Effective monthly data quota (MB).")
    time_quota_hours: int | None = Field(default=None, description="Effective monthly time quota (Hours).")

    model_config = ConfigDict(
        from_attributes=True,  # ORM mode
        extra="ignore",
        str_strip_whitespace=True,
    )


# ============================================================================
# Bulk - untuk pembuatan masif
# ============================================================================


class RadiusUserBulkCreate(BaseModel):
    """Payload untuk impor massal user RADIUS.
    Digunakan oleh fitur 'Import CSV' di dashboard.
    """

    users: list[RadiusUserCreate] = Field(
        ...,
        min_length=1,
        max_length=1000,
        description="Daftar user yang akan dibuat sekaligus.",
    )

    # Optional: override groups for all users in this bulk
    common_groups: list[str] | None = Field(
        default=None,
        description="Profile yang akan di-apply ke SEMUA user di list ini (optional).",
    )


# [STABILITY] Pydantic 2 Model Rebuild
RadiusUserBase.model_rebuild()
RadiusUserCreate.model_rebuild()
RadiusUserUpdate.model_rebuild()
RadiusUserRead.model_rebuild()
RadiusUserBulkCreate.model_rebuild()
