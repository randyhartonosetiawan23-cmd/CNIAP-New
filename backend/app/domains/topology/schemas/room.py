import re
from typing import TYPE_CHECKING, Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.domains.topology.models.topology import OperationalStatus, RoomFunction

if TYPE_CHECKING:
    from datetime import datetime

# ============================================================================
# BASE - field bersama (Create & Read)
# ============================================================================


class RoomBase(BaseModel):
    """
    Representasi ruangan di dalam satu Site/Gedung.

    Security Note:
    - Input 'name' divalidasi dengan whitelist regex (mencegah XSS/Injection).
    - URL Peta divalidasi skemanya (mencegah javascript: alert).
    """

    model_config = ConfigDict(
        extra="forbid",  # [SECURITY] Tolak field liar (Mass Assignment Protection)
        str_strip_whitespace=True,  # Auto-strip spasi di awal/akhir
    )

    name: str = Field(
        ...,
        min_length=2,
        max_length=100,
        description="Nama ruangan (mis. 'Ruang Server Lt.1', 'Lab Komputer 2').",
        examples=["Server Room A", "Lab-01"],
    )
    floor_number: int = Field(
        default=1,
        description="Nomor lantai (integer, boleh negatif untuk basement).",
    )
    function: RoomFunction = Field(
        default=RoomFunction.OFFICE,
        description="Fungsi utama ruangan (kelas, lab, MDF, dsb.).",
    )
    status: OperationalStatus = Field(
        default=OperationalStatus.ACTIVE,
        description="Status operasional ruangan.",
    )

    area_sqm: float | None = Field(
        default=None,
        description="Luas ruangan dalam meter persegi (opsional).",
    )

    # Validasi URL ketat diperlukan di sini
    map_image_url: str | None = Field(
        default=None,
        max_length=255,
        description="URL/path denah ruangan (opsional).",
    )

    comment: str | None = Field(
        default=None,
        max_length=200,
        description="Catatan admin (mis. 'akses kunci di TU', 'rak penuh').",
    )

    # [DATA INTEGRITY] Ensure JSONB default is dict
    extra_data: dict[str, Any] = Field(
        default_factory=dict,
        description="Metadata tambahan (ID di sistem lain, info sensor, dsb.).",
    )

    # -----------------------------
    # Validators / Hardening
    # -----------------------------

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        """
        Hardening Nama Ruangan:
        1. Normalisasi spasi (double space -> single space).
        2. Whitelist karakter: Alphanumeric, spasi, tanda baca umum (., - _ / ()).
        """
        v = re.sub(r"\s+", " ", v.strip())

        # Regex: Hanya izinkan huruf, angka, spasi, dan simbol aman.
        # Mencegah karakter aneh seperti < > ; " ' yang memicu XSS/SQLi
        if not re.match(r"^[a-zA-Z0-9\s.\-_/()]+$", v):
            msg = "Nama ruangan mengandung karakter terlarang. Gunakan huruf, angka, spasi, dan simbol (., - _ / ())."
            raise ValueError(msg)
        return v

    @field_validator("floor_number")
    @classmethod
    def validate_floor(cls, v: int) -> int:
        # Guard sederhana: kampus normal jarang punya lantai > 100 atau < -5
        if v < -5 or v > 100:
            msg = "floor_number di luar rentang wajar (-5 .. 100)."
            raise ValueError(msg)
        return v

    @field_validator("area_sqm")
    @classmethod
    def validate_area(cls, v: float | None) -> float | None:
        if v is None:
            return None
        if v <= 0:
            msg = "area_sqm harus lebih besar dari 0 jika diisi."
            raise ValueError(msg)
        if v > 10_000:
            # Plausibility check
            msg = "area_sqm terlalu besar untuk satu ruangan (> 10.000 m²)."
            raise ValueError(msg)
        return v

    @field_validator("map_image_url")
    @classmethod
    def validate_map_url(cls, v: str | None) -> str | None:
        """
        Validasi URL Gambar:
        - Mencegah skema berbahaya (javascript:, vbscript:, data:).
        - Hanya izinkan http, https, atau relative path (/).
        """
        if v is None:
            return None
        val = v.strip()
        if not val:
            return None

        # Cek skema URL (OWASP SSRF/XSS Prevention)
        # Izinkan absolute (http/https) atau relative path (mulai dengan /)
        if not re.match(r"^(https?://|/|[\w\d_\-\.]+/)", val):
            msg = "URL Peta tidak valid. Harus dimulai dengan http://, https://, atau path relatif."
            raise ValueError(msg)

        # Larang karakter berbahaya di URL
        if any(char in val for char in ["<", ">", '"', "'", ";"]):
            msg = "URL Peta mengandung karakter tidak aman."
            raise ValueError(msg)

        return val


# ============================================================================
# CREATE - payload saat menambah ruangan
# ============================================================================


class RoomCreate(RoomBase):
    """
    Payload for creating a new room.
    site_id is required.
    """

    site_id: int = Field(
        ...,
        description="Parent Site/Building ID where this room is located.",
    )


# ============================================================================
# UPDATE - partial update ruangan
# ============================================================================


class RoomUpdate(BaseModel):
    """
    Partial update (PATCH) untuk ruangan.
    Semua field opsional.
    """

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    name: str | None = Field(default=None, min_length=2, max_length=100)
    floor_number: int | None = None
    function: RoomFunction | None = None
    status: OperationalStatus | None = None

    area_sqm: float | None = None
    map_image_url: str | None = Field(default=None, max_length=255)
    comment: str | None = Field(default=None, max_length=200)
    extra_data: dict[str, Any] | None = None

    site_id: int | None = Field(
        default=None,
        description="Jika diisi, ruangan dipindah ke Site lain.",
    )

    # Reuse validators from Base using delegation pattern
    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return RoomBase.validate_name(v)

    @field_validator("floor_number")
    @classmethod
    def validate_floor(cls, v: int | None) -> int | None:
        if v is None:
            return None
        return RoomBase.validate_floor(v)

    @field_validator("area_sqm")
    @classmethod
    def validate_area(cls, v: float | None) -> float | None:
        return RoomBase.validate_area(v)

    @field_validator("map_image_url")
    @classmethod
    def validate_map_url(cls, v: str | None) -> str | None:
        return RoomBase.validate_map_url(v)


# ============================================================================
# READ - representasi ruangan ke client
# ============================================================================


class RoomRead(RoomBase):
    """
    Response schema untuk Ruangan.
    Menyertakan ID dan audit trail.
    """

    id: int
    site_id: int

    created_at: datetime | None = None
    created_by: str | None = None

    model_config = ConfigDict(
        from_attributes=True,  # ORM mode (SQLModel/SQLAlchemy)
        extra="ignore",  # Abaikan field internal ORM
        str_strip_whitespace=True,
    )
