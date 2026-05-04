# [2026-05-04] Antigravity
# CHANGE  : Created RadiusBandwidthProfile schemas
# REASON  : Supporting CRUD operations for Bandwidth Profile Templates
# IMPACT  : RADIUS QoS domain
# REF     : BANDWIDTH-MGMT-IMPL

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field

class RadiusBandwidthProfileBase(BaseModel):
    name: str = Field(..., max_length=64)
    description: Optional[str] = Field(None, max_length=200)
    
    # Limits in bps
    upload_limit: int = Field(..., description="Upload limit in bps")
    download_limit: int = Field(..., description="Download limit in bps")
    
    # Burst (Optional)
    upload_burst_limit: Optional[int] = None
    download_burst_limit: Optional[int] = None
    upload_burst_threshold: Optional[int] = None
    download_burst_threshold: Optional[int] = None
    upload_burst_time: Optional[int] = None
    download_burst_time: Optional[int] = None
    
    # Priority & Min Limit
    priority: Optional[int] = Field(8, ge=1, le=8)
    upload_min_limit: Optional[int] = None
    download_min_limit: Optional[int] = None
    max_data_mb: Optional[int] = None

class RadiusBandwidthProfileCreate(RadiusBandwidthProfileBase):
    pass

class RadiusBandwidthProfileUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    upload_limit: Optional[int] = None
    download_limit: Optional[int] = None
    upload_burst_limit: Optional[int] = None
    download_burst_limit: Optional[int] = None
    upload_burst_threshold: Optional[int] = None
    download_burst_threshold: Optional[int] = None
    upload_burst_time: Optional[int] = None
    download_burst_time: Optional[int] = None
    priority: Optional[int] = None
    upload_min_limit: Optional[int] = None
    download_min_limit: Optional[int] = None
    max_data_mb: Optional[int] = None

class RadiusBandwidthProfileRead(RadiusBandwidthProfileBase):
    id: int
    created_at: datetime
    updated_at: Optional[datetime] = None
    created_by: Optional[str] = None
    
    class Config:
        from_attributes = True
