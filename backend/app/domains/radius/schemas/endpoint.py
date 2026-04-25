import re
from typing import TYPE_CHECKING

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.domains.radius.models import EndpointAuthMode

if TYPE_CHECKING:
    from datetime import datetime

# ============================================================================
# Base - Shared fields (Create & Read)
# ============================================================================


class EndpointBase(BaseModel):
    """
    Representasi endpoint non-user (CCTV, Printer, IoT) di level API.

    Security Note:
    - Input divalidasi ketat (Whitelist Regex) untuk mencegah Injection.
    - MAC Address dinormalisasi ke format standar IETF/FreeRADIUS.
    """

    model_config = ConfigDict(
        extra="forbid",  # [SECURITY] Tolak field liar (Mass Assignment Protection)
        str_strip_whitespace=True,  # Auto-strip whitespace
    )

    mac_address: str = Field(
        ...,
        min_length=11,
        max_length=32,
        description="MAC Address endpoint. Akan dinormalisasi ke format AA:BB:CC:DD:EE:FF.",
        examples=["00:1A:2B:3C:4D:5E", "001A.2B3C.4D5E"],
    )

    hostname: str | None = Field(
        default=None,
        max_length=64,
        description="Hostname jaringan (RFC 1123 compliant).",
    )

    device_type: str | None = Field(
        default=None,
        max_length=64,
        description="Kategori device (mis. 'CCTV', 'Printer').",
    )

    auth_mode: EndpointAuthMode = Field(
        default=EndpointAuthMode.MAB_BYPASS,
        description="Mode otentikasi RADIUS.",
    )

    groupname: str | None = Field(
        default="IOT_BYPASS",
        max_length=64,
        description="Nama profile/group RADIUS (VLAN/ACL).",
    )

    nas_id: int | None = Field(
        default=None,
        description="FK ke NAS (Optional binding).",
    )
    site_id: int | None = Field(
        default=None,
        description="FK ke Site/Gedung (Asset Tracking).",
    )

    is_active: bool = Field(
        default=True,
        description="Master switch akses network.",
    )

    expires_at: datetime | None = Field(
        default=None,
        description="Masa berlaku akses (Zero Trust Time-Bound Access).",
    )

    comment: str | None = Field(
        default=None,
        max_length=200,
        description="Catatan administratif.",
    )

    # -----------------------------
    # Validators / Hardening
    # -----------------------------

    @field_validator("mac_address")
    @classmethod
    def normalize_mac(cls, v: str) -> str:
        """
        Normalisasi MAC Address ke format standar IEEE 802 (AA:BB:CC:DD:EE:FF).
        Menerima input: aabbccddeeff, aa-bb-cc.., aa.bb.cc..
        """
        # Hapus separator umum
        clean = re.sub(r"[^a-fA-F0-9]", "", v).upper()

        if len(clean) != 12:
            msg = f"MAC Address tidak valid (panjang {len(clean)}, harus 12 hex char)."
            raise ValueError(msg)

        # Format ulang ke AA:BB:CC:DD:EE:FF
        return ":".join(clean[i : i + 2] for i in range(0, 12, 2))

    @field_validator("groupname")
    @classmethod
    def sanitize_groupname(cls, v: str | None) -> str | None:
        """
        Hardening nama group:
        - Whitelist: Alphanumeric, underscore, dash.
        - Mencegah injeksi spasi atau special char ke query RADIUS.
        """
        if v is None:
            return None
        v = v.strip()
        if not v:
            return None

        if not re.match(r"^[a-zA-Z0-9_-]+$", v):
            msg = "Nama group hanya boleh mengandung huruf, angka, _ dan -."
            raise ValueError(msg)

        return v

    @field_validator("hostname")
    @classmethod
    def validate_hostname(cls, v: str | None) -> str | None:
        """
        Validasi Hostname (RFC 1123 Subset):
        - Alphanumeric, dot, dash.
        - Mencegah XSS/HTML Injection via hostname.
        """
        if v is None:
            return None

        if not re.match(r"^[a-zA-Z0-9.-]+$", v):
            msg = "Hostname mengandung karakter tidak valid (gunakan a-z, 0-9, . -)."
            raise ValueError(msg)

        return v

    @field_validator("device_type")
    @classmethod
    def validate_device_type(cls, v: str | None) -> str | None:
        """
        Validasi tipe device (Labeling).
        Mencegah karakter aneh/kontrol.
        """
        if v is None:
            return None

        if not re.match(r"^[a-zA-Z0-9\s_-]+$", v):
            msg = "Device type mengandung karakter tidak valid."
            raise ValueError(msg)

        return v


# ============================================================================
# Create - payload pendaftaran endpoint baru
# ============================================================================


class EndpointCreate(EndpointBase):
    """
    Payload untuk membuat endpoint baru.
    """


# ============================================================================
# Update - partial update endpoint
# ============================================================================


class EndpointUpdate(BaseModel):
    """
    Partial update untuk endpoint (PATCH/PUT).
    Semua field opsional.
    """

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    mac_address: str | None = Field(
        default=None,
        min_length=11,
        max_length=32,
    )
    hostname: str | None = Field(default=None, max_length=64)
    device_type: str | None = Field(default=None, max_length=64)
    auth_mode: EndpointAuthMode | None = None
    groupname: str | None = Field(default=None, max_length=64)
    nas_id: int | None = None
    site_id: int | None = None
    is_active: bool | None = None
    expires_at: datetime | None = None
    comment: str | None = Field(default=None, max_length=200)

    # Reuse validators from Base
    @field_validator("mac_address")
    @classmethod
    def normalize_mac(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return EndpointBase.normalize_mac(v)

    @field_validator("groupname")
    @classmethod
    def sanitize_groupname(cls, v: str | None) -> str | None:
        return EndpointBase.sanitize_groupname(v)

    @field_validator("hostname")
    @classmethod
    def validate_hostname(cls, v: str | None) -> str | None:
        return EndpointBase.validate_hostname(v)

    @field_validator("device_type")
    @classmethod
    def validate_device_type(cls, v: str | None) -> str | None:
        return EndpointBase.validate_device_type(v)


# ============================================================================
# Read - response ke client
# ============================================================================


class EndpointRead(EndpointBase):
    """
    Representasi endpoint ke client.
    """

    id: int
    created_at: datetime | None = None
    created_by: str | None = None
    updated_at: datetime | None = None

    model_config = ConfigDict(
        from_attributes=True,  # ORM mode
        extra="ignore",
    )
