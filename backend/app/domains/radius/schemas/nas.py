import re
from datetime import datetime
from typing import TYPE_CHECKING, Any, ClassVar

from pydantic import BaseModel, ConfigDict, Field, SecretStr, field_validator, model_validator

from app.domains.radius.models import NasType, SnmpVersion

if TYPE_CHECKING:
    pass

# ============================================================================
# Base Schema (Shared) - dipakai untuk Create/Read
# ============================================================================


class NasBase(BaseModel):
    """Data dasar NAS yang boleh keluar/masuk lewat API.

    Catatan:
    - Shared secret TIDAK disimpan di sini (khusus di NasCreate / internal).
    - `nasname` divalidasi ketat untuk mencegah injeksi.
    """

    # Nilai rack_face yang dianggap valid (boleh ditambah kalau nanti perlu)
    ALLOWED_RACK_FACES: ClassVar[set[str]] = {"front", "rear"}

    model_config = ConfigDict(
        extra="ignore",  # Discard extra fields (id, has_secret, etc.) to prevent validation errors
        str_strip_whitespace=True,  # Auto-strip spaces
    )

    nasname: str = Field(
        ...,
        min_length=1,
        max_length=128,
        description="IP Address atau Hostname NAS (mis. '203.0.113.1', 'core-gateway').",
    )
    shortname: str | None = Field(
        default=None,
        max_length=32,
        description="Alias pendek (mis. 'CORE-GW', 'AP-LAB-01').",
    )
    type_: NasType = Field(
        default=NasType.MIKROTIK,
        description="Vendor / jenis perangkat NAS.",
        alias="type",
        serialization_alias="type",
    )

    ports: int | None = Field(
        default=None,
        ge=1,
        le=65535,
        description="Jumlah port (opsional, jarang dipakai di FreeRADIUS modern).",
    )
    server: str | None = Field(
        default=None,
        max_length=64,
        description="Nama server virtual RADIUS (opsional, biasanya kosong).",
    )
    community: str | None = Field(
        default=None,
        max_length=50,
        description="SNMP community (jangan isi kalau pakai SNMPv3).",
    )

    snmp_version: SnmpVersion = Field(
        default=SnmpVersion.V2C,
        description="Versi SNMP untuk polling.",
    )
    snmp_port: int = Field(
        default=161,
        ge=1,
        le=65535,
    )
    zabbix_host_id: str | None = Field(
        default=None,
        description="ID Host di Zabbix Server.",
    )
    zabbix_status: str | None = Field(
        default=None,
        description="Status Host di Zabbix Server (1=Up, 2=Down).",
    )
    is_monitored: bool = Field(
        default=True,
        description="Flag monitoring aktif.",
    )
    is_enabled: bool = Field(
        default=True,
        description="Flag status NAS aktif untuk otentikasi RADIUS.",
    )

    description: str | None = Field(
        default=None,
        max_length=200,
        description="Deskripsi free-text fungsi NAS ini.",
    )
    comment: str | None = Field(
        default=None,
        max_length=200,
        description="Catatan admin (PIC, kontak, catatan perubahan, dll.).",
    )

    tags: list[str] = Field(
        default_factory=list,
        description="Label singkat untuk filter/segmentasi (mis. ['core', 'lab']).",
    )
    extra_data: dict[str, Any] = Field(
        default_factory=dict,
        description="Metadata tambahan: versi OS, lokasi detail, SNMP profile ID, dll.",
    )

    site_id: int | None = Field(
        default=None,
        description="FK ke tabel sites (letak gedung NAS).",
    )
    rack_id: int | None = Field(
        default=None,
        description="FK ke tabel racks (jika NAS ada di rak tertentu).",
    )
    # [LOCATION] Direct Mapping
    room_id: int | None = Field(
        default=None,
        description="FK ke tabel rooms (untuk AP Ceiling/Wall yang tidak di Rack).",
    )
    rack_position: int | None = Field(
        default=None,
        ge=1,
        le=48,
        description="Posisi U di dalam rack (opsional).",
    )
    rack_face: str | None = Field(
        default="front",
        min_length=1,
        max_length=10,
        description="Posisi pemasangan di rak (mis. 'front', 'rear').",
    )

    # -----------------------------
    # Validators ringan / hardening
    # -----------------------------

    @field_validator("nasname")
    @classmethod
    def validate_nasname(cls, v: str) -> str:
        """Hardening input NAS Name:
        - Whitelist karakter aman: a-z, 0-9, ., -
        - Mencegah injeksi spasi atau karakter kontrol.
        """
        v = v.strip()
        if not re.match(r"^[a-zA-Z0-9.-]+$", v):
            msg = "nasname mengandung karakter tidak valid."
            raise ValueError(msg)
        return v

    @field_validator("shortname")
    @classmethod
    def validate_shortname(cls, v: str | None) -> str | None:
        """Hardening shortname:
        - Whitelist: a-z, 0-9, ., -, _, spasi
        - Mencegah XSS (<, >)
        """
        if v is None:
            return None
        v = v.strip()
        if not re.match(r"^[a-zA-Z0-9 _.-]+$", v):
            msg = "shortname mengandung karakter tidak valid."
            raise ValueError(msg)
        return v

    @field_validator("tags")
    @classmethod
    def normalize_tags(cls, v: list[str]) -> list[str]:
        """- Trim whitespace
        - buang string kosong
        - unique + sort untuk stabilitas.
        """
        cleaned: list[str] = []
        for tag in v:
            tag_clean = tag.strip()
            if not tag_clean:
                continue
            if len(tag_clean) > 32:
                msg = "Tag terlalu panjang (maksimal 32 karakter)."
                raise ValueError(msg)
            # Validasi karakter tag sederhana
            if not re.match(r"^[a-zA-Z0-9_-]+$", tag_clean):
                msg = f"Tag '{tag_clean}' mengandung karakter tidak valid."
                raise ValueError(msg)
            cleaned.append(tag_clean)

        # unique + sort
        return sorted(set(cleaned))

    @field_validator("rack_face")
    @classmethod
    def normalize_rack_face(cls, v: str | None) -> str | None:
        """Normalisasi rack_face:
        - lower-case
        - batasi ke nilai yang wajar (front/rear) untuk menghindari data liar.
        """
        if v is None:
            return None
        face = v.strip().lower()
        if face not in cls.ALLOWED_RACK_FACES:
            msg = f"rack_face tidak valid. Hanya {sorted(cls.ALLOWED_RACK_FACES)} yang diizinkan."
            raise ValueError(msg)
        return face


# ============================================================================
# Create - Input for adding new NAS
# ============================================================================


class NasCreate(NasBase):
    """Payload for creating a new NAS.

    Secure SDLC Notes:
    - Shared secret only appears here (create/rotate request),
      NOT returned in full in responses.
    """

    # [SECURITY] SecretStr prevents raw value from being printed in logs/traceback
    # Optional: If empty, will be auto-generated by service.
    secret: SecretStr | None = Field(
        default=None,
        description="RADIUS Shared Secret. Leave empty for auto-generate (recommended).",
    )

    @field_validator("secret")
    @classmethod
    def validate_secret(cls, v: SecretStr | None) -> SecretStr | None:
        """[SECURITY] Basic policy untuk shared secret:
        - minimal 8 karakter (dibatasi di Field)
        - harus mengandung huruf dan angka
        """
        if v is None:
            return None

        val = v.get_secret_value()
        if not val:
            return v

        # Policy: Min 8 chars, alpha + digit
        if len(val) < 8:
            raise ValueError("Shared secret must be at least 8 characters long.")
        if len(val) > 60:
            raise ValueError("Shared secret is too long (max 60).")

        has_alpha = any(c.isalpha() for c in val)
        has_digit = any(c.isdigit() for c in val)
        if not has_alpha or not has_digit:
            msg = "Shared secret harus mengandung minimal 1 huruf dan 1 angka."
            raise ValueError(msg)
        return v


# ============================================================================
# Update - input saat mengubah NAS
# ============================================================================


class NasUpdate(BaseModel):
    """Partial update (PATCH) untuk NAS.

    Semua field optional; hanya yang dikirim yang diubah.
    """

    model_config = ConfigDict(
        extra="ignore",
        str_strip_whitespace=True,
    )

    nasname: str | None = Field(
        default=None,
        min_length=1,
        max_length=128,
        description="IP Address atau Hostname NAS.",
    )
    shortname: str | None = Field(
        default=None,
        max_length=32,
        description="Alias pendek NAS.",
    )
    type_: NasType | None = Field(default=None, alias="type")

    # [SECURITY] SecretStr untuk update
    secret: SecretStr | None = Field(
        default=None,
        description="Shared Secret baru (opsional, untuk rotate).",
    )

    ports: int | None = Field(default=None, ge=1, le=65535)
    server: str | None = Field(default=None, max_length=64)
    community: str | None = Field(default=None, max_length=50)

    snmp_version: SnmpVersion | None = None
    snmp_port: int | None = Field(default=None, ge=1, le=65535)
    zabbix_host_id: str | None = None
    zabbix_status: str | None = None
    is_monitored: bool | None = None
    is_enabled: bool | None = None

    description: str | None = Field(default=None, max_length=200)
    comment: str | None = Field(default=None, max_length=200)

    tags: list[str] | None = None
    extra_data: dict[str, Any] | None = None

    site_id: int | None = None
    rack_id: int | None = None
    room_id: int | None = None
    rack_position: int | None = Field(default=None, ge=1, le=48)
    rack_face: str | None = Field(default=None, min_length=1, max_length=10)

    @field_validator("nasname")
    @classmethod
    def validate_nasname(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.strip()
        if not re.match(r"^[a-zA-Z0-9.-]+$", v):
            msg = "nasname mengandung karakter tidak valid."
            raise ValueError(msg)
        return v

    @field_validator("shortname")
    @classmethod
    def validate_shortname(cls, v: str | None) -> str | None:
        """Hardening shortname:
        - Whitelist: a-z, 0-9, ., -, _, spasi
        - Mencegah XSS (<, >)
        """
        if v is None:
            return None
        v = v.strip()
        if not re.match(r"^[a-zA-Z0-9 _.-]+$", v):
            msg = "shortname mengandung karakter tidak valid."
            raise ValueError(msg)
        return v

    @field_validator("secret")
    @classmethod
    def validate_secret(cls, v: SecretStr | None) -> SecretStr | None:
        if v is None:
            return None
        val = v.get_secret_value()
        if not val:
            return v

        has_alpha = any(c.isalpha() for c in val)
        has_digit = any(c.isdigit() for c in val)
        if not has_alpha or not has_digit:
            msg = "Shared secret harus mengandung minimal 1 huruf dan 1 angka."
            raise ValueError(msg)
        return v

    @field_validator("tags")
    @classmethod
    def normalize_tags(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return None
        cleaned: list[str] = []
        for tag in v:
            tag_clean = tag.strip()
            if not tag_clean:
                continue
            if len(tag_clean) > 32:
                msg = "Tag terlalu panjang (maksimal 32 karakter)."
                raise ValueError(msg)
            if not re.match(r"^[a-zA-Z0-9_-]+$", tag_clean):
                msg = f"Tag '{tag_clean}' mengandung karakter tidak valid."
                raise ValueError(msg)
            cleaned.append(tag_clean)
        return sorted(set(cleaned))

    @field_validator("rack_face")
    @classmethod
    def normalize_rack_face(cls, v: str | None) -> str | None:
        if v is None:
            return None
        face = v.strip().lower()
        allowed = NasBase.ALLOWED_RACK_FACES
        if face not in allowed:
            msg = f"rack_face tidak valid. Hanya {sorted(allowed)} yang diizinkan."
            raise ValueError(msg)
        return face


# ============================================================================
# Read - data yang dikembalikan ke client
# ============================================================================


class NasRead(NasBase):
    """Representasi NAS untuk response API.

    Catatan:
    - Field `secret` HANYA berisi masking `"********"`, bukan nilai asli.
    """

    id: int

    # [SECURITY] Secret di-masking di response.
    # Field alias='secret' menangkap value dari ORM, lalu validator menimpanya.
    secret: str = Field(
        default="********",
        alias="secret",
        description="Masked. Nilai asli tidak pernah dikirim ke client.",
    )

    # [TELEMETRY] Metadata operasional untuk security audit
    has_secret: bool = Field(
        default=False,
        description="Indikator apakah shared secret sudah dikonfigurasi.",
    )

    created_at: datetime | None = None
    created_by: str | None = None

    model_config = ConfigDict(
        from_attributes=True,  # ORM mode (SQLModel)
        extra="ignore",
        str_strip_whitespace=True,
        populate_by_name=True,  # penting agar alias 'secret' bekerja
    )

    @field_validator("secret", mode="before")
    @classmethod
    def mask_secret(cls, _v: object) -> str:
        """Apapun nilai `secret` dari ORM, selalu kembalikan '********'.
        Ini mencegah kebocoran shared secret via API.
        """
        return "********"

    @model_validator(mode="before")
    @classmethod
    def set_has_secret(cls, data: Any) -> Any:
        """Derive has_secret based on original ORM object if available."""
        # Jika data adalah model SQLModel (Nas), kita bisa cek secret-nya
        if hasattr(data, "secret"):
            # Jika menggunakan mode="before", data mungkin dict atau object
            # Kami berasumsi data adalah object ORM saat fetch via SQLModel
            val = getattr(data, "secret", None)
            if isinstance(data, dict):
                val = data.get("secret")
            
            # Jika has_secret sudah ada di dict, jangan overwrite jika sudah True
            if isinstance(data, dict):
                data["has_secret"] = bool(val)
            else:
                # Untuk object, Pydantic v2 model_validator(mode="before") 
                # lebih baik mengembalikan dict atau membiarkannya
                pass
        return data

# [FIX] Force Pydantic to rebuild the model to ensure all types (like datetime) are resolved
NasRead.model_rebuild()
