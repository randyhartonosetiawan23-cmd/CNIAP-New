# [2026-05-04] Antigravity
# CHANGE  : Created RadiusBandwidthProfile schemas
# REASON  : Supporting CRUD operations for Bandwidth Profile Templates
# IMPACT  : RADIUS QoS domain
# REF     : BANDWIDTH-MGMT-IMPL

from datetime import datetime

from pydantic import BaseModel, Field


class RadiusBandwidthProfileBase(BaseModel):
    name: str = Field(..., max_length=64)
    description: str | None = Field(None, max_length=200)

    # Limits in bps
    upload_limit: int = Field(..., description="Upload limit in bps")
    download_limit: int = Field(..., description="Download limit in bps")

    # Burst (Optional)
    upload_burst_limit: int | None = None
    download_burst_limit: int | None = None
    upload_burst_threshold: int | None = None
    download_burst_threshold: int | None = None
    upload_burst_time: int | None = None
    download_burst_time: int | None = None

    # Priority & Min Limit
    priority: int | None = Field(8, ge=1, le=8)
    upload_min_limit: int | None = None
    download_min_limit: int | None = None
    max_data_mb: int | None = None


class RadiusBandwidthProfileCreate(RadiusBandwidthProfileBase):
    pass


class RadiusBandwidthProfileUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    upload_limit: int | None = None
    download_limit: int | None = None
    upload_burst_limit: int | None = None
    download_burst_limit: int | None = None
    upload_burst_threshold: int | None = None
    download_burst_threshold: int | None = None
    upload_burst_time: int | None = None
    download_burst_time: int | None = None
    priority: int | None = None
    upload_min_limit: int | None = None
    download_min_limit: int | None = None
    max_data_mb: int | None = None


class RadiusBandwidthProfileRead(RadiusBandwidthProfileBase):
    id: int
    created_at: datetime
    updated_at: datetime | None = None
    created_by: str | None = None

    class Config:
        from_attributes = True
