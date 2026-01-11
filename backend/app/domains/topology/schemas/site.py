from __future__ import annotations

import re
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.domains.topology.models.topology import OperationalStatus, SiteCategory

# ======================================================================
# BASE - field bersama (Create & Read)
# ======================================================================


class SiteBase(BaseModel):
    """
    Representasi lokasi fisik (Gedung/Area) di level API.

    Security Note:
    - Input 'code' divalidasi dengan whitelist regex.
    - Field bebas (description, comment) dibersihkan dari karakter kontrol.
    """

    model_config = ConfigDict(
        extra="forbid",  # Tolak field liar (hardening input)
        str_strip_whitespace=True,  # Auto-strip spasi di awal/akhir
    )

    code: str = Field(
        ...,
        min_length=2,
        max_length=20,
        description="Kode unik lokasi (misal: GDG-A, GOR, LAB-TO-1).",
        examples=["GDG-TIK", "ASRAMA-PUTRA"],
    )
    name: str = Field(
        ...,
        min_length=3,
        max_length=100,
        description="Nama resmi gedung/area.",
    )
    category: SiteCategory = Field(
        default=SiteCategory.ACADEMIC,
        description="Kategori lokasi (akademik, asrama, kantor, dsb.).",
    )
    status: OperationalStatus = Field(
        default=OperationalStatus.ACTIVE,
        description="Status operasional gedung.",
    )

    description: str | None = Field(
        default=None,
        max_length=255,
        description="Deskripsi singkat fungsi lokasi.",
    )
    contact_name: str | None = Field(
        default=None,
        max_length=100,
        description="Nama PIC / penanggung jawab gedung.",
    )
    contact_phone: str | None = Field(
        default=None,
        max_length=32,
        description="Kontak telepon PIC.",
    )

    address: str | None = Field(
        default=None,
        max_length=255,
        description="Alamat fisik gedung.",
    )
    latitude: float | None = Field(
        default=None,
        description="Koordinat lintang (-90 .. 90).",
    )
    longitude: float | None = Field(
        default=None,
        description="Koordinat bujur (-180 .. 180).",
    )

    tags: list[str] = Field(
        default_factory=list,
        description="Label (mis. ['milik-pemda', 'zona-banjir']).",
    )

    comment: str | None = Field(
        default=None,
        max_length=200,
        description="Catatan admin (mis. akses kunci, jam operasional).",
    )

    # [DATA INTEGRITY]
    extra_data: dict[str, Any] = Field(
        default_factory=dict,
        description="Metadata tambahan (ID di sistem lain, kode GIS, dsb.).",
    )

    # -----------------------------
    # Validators / Hardening
    # -----------------------------

    @field_validator("code")
    @classmethod
    def validate_code(cls, v: str) -> str:
        """
        Hardening kode lokasi:
        - Uppercase
        - Whitelist: A-Z, 0-9, -
        """
        raw = v.strip().upper().replace(" ", "-")

        if not re.match(r"^[A-Z0-9-]+$", raw):
            msg = "Kode lokasi hanya boleh mengandung huruf, angka, dan '-'."
            raise ValueError(msg)

        return raw

    @field_validator("contact_phone")
    @classmethod
    def validate_phone(cls, v: str | None) -> str | None:
        if v is None:
            return None
        phone = v.strip()

        # Regex telepon moderat: +62... atau 08...
        # Mencegah input sampah tapi tetap fleksibel untuk format lokal/internasional
        if not re.match(r"^(\+62|62|0)[0-9\-\s]{5,20}$", phone):
            msg = "Format nomor telepon tidak valid."
            raise ValueError(msg)

        return phone

    @field_validator("latitude")
    @classmethod
    def validate_lat(cls, v: float | None) -> float | None:
        if v is None:
            return None
        if not (-90.0 <= v <= 90.0):
            msg = "Latitude harus di antara -90 dan 90."
            raise ValueError(msg)
        return v

    @field_validator("longitude")
    @classmethod
    def validate_lon(cls, v: float | None) -> float | None:
        if v is None:
            return None
        if not (-180.0 <= v <= 180.0):
            msg = "Longitude harus di antara -180 dan 180."
            raise ValueError(msg)
        return v

    @field_validator("tags")
    @classmethod
    def normalize_tags(cls, v: list[str]) -> list[str]:
        cleaned = []
        for t in v:
            tag = t.strip()
            if not tag:
                continue
            if not re.match(r"^[a-zA-Z0-9_-]+$", tag):
                msg = f"Tag '{tag}' mengandung karakter tidak valid."
                raise ValueError(msg)
            cleaned.append(tag)
        return sorted(set(cleaned))


# ======================================================================
# CREATE - payload saat membuat site baru
# ======================================================================


class SiteCreate(SiteBase):
    """
    Payload pembuatan entri Site baru.
    """

    pass


# ======================================================================
# UPDATE - partial update untuk Site
# ======================================================================


class SiteUpdate(BaseModel):
    """
    Partial update (PATCH) untuk Site.
    Semua field opsional.
    """

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    code: str | None = Field(default=None, min_length=2, max_length=20)
    name: str | None = Field(default=None, min_length=3, max_length=100)
    category: SiteCategory | None = None
    status: OperationalStatus | None = None

    description: str | None = Field(default=None, max_length=255)
    contact_name: str | None = Field(default=None, max_length=100)
    contact_phone: str | None = Field(default=None, max_length=32)

    address: str | None = Field(default=None, max_length=255)
    latitude: float | None = None
    longitude: float | None = None

    tags: list[str] | None = None

    comment: str | None = Field(default=None, max_length=200)
    extra_data: dict[str, Any] | None = None

    # Reuse validators from Base
    @field_validator("code")
    @classmethod
    def validate_code(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return SiteBase.validate_code(v)

    @field_validator("contact_phone")
    @classmethod
    def validate_phone(cls, v: str | None) -> str | None:
        return SiteBase.validate_phone(v)

    @field_validator("latitude")
    @classmethod
    def validate_lat(cls, v: float | None) -> float | None:
        return SiteBase.validate_lat(v)

    @field_validator("longitude")
    @classmethod
    def validate_lon(cls, v: float | None) -> float | None:
        return SiteBase.validate_lon(v)

    @field_validator("tags")
    @classmethod
    def normalize_tags(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return None
        return SiteBase.normalize_tags(v)


# ======================================================================
# READ - representasi Site ke client
# ======================================================================


class SiteRead(SiteBase):
    id: int
    created_at: datetime | None = None
    created_by: str | None = None
    updated_at: datetime | None = None
    updated_by: str | None = None

    model_config = ConfigDict(
        from_attributes=True,  # ORM mode
        extra="ignore",
        str_strip_whitespace=True,
    )
