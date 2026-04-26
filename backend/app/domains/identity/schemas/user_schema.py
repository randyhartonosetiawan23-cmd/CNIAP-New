import re
from typing import TYPE_CHECKING, Any

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    SecretStr,
    field_validator,
)

from app.domains.identity.models.auth_types_model import parse_permission_codes

import uuid
from datetime import datetime

if TYPE_CHECKING:
    pass

# ============================================================================
# BASE: Properti Bersama
# ============================================================================


class UserBase(BaseModel):
    """Representasi dasar Admin User untuk API.

    Security Note:
    - Input username divalidasi dengan whitelist regex (OWASP Input Validation).
    - Email divalidasi formatnya.
    """

    username: str = Field(
        ...,
        min_length=3,
        max_length=50,
        pattern=r"^[a-zA-Z0-9._@-]+$",
        description="Username unik (Alphanumeric, dot, underscore, dash, @).",
    )
    email: EmailStr = Field(..., description="Email kerja untuk notifikasi & audit.")
    full_name: str | None = Field(default=None, max_length=100)
    department: str | None = Field(default=None, max_length=100)

    is_active: bool = Field(
        default=True,
        description="Status akun. False berarti akses ditolak (Soft Disable).",
    )

    mfa_enabled: bool = Field(
        default=False,
        description="Status MFA (Multi-Factor Authentication).",
    )

    role_id: uuid.UUID | None = Field(
        default=None,
        description="FK ke tabel roles (UUID).",
    )

    # Facade untuk field ORM `extra_data` (JSONB)
    extra_preferences: dict[str, Any] = Field(
        default_factory=dict,
        alias="extra_data",
        serialization_alias="extra_preferences",
        description="Preferensi UI non-sensitif (Theme, Language).",
    )

    model_config = ConfigDict(
        from_attributes=True,
        populate_by_name=True,
        str_strip_whitespace=True,
        extra="ignore",  # Defensive programming: abaikan field tak dikenal
    )


# ============================================================================
# PASSWORD VALIDATION MIXIN (DRY Principle)
# ============================================================================


class PasswordValidationMixin:
    @classmethod
    def validate_strong_password(cls, v: SecretStr) -> SecretStr:
        """[OWASP ASVS 2.1.1] Verify that user set passwords are:
        - At least 12 characters in length (Modern standard).
        - Contain mixed case, numbers, and special characters.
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
        if " " in password:
            msg = "Password tidak boleh mengandung spasi."
            raise ValueError(msg)

        return v


# ============================================================================
# CREATE: Registration Payload
# ============================================================================


class UserCreate(UserBase, PasswordValidationMixin):
    """Payload for creating a new user.
    Password is required and must be strong.
    """

    # [SECURITY] Use SecretStr to prevent leakage in logs/traceback
    password: SecretStr = Field(
        ...,
        min_length=12,
        max_length=128,
        description="Plaintext password (will be hashed). Must be strong.",
    )

    @field_validator("password")
    @classmethod
    def check_password(cls, v: SecretStr) -> SecretStr:
        return cls.validate_strong_password(v)


# ============================================================================
# UPDATE: Partial Update (PATCH)
# ============================================================================


class UserUpdate(BaseModel, PasswordValidationMixin):
    """Payload update user. Semua field opsional.
    """

    username: str | None = Field(
        default=None,
        min_length=3,
        max_length=50,
        pattern=r"^[a-zA-Z0-9._@-]+$",
    )
    email: EmailStr | None = None
    full_name: str | None = Field(default=None, max_length=100)
    department: str | None = Field(default=None, max_length=100)

    # Password opsional. Jika diisi, akan divalidasi kekuatannya.
    password: SecretStr | None = Field(
        default=None,
        min_length=12,
        max_length=128,
        description="Isi hanya jika ingin mengganti password.",
    )

    is_active: bool | None = None
    role_id: uuid.UUID | None = None

    # Menggunakan Dict untuk partial update JSONB
    extra_preferences: dict[str, Any] | None = Field(
        default=None,
        alias="extra_data",
        serialization_alias="extra_preferences",
    )

    model_config = ConfigDict(
        from_attributes=True,
        populate_by_name=True,
        str_strip_whitespace=True,
        extra="forbid",  # [SECURITY] Tolak field sampah/berbahaya
    )

    @field_validator("password")
    @classmethod
    def check_password(cls, v: SecretStr | None) -> SecretStr | None:
        if v is None:
            return None
        return cls.validate_strong_password(v)


# ============================================================================
# PUBLIC: Response ke Client
# ============================================================================


class UserPublic(UserBase):
    """Response aman untuk admin user.

    [ZERO TRUST]:
    - `public_id` (UUID) digunakan untuk referensi eksternal/API.
    - `id` (int) tetap ada untuk kompatibilitas frontend legacy (bisa dihapus nanti).
    - `password` dan `hashed_password` SAMA SEKALI tidak boleh ada.
    """

    id: int
    public_id: uuid.UUID = Field(
        ...,
        description="ID Publik (UUID) yang aman untuk anti-enumerasi.",
    )

    # Flag turunan dari role (computed at service layer)
    is_superuser: bool = Field(
        default=False,
        description="Flag permission level tertinggi.",
    )

    role_slug: str | None = Field(
        default=None,
        description="Identifier unik role (mis. 'super_admin').",
    )
    role_name: str | None = Field(
        default=None,
        description="Nama tampilan role.",
    )

    last_login_at: datetime | None = None
    last_login_ip: str | None = None
    created_at: datetime
    updated_at: datetime | None = None

    # [SECURITY] Password Rotation Flags
    require_password_change: bool = Field(
        default=False,
        description="True if user must change password on next login.",
    )
    must_rotate_password: bool = Field(
        default=False,
        description="True if password rotation policy requires change.",
    )

    model_config = ConfigDict(from_attributes=True)


class UserWithPermissions(UserPublic):
    """Response lengkap dengan snapshot permission.
    Digunakan saat login/me endpoint untuk konfigurasi UI Frontend.
    """

    permissions: list[str] = Field(
        default_factory=list,
        description="Daftar kode permission efektif user ini.",
    )

    @field_validator("permissions", mode="before")
    @classmethod
    def normalize_permissions(cls, v: object) -> list[str]:
        """Validasi dan normalisasi permission list.
        Memastikan output selalu berupa list of strings yang valid.
        """
        if v is None:
            return []
        if not isinstance(v, list | tuple | set):
            # Fail-safe: return empty list rather than error on read schema
            return []

        # Reuse helper dari auth_types untuk parsing aman
        perms_enum = parse_permission_codes(v)  # type: ignore[arg-type]
        return sorted(p.value for p in perms_enum)


# [SECURITY] Rebuild models for Pydantic V2 to resolve forward references
UserWithPermissions.model_rebuild()
