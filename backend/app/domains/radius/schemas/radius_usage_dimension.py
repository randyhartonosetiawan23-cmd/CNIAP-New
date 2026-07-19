# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve Pydantic schema field types at runtime.
# REASON  : Pydantic 2.13 requires schema field types while generating OpenAPI.
# IMPACT  : OpenAPI metadata only; request and response JSON contracts unchanged.
# REF     : none

import re
from datetime import datetime
from typing import Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    computed_field,
    field_validator,
    model_validator,
)

Granularity = Literal["hour", "day", "week", "month", "custom"]
DimensionType = Literal["nas", "site", "room"]


class DimensionUsageBucket(BaseModel):
    """Satu baris agregasi pemakaian untuk suatu DIMENSI + PERIODE waktu.

    Contoh dimensi:
    - NAS  : per nasipaddress / perangkat
    - SITE : per gedung / kampus
    - ROOM : per ruangan
    """

    model_config = ConfigDict(
        extra="ignore",
        str_strip_whitespace=True,
    )

    # -----------------------------
    # Info waktu agregasi
    # -----------------------------
    granularity: Granularity = Field(
        default="day",
        description="Tingkat agregasi waktu (jam, hari, minggu, bulan, custom).",
    )
    period_start: datetime = Field(
        ...,
        description="Awal window agregasi (UTC atau lokal - konsistenkan di service).",
    )
    period_end: datetime = Field(
        ...,
        description=(
            "Akhir window agregasi (biasanya eksklusif: [start, end) ), "
            "bergantung ke strategi query."
        ),
    )

    # -----------------------------
    # Info dimensi (NAS / SITE / ROOM)
    # -----------------------------
    dimension_type: DimensionType = Field(
        ...,
        description="Jenis dimensi agregasi: per NAS / gedung / ruangan.",
    )
    dimension_id: int | None = Field(
        default=None,
        description="ID dari tabel nas/site/room (kalau ada mapping langsung).",
    )
    dimension_key: str = Field(
        ...,
        min_length=1,
        max_length=128,
        description="Key unik dimensi (mis. IP Address, Site Code).",
    )
    dimension_label: str = Field(
        ...,
        min_length=1,
        max_length=128,
        description="Label human-readable untuk UI.",
    )

    # -----------------------------
    # Traffic & sesi
    # -----------------------------
    bytes_in: int = Field(
        default=0,
        ge=0,
        description="Total byte download (Input octets) dalam periode ini.",
    )
    bytes_out: int = Field(
        default=0,
        ge=0,
        description="Total byte upload (Output octets) dalam periode ini.",
    )

    session_count: int = Field(
        default=0,
        ge=0,
        description="Jumlah sesi (radacct) yang ikut dihitung di bucket ini.",
    )
    unique_users: int | None = Field(
        default=None,
        ge=0,
        description="Jumlah user unik (opsional, kalau query-nya pakai DISTINCT).",
    )

    # -----------------------------
    # Validators
    # -----------------------------

    @model_validator(mode="after")
    def validate_period_consistency(self) -> DimensionUsageBucket:
        """Validasi konsistensi waktu periode (End > Start)."""
        if self.period_end <= self.period_start:
            msg = f"period_end ({self.period_end}) harus lebih besar dari period_start ({self.period_start})."
            raise ValueError(msg)
        return self

    @field_validator("dimension_key")
    @classmethod
    def sanitize_key(cls, v: str) -> str:
        """Hardening key: whitelist karakter umum (alphanumeric, dot, dash, underscore, colon)."""
        v = v.strip()
        if not re.match(r"^[a-zA-Z0-9.\-_:]+$", v):
            msg = "Dimension Key mengandung karakter tidak valid."
            raise ValueError(msg)
        return v

    # -----------------------------
    # Time helpers
    # -----------------------------

    @computed_field(description="Tahun (YYYY).")
    @property
    def year(self) -> int:
        return self.period_start.year

    @computed_field(description="Bulan (1-12).")
    @property
    def month(self) -> int:
        return self.period_start.month

    @computed_field(description="Hari (1-31).")
    @property
    def day(self) -> int:
        return self.period_start.day

    @computed_field(description="Label tanggal ISO (YYYY-MM-DD).")
    @property
    def label_date(self) -> str:
        return self.period_start.strftime("%Y-%m-%d")

    @computed_field(description="Label jam (YYYY-MM-DD HH:MM).")
    @property
    def label_hour(self) -> str:
        return self.period_start.strftime("%Y-%m-%d %H:%M")

    @computed_field(description="Label bulan (YYYY-MM).")
    @property
    def label_month(self) -> str:
        return self.period_start.strftime("%Y-%m")

    @computed_field(description="Label range waktu (untuk tooltip).")
    @property
    def label_range(self) -> str:
        if self.granularity in ("day", "week", "month"):
            return self.label_date

        start_str = self.period_start.strftime("%H:%M")
        end_str = self.period_end.strftime("%H:%M")
        return f"{start_str}-{end_str}"

    # -----------------------------
    # Computed Metrics
    # -----------------------------

    @computed_field(description="Total Traffic (Bytes).")
    @property
    def total_bytes(self) -> int:
        return self.bytes_in + self.bytes_out

    @computed_field(description="Total Traffic (MiB).")
    @property
    def total_mib(self) -> float:
        if self.total_bytes == 0:
            return 0.0
        return round(self.total_bytes / (1024 * 1024), 2)

    @computed_field(description="Durasi bucket dalam detik.")
    @property
    def duration_seconds(self) -> int:
        seconds = int((self.period_end - self.period_start).total_seconds())
        return max(0, seconds)

    @computed_field(description="Durasi bucket dalam jam.")
    @property
    def duration_hours(self) -> float:
        if self.duration_seconds == 0:
            return 0.0
        return round(self.duration_seconds / 3600, 3)

    @computed_field(description="Average Throughput (Mbps).")
    @property
    def avg_mbps(self) -> float | None:
        duration = self.duration_seconds
        if duration <= 0 or self.total_bytes == 0:
            return None

        bits = self.total_bytes * 8
        mbps = bits / duration / 1_000_000
        return round(mbps, 3)

    @computed_field(description="Avg Traffic per Session (MiB).")
    @property
    def avg_mib_per_session(self) -> float | None:
        if self.session_count <= 0 or self.total_mib == 0:
            return None
        return round(self.total_mib / self.session_count, 2)
