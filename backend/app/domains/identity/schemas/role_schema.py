# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve role schema field types at runtime.
# REASON  : Pydantic 2.13 requires schema field types while generating OpenAPI.
# IMPACT  : Identity OpenAPI metadata; role JSON contracts unchanged.
# REF     : none

from datetime import datetime
from typing import TYPE_CHECKING, Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, computed_field, field_validator

from app.domains.identity.models.auth_types_model import (
    CRITICAL_PERMISSIONS,
    Permission,
    parse_permission_codes,
)

if TYPE_CHECKING:
    from collections.abc import Iterable


# ======================================================================
# HELPER INTERNAL
# ======================================================================


def _normalize_permission_list(values: Iterable[Permission | str]) -> list[str]:
    """Normalisasi input permissions:
    1. Konversi Enum -> String value.
    2. Validasi apakah string terdaftar di Enum Permission.
    3. Deduplikasi & Sorting (Deterministic behavior).
    """
    valid_perms = {p.value for p in Permission}
    normalized: set[str] = set()

    for raw in values:
        code = raw.value if isinstance(raw, Permission) else str(raw)
        # [SECURITY] Whitelist validation. Tolak string yang tidak dikenal.
        if code not in valid_perms:
            msg = f"Permission code tidak valid/dikenal: {code}"
            raise ValueError(msg)
        normalized.add(code)

    return sorted(normalized)


# ======================================================================
# BASE MODELS
# ======================================================================


class RoleBase(BaseModel):
    """Schema dasar Role untuk API.

    Security Note:
    - Input dibersihkan otomatis (trim whitespace).
    - Field tambahan dilarang (extra='forbid').
    """

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
        populate_by_name=True,
    )

    name: str = Field(
        ...,
        min_length=2,
        max_length=50,
        description="Nama tampilan role (Human Readable).",
        examples=["Network Operator", "Helpdesk Tier 1"],
    )

    description: str | None = Field(
        default=None,
        max_length=255,
        description="Penjelasan fungsi role.",
    )

    # [UI/UX] Metadata non-fungsional (Warna, Icon)
    extra_data: dict[str, Any] = Field(
        default_factory=dict,
        description="Metadata UI (warna badge, icon, dsb).",
    )

    permissions: list[str] = Field(
        default_factory=list,
        description="List kode permission atomik.",
    )

    @field_validator("permissions", mode="before")
    @classmethod
    def validate_permissions(cls, v: object) -> list[str]:
        """Validator pre-parsing untuk memastikan input berupa list valid
        dan berisi kode permission yang terdaftar di sistem.
        """
        if v is None:
            return []

        if not isinstance(v, list | tuple | set):
            msg = "Format permissions harus berupa list/array."
            raise TypeError(msg)

        return _normalize_permission_list(v)


# ======================================================================
# CREATE - Input Payload
# ======================================================================


class RoleCreate(RoleBase):
    """Payload for creating a new Role.

    Validation:
    - Slug must be unique, URL-safe, and lowercase.
    """

    slug: str = Field(
        ...,
        min_length=2,
        max_length=50,
        # [SECURITY] Regex whitelist: Only lowercase letters, numbers, -, _
        # Prevents path traversal or character injection if slug is used in URLs.
        pattern=r"^[a-z0-9\-_]+$",
        description="Unique identifier (URL-safe). Cannot be changed after creation.",
        examples=["netops-lvl1", "billing-admin"],
    )


# ======================================================================
# UPDATE - Partial Payload
# ======================================================================


class RoleUpdate(BaseModel):
    """Payload update Role (PATCH).
    Semua field opsional.

    Catatan:
    - `slug` biasanya tidak boleh diubah (identifier).
    - `is_system_role` TIDAK BOLEH diubah via API (dilindungi di service layer).
    """

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    name: str | None = Field(default=None, min_length=2, max_length=50)
    description: str | None = Field(default=None, max_length=255)

    # [ZERO TRUST] Revoke akses instan via toggle ini
    is_active: bool | None = Field(default=None)

    extra_data: dict[str, Any] | None = None
    permissions: list[str] | list[Permission] | None = None

    @field_validator("permissions", mode="before")
    @classmethod
    def validate_permissions(cls, v: object) -> list[str] | None:
        if v is None:
            return None
        if not isinstance(v, list | tuple | set):
            msg = "permissions harus berupa list."
            raise TypeError(msg)
        return _normalize_permission_list(v)


# ======================================================================
# READ - Output Response
# ======================================================================


class RolePublic(RoleBase):
    """Representasi Role yang aman dikembalikan ke client.
    Mengandung properti terkomputasi untuk memudahkan frontend.
    """

    id: UUID
    slug: str

    is_system_role: bool = Field(
        validation_alias="is_system",
        description="Jika True, role ini bawaan sistem dan tidak bisa dihapus.",
    )
    is_active: bool

    # Audit Trail
    created_at: datetime
    updated_at: datetime | None = None
    created_by: str | None = None
    updated_by: str | None = None

    model_config = ConfigDict(from_attributes=True)

    @computed_field(description="Daftar permission sebagai Enum (untuk logic FE).")
    @property
    def permissions_enum(self) -> list[Permission]:
        """Mengembalikan list Enum Permission yang valid.
        """
        return sorted(parse_permission_codes(self.permissions), key=lambda p: p.value)

    @computed_field(description="List permission yang tergolong berbahaya/kritis.")
    @property
    def critical_permissions(self) -> list[str]:
        """Subset permission yang termasuk kategori 'critical'.
        Berguna untuk menampilkan warning di UI ("Role ini memiliki akses berbahaya").
        """
        perms_enum = parse_permission_codes(self.permissions)
        critical = perms_enum.intersection(CRITICAL_PERMISSIONS)
        return sorted(p.value for p in critical)

    @computed_field
    @property
    def has_critical_permissions(self) -> bool:
        """Flag cepat: True jika role punya minimal satu izin kritikal."""
        return len(self.critical_permissions) > 0


class RoleListItem(RolePublic):
    """Versi ringkas untuk tampilan tabel/list.
    Bisa ditambahkan field agregat seperti jumlah user.
    """

    # Field ini diisi manual di service/repository layer via count query
    user_count: int = Field(
        default=0,
        description="Jumlah user yang memiliki role ini.",
    )
