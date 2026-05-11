from datetime import UTC, datetime
from typing import Literal, Any

from pydantic import BaseModel, ConfigDict, Field, computed_field, field_validator

# ============================================================================
# 0. BASE CONFIG UNTUK LOG SCHEMA
# ============================================================================


class RadiusBaseRead(BaseModel):
    """Base untuk semua schema READ RADIUS.

    - ORM friendly (`from_attributes=True`)
    - Extra field diabaikan (aman untuk evolusi skema DB)
    - String otomatis di-strip whitespace
    """

    model_config = ConfigDict(
        from_attributes=True,
        extra="ignore",
        str_strip_whitespace=True,
    )


# ============================================================================
# 1. Accounting (RadAcct) - Session Log
# ============================================================================


class RadiusAccountingRead(RadiusBaseRead):
    """Representasi 1 record sesi RADIUS (radacct).

    Catatan:
    - Hanya untuk READ (API output). Insert/update tetap via FreeRADIUS.
    - Byte & durasi tidak dimodifikasi, hanya ditampilkan + beberapa helper.
    """

    radacctid: int = Field(
        ...,
        ge=1,
        description="Primary key radacct (BigSerial).",
    )
    acctsessionid: str = Field(
        ...,
        min_length=1,
        max_length=64,
        description="ID sesi dari NAS (mis. Mikrotik 'PPPoE-1234').",
    )
    acctuniqueid: str = Field(
        ...,
        min_length=1,
        max_length=32,
        description="ID unik RADIUS (kombinasi session + NAS).",
    )

    username: str | None = Field(
        default=None,
        max_length=64,
        description="Nama user RADIUS (bisa null untuk beberapa skenario).",
    )
    groupname: str | None = Field(
        default=None,
        max_length=64,
        description="Profile/group yang terasosiasi dengan user.",
    )
    nasipaddress: str = Field(
        ...,
        max_length=45,
        description="IP address NAS yang melaporkan sesi ini.",
    )

    acctstarttime: datetime | None = Field(
        default=None,
        description="Waktu sesi dimulai (jika tercatat).",
    )
    acctstoptime: datetime | None = Field(
        default=None,
        description="Waktu sesi berakhir (jika sudah stop).",
    )
    acctsessiontime: int | None = Field(
        default=None,
        ge=0,
        description="Durasi sesi dalam detik (jika sudah tersedia).",
    )

    acctinputoctets: int | None = Field(
        default=None,
        ge=0,
        description="Total byte yang diterima (download) selama sesi.",
    )
    acctoutputoctets: int | None = Field(
        default=None,
        ge=0,
        description="Total byte yang dikirim (upload) selama sesi.",
    )

    callingstationid: str = Field(
        ...,
        max_length=50,
        description="Identitas caller (biasanya MAC address client).",
    )
    calledstationid: str = Field(
        ...,
        max_length=50,
        description="Identitas NAS/SSID (mis. 'AP01-SSID@RADIUS').",
    )
    framedipaddress: str | None = Field(
        default=None,
        max_length=45,
        description="IP yang diberikan ke client (jika ada).",
    )

    # [FIX 2026-05-11] IPAddress objects from SQLAlchemy INET columns.
    # Pydantic 2.x is stricter with string types; we must coerece IPv4Address/IPv6Address.
    @field_validator("nasipaddress", "framedipaddress", mode="before")
    @classmethod
    def coerce_ip_to_str(cls, v: Any) -> str | None:
        if v is None:
            return None
        return str(v)

    acctterminatecause: str | None = Field(
        default=None,
        max_length=32,
        description="Alasan sesi berakhir (User-Request, Lost-Carrier, dsb.).",
    )

    comment: str | None = Field(
        default=None,
        max_length=200,
        description="Catatan insiden/tiket terkait sesi ini (opsional).",
    )

    # ------------------------------------------------------------------
    # Helper computed fields (ikut muncul di JSON, tapi pure turunan)
    # ------------------------------------------------------------------

    @computed_field(description="Total byte (download + upload) selama sesi.")
    @property
    def total_bytes(self) -> int | None:
        in_bytes = self.acctinputoctets or 0
        out_bytes = self.acctoutputoctets or 0

        if self.acctinputoctets is None and self.acctoutputoctets is None:
            return None

        return in_bytes + out_bytes

    @computed_field(description="Total traffic dalam MiB (dibulatkan ke 2 desimal).")
    @property
    def total_mib(self) -> float | None:
        bytes_val = self.total_bytes
        if bytes_val is None:
            return None
        return round(bytes_val / float(1024 * 1024), 2)

    @computed_field(description="Apakah sesi ini masih aktif (belum ada stoptime).")
    @property
    def is_active_session(self) -> bool:
        return self.acctstoptime is None

    @computed_field(
        description="Durasi sesi dalam format human-readable (HH:MM:SS), jika tersedia.",
    )
    @property
    def duration_human(self) -> str | None:
        if self.acctsessiontime is None:
            return None
        seconds = int(self.acctsessiontime)
        h, m = divmod(seconds, 3600)
        m, s = divmod(m, 60)
        return f"{h:02d}:{m:02d}:{s:02d}"


# ============================================================================
# 2. Authentication Log (RadPostAuth) - Auth Events
# ============================================================================


RadiusReplyLiteral = Literal["Access-Accept", "Access-Reject", "Challenge", "other"]


class RadiusAuthLogRead(RadiusBaseRead):
    """Log hasil autentikasi (radpostauth)."""

    id: int = Field(
        ...,
        ge=1,
        description="Primary key radpostauth.",
    )
    username: str = Field(
        ...,
        max_length=64,
        description="Username yang mencoba autentikasi.",
    )
    reply: str = Field(
        ...,
        max_length=253,
        description="Respon RADIUS mentah.",
    )
    authdate: datetime = Field(
        ...,
        description="Timestamp autentikasi (UTC).",
    )

    @computed_field(
        description="Kategori hasil auth (Access-Accept / Access-Reject / Challenge / other).",
    )
    @property
    def reply_category(self) -> RadiusReplyLiteral:
        normalized = self.reply.strip().lower()
        if "accept" in normalized:
            return "Access-Accept"
        if "reject" in normalized:
            return "Access-Reject"
        if "challenge" in normalized:
            return "Challenge"
        return "other"

    @computed_field(description="True jika autentikasi sukses (Access-Accept).")
    @property
    def is_success(self) -> bool:
        return self.reply_category == "Access-Accept"


# ============================================================================
# 3. IP Pool Leases (RadIPPool) - Dynamic IP assignment
# ============================================================================


class RadiusIPLeaseRead(RadiusBaseRead):
    """Informasi alokasi IP dari IP pool RADIUS (radippool)."""

    id: int = Field(..., ge=1)
    pool_name: str = Field(..., max_length=30)
    framedipaddress: str = Field(..., max_length=45)
    username: str = Field(..., max_length=64)
    callingstationid: str = Field(..., max_length=30)
    expiry_time: datetime | None = None
    comment: str | None = None

    @computed_field
    @property
    def is_expired(self) -> bool:
        if self.expiry_time is None:
            return False
        now = datetime.now(UTC)
        expiry = self.expiry_time
        if expiry.tzinfo is None:
            expiry = expiry.replace(tzinfo=UTC)
        return expiry < now


# ============================================================================
# 4. GENERIC LIST RESPONSE (PAGINATION-FRIENDLY)
# ============================================================================


class PaginationMeta(BaseModel):
    model_config = ConfigDict(extra="ignore")
    total: int = Field(ge=0)
    limit: int = Field(ge=1)
    offset: int = Field(ge=0)
    has_next: bool = False
    has_prev: bool = False


class RadiusAccountingListResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    meta: PaginationMeta
    items: list[RadiusAccountingRead]


class RadiusAuthLogListResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    meta: PaginationMeta
    items: list[RadiusAuthLogRead]


class RadiusIPLeaseListResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    meta: PaginationMeta
    items: list[RadiusIPLeaseRead]
