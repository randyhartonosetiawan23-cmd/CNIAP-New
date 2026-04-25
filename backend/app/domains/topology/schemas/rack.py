import re
from typing import TYPE_CHECKING, Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.domains.topology.models.topology import OperationalStatus, RackType, RackWidth

if TYPE_CHECKING:
    from datetime import datetime

# ============================================================================
# BASE - field bersama (Create & Read)
# ============================================================================


class RackBase(BaseModel):
    """
    Representasi rak fisik (lemari server / wall-mount) di satu ruangan.

    Security Note:
    - Input 'name' divalidasi dengan whitelist regex.
    - Field bebas (description) dibersihkan dari karakter kontrol.
    """

    model_config = ConfigDict(
        extra="forbid",  # [SECURITY] Tolak field liar (Mass Assignment Protection)
        str_strip_whitespace=True,  # Auto-strip spasi di awal/akhir
    )

    name: str = Field(
        ...,
        min_length=2,
        max_length=50,
        description="Label Rak (mis. 'RACK-SRV-01', 'WALL-LAB-AP').",
        examples=["RACK-01", "WMOUNT-02"],
    )
    type: RackType = Field(
        default=RackType.FULL_CABINET,
        description="Jenis rak (42U cabinet, wall-mount, dll.).",
    )
    status: OperationalStatus = Field(
        default=OperationalStatus.ACTIVE,
        description="Status operasional rak.",
    )

    height_units: int = Field(
        default=42,
        ge=1,
        le=100,
        description="Tinggi rak dalam U (1U-100U).",
    )
    width_standard: RackWidth = Field(
        default=RackWidth.STANDARD,
        description='Lebar standar mounting (19", 23", dll.).',
    )
    depth_mm: int = Field(
        default=1000,
        ge=200,  # Minimum wall mount kecil biasanya 200-300mm
        le=1500,
        description="Kedalaman fisik rak dalam mm.",
    )
    max_power_watts: int = Field(
        default=3000,
        ge=0,
        le=50000,
        description="Perkiraan kapasitas daya aman (Watt).",
    )

    # Koordinat pada denah ruangan (opsional)
    x_axis: int | None = Field(
        default=None,
        ge=0,
        le=10000,
        description="Koordinat X pada denah ruangan.",
    )
    y_axis: int | None = Field(
        default=None,
        ge=0,
        le=10000,
        description="Koordinat Y pada denah ruangan.",
    )

    description: str | None = Field(
        default=None,
        max_length=255,
        description="Deskripsi bebas (rak core, rak CCTV, dsb.).",
    )

    tags: list[str] = Field(
        default_factory=list,
        description="Label (mis. ['critical', 'ups-backed']).",
    )

    comment: str | None = Field(
        default=None,
        max_length=200,
        description="Catatan admin (akses kunci, kondisi fisik, dsb.).",
    )

    # [DATA INTEGRITY]
    extra_data: dict[str, Any] = Field(
        default_factory=dict,
        description="Metadata tambahan (ID di CMDB lain, nomor aset, dsb.).",
    )

    # -----------------------------
    # Validators / Hardening
    # -----------------------------

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        """
        Hardening Nama Rak:
        - Whitelist: Alphanumeric, spasi, tanda baca umum (., - _ # / ()).
        - Mencegah XSS/Injection character.
        """
        v = re.sub(r"\s+", " ", v.strip())

        # Regex whitelist ketat
        if not re.match(r"^[a-zA-Z0-9\s.\-_#/()]+$", v):
            msg = "Nama rak mengandung karakter terlarang. Gunakan huruf, angka, spasi, dan simbol (., - _ # / ())."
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


# ============================================================================
# CREATE - payload saat menambah rak
# ============================================================================


class RackCreate(RackBase):
    room_id: int = Field(
        ...,
        description="ID Ruangan lokasi rak berada.",
    )


# ============================================================================
# UPDATE - partial update rak
# ============================================================================


class RackUpdate(BaseModel):
    """
    Partial update (PATCH) untuk rak.
    Semua field opsional.
    """

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    name: str | None = Field(default=None, min_length=2, max_length=50)
    type: RackType | None = None
    status: OperationalStatus | None = None

    height_units: int | None = Field(default=None, ge=1, le=100)
    width_standard: RackWidth | None = None
    depth_mm: int | None = Field(default=None, ge=200, le=1500)
    max_power_watts: int | None = Field(default=None, ge=0, le=50_000)

    x_axis: int | None = Field(default=None, ge=0, le=10000)
    y_axis: int | None = Field(default=None, ge=0, le=10000)

    description: str | None = Field(default=None, max_length=255)
    tags: list[str] | None = None
    comment: str | None = Field(default=None, max_length=200)
    extra_data: dict[str, Any] | None = None

    # Memungkinkan memindahkan rak ke ruangan lain
    room_id: int | None = Field(
        default=None,
        description="Jika diisi, rak akan dipindah ke ruangan lain.",
    )

    # Reuse validators
    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return RackBase.validate_name(v)

    @field_validator("tags")
    @classmethod
    def normalize_tags(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return None
        return RackBase.normalize_tags(v)


# ============================================================================
# READ - representasi rak ke client
# ============================================================================


class RackRead(RackBase):
    id: int
    room_id: int

    created_at: datetime | None = None
    created_by: str | None = None

    model_config = ConfigDict(
        from_attributes=True,  # ORM mode
        extra="ignore",  # Abaikan field internal ORM
        str_strip_whitespace=True,
    )
