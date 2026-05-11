from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import Column, DateTime, text
from sqlmodel import Field, Relationship, SQLModel

from app.core.models.base import VersionedModelMixin
from app.domains.radius.models.radius_utils import utcnow

if TYPE_CHECKING:
    from app.domains.radius.models.radius_models import RadiusProfile


# ==============================================================================
# BASE SCHEMA (Shared Fields)
# ==============================================================================


class RadiusBandwidthProfileBase(SQLModel):
    """Base schema for Bandwidth Profile shared fields."""

    name: str = Field(index=True, max_length=64, unique=True, nullable=False)
    description: str | None = Field(default=None, max_length=200)

    # 1. Rate (Max Limit) - Required
    upload_limit: int = Field(description="Upload limit in bps (Max Limit)")
    download_limit: int = Field(description="Download limit in bps (Max Limit)")

    # 2. Burst Limit (Optional)
    upload_burst_limit: int | None = Field(
        default=None,
        description="Upload burst limit in bps",
    )
    download_burst_limit: int | None = Field(
        default=None,
        description="Download burst limit in bps",
    )

    # 3. Burst Threshold (Optional)
    upload_burst_threshold: int | None = Field(
        default=None,
        description="Upload burst threshold in bps",
    )
    download_burst_threshold: int | None = Field(
        default=None,
        description="Download burst threshold in bps",
    )

    # 4. Burst Time (Optional)
    upload_burst_time: int | None = Field(
        default=None,
        description="Upload burst time in seconds",
    )
    download_burst_time: int | None = Field(
        default=None,
        description="Download burst time in seconds",
    )

    # 5. Priority (Optional) 1-8
    priority: int | None = Field(
        default=8,
        ge=1,
        le=8,
        description="Queue Priority (1=Highest, 8=Lowest)",
    )

    # 6. Min Limit (Limit At) (Optional) - Guaranteed Bandwidth
    upload_min_limit: int | None = Field(
        default=None,
        description="Guaranteed Upload limit in bps (Limit At)",
    )
    download_min_limit: int | None = Field(
        default=None,
        description="Guaranteed Download limit in bps (Limit At)",
    )
    max_data_mb: int | None = Field(
        default=None,
        description="Total data limit in MB (Total-Limit)",
    )


# ==============================================================================
# READ SCHEMA (Response)
# ==============================================================================


class RadiusBandwidthProfileRead(RadiusBandwidthProfileBase):
    """Schema for reading data (includes ID and metadata)."""

    id: int
    created_at: datetime
    updated_at: datetime | None = None
    created_by: str | None = None

    mikrotik_rate_limit: str | None = None

    def get_mikrotik_rate_limit_string(self) -> str | None:
        """Return the stored Mikrotik rate limit string (populated at query time)."""
        return self.mikrotik_rate_limit


# ==============================================================================
# TABLE MODEL (DB)
# ==============================================================================


class RadiusBandwidthProfile(
    RadiusBandwidthProfileBase, VersionedModelMixin, table=True,
):
    """[QoS] Bandwidth Profile / Speed Limit.
    Equivalent to Mikrotik Simple Queue Rate Limits.
    """

    __tablename__ = "radius_bandwidth_profiles"

    id: int | None = Field(default=None, primary_key=True)

    # Metadata
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )
    created_by: str | None = Field(default=None, max_length=64)

    # Relations
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    radius_profiles: list[RadiusProfile] = Relationship(
        back_populates="bandwidth_profile",
    )

    def get_mikrotik_rate_limit_string(self) -> str:
        """Generate Mikrotik-Rate-Limit string.
        Format: rx-rate[/tx-rate] [rx-burst-rate[/tx-burst-rate] [rx-burst-threshold[/tx-burst-threshold] [rx-burst-time[/tx-burst-time] [priority] [min-rx-rate[/min-tx-rate]]]]]
        """

        # Helper to format bps
        def fmt(val: int | None) -> str:
            if val is None:
                return ""
            if val >= 1_000_000 and val % 1_000_000 == 0:
                return f"{val // 1_000_000}M"
            if val >= 1_000 and val % 1_000 == 0:
                return f"{val // 1_000}k"
            return str(val)

        # 1. Base Rate
        rx = fmt(self.upload_limit)  # Client Upload
        tx = fmt(self.download_limit)  # Client Download
        base = f"{rx}/{tx}"

        # If no advanced params, return plain
        if not any(
            [
                self.upload_burst_limit,
                self.download_burst_limit,
                self.upload_burst_threshold,
                self.download_burst_threshold,
                self.upload_burst_time,
                self.download_burst_time,
                self.priority != 8,
                self.upload_min_limit,
                self.download_min_limit,
            ],
        ):
            return base

        # 2. Burst Rate
        b_rx = fmt(self.upload_burst_limit) or rx
        b_tx = fmt(self.download_burst_limit) or tx
        burst = f"{b_rx}/{b_tx}"

        # 3. Burst Threshold
        bt_rx = fmt(self.upload_burst_threshold) or rx
        bt_tx = fmt(self.download_burst_threshold) or tx
        threshold = f"{bt_rx}/{bt_tx}"

        # 4. Burst Time
        tm_rx = str(self.upload_burst_time or 1)
        tm_tx = str(self.download_burst_time or 1)
        time = f"{tm_rx}/{tm_tx}"

        # 5. Priority
        prio = str(self.priority or 8)

        # 6. Min Limit
        min_rx = fmt(self.upload_min_limit) or "0"
        min_tx = fmt(self.download_min_limit) or "0"
        min_l = f"{min_rx}/{min_tx}"

        # Space separated
        return f"{base} {burst} {threshold} {time} {prio} {min_l}"


RadiusBandwidthProfileRead.model_rebuild()
RadiusBandwidthProfile.model_rebuild()
