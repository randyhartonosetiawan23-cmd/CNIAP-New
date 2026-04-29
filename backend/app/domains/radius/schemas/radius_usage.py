import re
from typing import TYPE_CHECKING, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    computed_field,
    field_validator,
    model_validator,
)

from datetime import datetime

if TYPE_CHECKING:
    pass

# Allowed Granularities
Granularity = Literal["hour", "day", "week", "month"]


class RadiusUsageBucket(BaseModel):
    """Satu bucket pemakaian (per jam/hari/minggu/bulan) untuk user/entitas.

    Data ini biasanya hasil agregasi (GROUP BY) dari tabel radacct.
    """

    model_config = ConfigDict(
        extra="ignore",  # Defensive: abaikan kolom extra dari query raw SQL
        str_strip_whitespace=True,
    )

    bucket_start: datetime = Field(
        ...,
        description="Awal interval waktu (UTC).",
    )
    bucket_end: datetime | None = Field(
        default=None,
        description="Akhir interval waktu (opsional). Jika None, durasi = 0.",
    )

    bytes_in: int = Field(
        ...,
        ge=0,
        description="Total Download (Input Octets).",
    )
    bytes_out: int = Field(
        ...,
        ge=0,
        description="Total Upload (Output Octets).",
    )

    @model_validator(mode="after")
    def validate_bucket_consistency(self) -> RadiusUsageBucket:
        """Validasi konsistensi waktu bucket.
        """
        if self.bucket_end and self.bucket_end <= self.bucket_start:
            msg = f"bucket_end ({self.bucket_end}) harus lebih besar dari bucket_start ({self.bucket_start})."
            raise ValueError(msg)
        return self

    # -------------------------
    # Time Helpers
    # -------------------------

    @computed_field(description="Tahun (YYYY).")
    @property
    def year(self) -> int:
        return self.bucket_start.year

    @computed_field(description="Bulan (1-12).")
    @property
    def month(self) -> int:
        return self.bucket_start.month

    @computed_field(description="Hari (1-31).")
    @property
    def day(self) -> int:
        return self.bucket_start.day

    @computed_field(description="Label tanggal ISO (YYYY-MM-DD).")
    @property
    def label_date(self) -> str:
        return self.bucket_start.strftime("%Y-%m-%d")

    @computed_field(description="Label jam (YYYY-MM-DD HH:MM).")
    @property
    def label_hour(self) -> str:
        return self.bucket_start.strftime("%Y-%m-%d %H:%M")

    @computed_field(description="Label bulan (YYYY-MM).")
    @property
    def label_month(self) -> str:
        return self.bucket_start.strftime("%Y-%m")

    # -------------------------
    # Metrics Calculation
    # -------------------------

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
    def duration_seconds(self) -> int | None:
        if self.bucket_end is None:
            return None
        seconds = int((self.bucket_end - self.bucket_start).total_seconds())
        return max(0, seconds)

    @computed_field(description="Average Throughput (bps).")
    @property
    def avg_bps(self) -> float | None:
        duration = self.duration_seconds
        if not duration or duration <= 0 or self.total_bytes == 0:
            return None
        return (self.total_bytes * 8) / duration

    @computed_field(description="Average Throughput (Kbps).")
    @property
    def avg_kbps(self) -> float | None:
        bps = self.avg_bps
        if bps is None:
            return None
        return round(bps / 1000, 2)

    @computed_field(description="Average Throughput (Mbps).")
    @property
    def avg_mbps(self) -> float | None:
        bps = self.avg_bps
        if bps is None:
            return None
        return round(bps / 1_000_000, 2)


class RadiusUsageSummary(BaseModel):
    """Ringkasan pemakaian (Summary) untuk reporting/dashboard.
    """

    model_config = ConfigDict(
        extra="ignore",
        str_strip_whitespace=True,
    )

    username: str = Field(
        ...,
        min_length=1,
        max_length=64,
        description="Username RADIUS.",
    )
    granularity: Granularity = Field(
        ...,
        description="Resolusi bucket (hour/day/week/month).",
    )
    start: datetime = Field(
        ...,
        description="Awal periode query (UTC).",
    )
    end: datetime = Field(
        ...,
        description="Akhir periode query (UTC).",
    )

    buckets: list[RadiusUsageBucket] = Field(
        default_factory=list,
        description="Data points.",
    )

    # -------------------------
    # Validators / Hardening
    # -------------------------

    @field_validator("username")
    @classmethod
    def validate_username(cls, v: str) -> str:
        """Hardening username: Whitelist karakter aman.
        Mencegah payload aneh masuk ke report generator.
        """
        v = v.strip()
        if not re.match(r"^[a-zA-Z0-9._@-]+$", v):
            msg = "Username mengandung karakter tidak valid."
            raise ValueError(msg)
        return v

    @model_validator(mode="after")
    def validate_summary_consistency(self) -> RadiusUsageSummary:
        """Validasi konsistensi range waktu dan sorting bucket.
        """
        # 1. Validasi Range Global
        if self.end <= self.start:
            msg = "Periode akhir (end) harus lebih besar dari awal (start)."
            raise ValueError(msg)

        # 2. Validasi Buckets (Sorted & Unique)
        if self.buckets:
            sorted_buckets = sorted(self.buckets, key=lambda b: b.bucket_start)
            # Cek duplikat start time
            for i in range(1, len(sorted_buckets)):
                if sorted_buckets[i].bucket_start == sorted_buckets[i - 1].bucket_start:
                    msg = f"Duplikat bucket ditemukan pada {sorted_buckets[i].bucket_start}."
                    raise ValueError(msg)

            # Update self.buckets dengan versi terurut (Deterministic)
            self.buckets = sorted_buckets

        return self

    # -------------------------
    # Aggregated Metrics
    # -------------------------

    @computed_field(description="Total Bytes (All Buckets).")
    @property
    def total_bytes(self) -> int:
        return sum(b.total_bytes for b in self.buckets)

    @computed_field(description="Total Traffic (MiB).")
    @property
    def total_mib(self) -> float:
        if not self.buckets:
            return 0.0
        return round(self.total_bytes / (1024 * 1024), 2)

    @computed_field(description="Jumlah Bucket Data.")
    @property
    def bucket_count(self) -> int:
        return len(self.buckets)

    @computed_field(description="Flag: Data Kosong.")
    @property
    def is_empty(self) -> bool:
        return self.bucket_count == 0

    @computed_field(description="Avg Traffic per Bucket (MiB).")
    @property
    def avg_mib_per_bucket(self) -> float | None:
        if self.bucket_count == 0:
            return None
        return round(self.total_mib / self.bucket_count, 2)

    @computed_field(description="Overall Throughput (Mbps) over full period.")
    @property
    def avg_mbps_overall(self) -> float | None:
        """Menghitung throughput rata-rata berdasarkan total durasi query (end - start).
        """
        total_seconds = (self.end - self.start).total_seconds()
        if total_seconds <= 0 or self.total_bytes == 0:
            return None

        total_bits = self.total_bytes * 8
        return round((total_bits / total_seconds) / 1_000_000, 2)

    @computed_field(description="Peak Throughput (Mbps) among buckets.")
    @property
    def peak_mbps(self) -> float | None:
        """Mencari throughput tertinggi di antara semua bucket.
        Berguna untuk capacity planning.
        """
        mbps_values = [b.avg_mbps for b in self.buckets if b.avg_mbps is not None]
        if not mbps_values:
            return None
        return max(mbps_values)

# [FIX] Force Pydantic to rebuild the model to ensure all types (like datetime) are resolved
RadiusUsageBucket.model_rebuild()
RadiusUsageSummary.model_rebuild()
