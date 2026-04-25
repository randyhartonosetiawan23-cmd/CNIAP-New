# Feature Flag Schemas
from typing import TYPE_CHECKING

from pydantic import BaseModel, Field

if TYPE_CHECKING:
    from datetime import datetime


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
