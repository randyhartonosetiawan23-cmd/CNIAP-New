from __future__ import annotations

from datetime import UTC, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, computed_field

# ============================================================================
# 0. BASE CONFIG UNTUK LOG SCHEMA
# ============================================================================


class RadiusBaseRead(BaseModel):
    """
    Base untuk semua schema READ RADIUS.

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
    """
    Representasi 1 record sesi RADIUS (radacct).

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
        # Jika salah satu null, anggap 0 untuk kalkulasi aman, atau return None
        # Disini kita return total jika setidaknya ada data
        in_bytes = self.acctinputoctets or 0
        out_bytes = self.acctoutputoctets or 0

        # Jika keduanya None, berarti sesi belum lapor accounting update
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
        description="Durasi sesi dalam format human-readable (HH:MM:SS), jika tersedia."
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
    """
    Log hasil autentikasi (radpostauth).

    Catatan Zero Trust:
    - Field sensitif `pass_val` sengaja TIDAK di-ekspos ke API.
    - Hanya menampilkan siapa, kapan, dan hasilnya (Accept/Reject/Challenge).
    """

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
        description="Respon RADIUS mentah (umumnya 'Access-Accept' / 'Access-Reject').",
    )
    authdate: datetime = Field(
        ...,
        description="Timestamp autentikasi (UTC).",
    )

    @computed_field(
        description="Kategori hasil auth (Access-Accept / Access-Reject / Challenge / other)."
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
    """
    Informasi alokasi IP dari IP pool RADIUS (radippool).

    Biasanya digunakan untuk:
    - Framed-Pool (Mikrotik/PPPoE/Hotspot)
    - Tracking lease untuk troubleshooting & forensik.
    """

    id: int = Field(
        ...,
        ge=1,
        description="Primary key radippool.",
    )
    pool_name: str = Field(
        ...,
        max_length=30,
        description="Nama pool (mis. 'POOL_STUDENT', 'POOL_GUEST').",
    )
    framedipaddress: str = Field(
        ...,
        max_length=45,
        description="IP yang dipinjamkan ke client.",
    )
    username: str = Field(
        ...,
        max_length=64,
        description="User yang memakai IP ini.",
    )
    callingstationid: str = Field(
        ...,
        max_length=30,
        description="MAC address / identitas endpoint.",
    )
    expiry_time: datetime | None = Field(
        default=None,
        description="Waktu lease berakhir (kalau di-set).",
    )
    comment: str | None = Field(
        default=None,
        max_length=200,
        description="Keterangan tambahan (lab, ruangan, tiket, dsb.).",
    )

    @computed_field(
        description="True jika lease sudah kadaluarsa (dibandingkan sekarang UTC)."
    )
    @property
    def is_expired(self) -> bool:
        if self.expiry_time is None:
            return False

        # [FIX UP017] Gunakan datetime.UTC yang sudah diimpor
        now = datetime.now(UTC)

        # Pastikan expiry_time timezone-aware
        expiry = self.expiry_time
        if expiry.tzinfo is None:
            expiry = expiry.replace(tzinfo=UTC)

        return expiry < now


# ============================================================================
# 4. GENERIC LIST RESPONSE (PAGINATION-FRIENDLY)
# ============================================================================


class PaginationMeta(BaseModel):
    """
    Informasi paginasi/hasil query.

    Enak untuk UI:
    - Infinite scroll
    - "Showing 50 of 1234 records"
    """

    model_config = ConfigDict(extra="ignore")

    total: int = Field(ge=0, description="Total record (untuk query ini).")
    limit: int = Field(ge=1, description="Limit per page.")
    offset: int = Field(ge=0, description="Offset saat ini.")
    has_next: bool = Field(default=False, description="Masih ada halaman berikutnya.")
    has_prev: bool = Field(default=False, description="Ada halaman sebelumnya.")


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
