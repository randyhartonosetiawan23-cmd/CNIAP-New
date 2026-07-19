# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve Pydantic schema field types at runtime.
# REASON  : Pydantic 2.13 requires schema field types while generating OpenAPI.
# IMPACT  : OpenAPI metadata only; request and response JSON contracts unchanged.
# REF     : none

from datetime import datetime

# Feature Flag Schemas
from pydantic import BaseModel, Field


class FeatureFlagRead(BaseModel):
    """Schema for reading feature flags."""

    id: int
    name: str
    display_name: str
    description: str
    category: str
    is_enabled: bool
    is_core: bool
    updated_by: str | None = None
    updated_at: datetime | None = None

    model_config = {"from_attributes": True}


class FeatureFlagUpdate(BaseModel):
    """Schema for updating feature flag."""

    is_enabled: bool = Field(..., description="Enable or disable the feature")


class FeatureFlagList(BaseModel):
    """Schema for listing feature flags."""

    features: list[FeatureFlagRead]
    total: int
    enabled_count: int
    disabled_count: int


class FeatureStatusCheck(BaseModel):
    """Quick status check response."""

    name: str
    is_enabled: bool
    is_core: bool
