from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.domains.radius.models import TrackingMode
from app.domains.radius.schemas.radius_common import RadiusAttribute

# ============================================================================
# PROFILE ATTRIBUTE SCHEMA
# ============================================================================


class RadiusProfileAttributeSchema(RadiusAttribute):
    """Schema untuk atribut dalam Profile/Group.
    Mewarisi validasi ketat dari RadiusAttribute (Common).
    """


# ============================================================================
# BASE SCHEMA
# ============================================================================


class RadiusProfileBase(BaseModel):
    """Base Schema untuk Radius Profile (Group).
    """

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    name: str = Field(
        ...,
        min_length=2,
        max_length=64,
        pattern=r"^[A-Za-z0-9_.\-]+$",
        description="Nama Profile/Group (Unique).",
    )
    description: str | None = Field(default=None, max_length=200)

    tracking_mode: TrackingMode = Field(
        default=TrackingMode.COARSE,
        description="Mode tracking lokasi user (OFF/COARSE/FULL).",
    )
    is_active: bool = Field(default=True)

    attributes: list[RadiusProfileAttributeSchema] = Field(
        default_factory=list,
        description="Daftar konfigurasi atribut (VLAN, Rate Limit, dll).",
    )

    # [QoS] High-Level Bandwidth Profile ID
    bandwidth_profile_id: int | None = Field(
        default=None,
        description="ID Bandwidth Profile (QoS) untuk diterapkan ke group ini.",
    )

    # [ACCESS CONTROL]
    simultaneous_use: int | None = Field(default=None, ge=1)
    session_timeout: int | None = Field(default=None, ge=1)
    schedule_days: list[str] | None = None
    schedule_start_time: str | None = Field(
        default=None,
        pattern=r"^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$",
    )
    schedule_end_time: str | None = Field(
        default=None,
        pattern=r"^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$",
    )

    mikrotik_address_list: str | None = Field(default=None, max_length=64)
    mikrotik_group: str | None = Field(default=None, max_length=64)

    # [FEATURE FLAGS]
    auto_disconnect_oldest: bool = Field(
        default=False,
        description="Automatically disconnect oldest session when limit is reached.",
    )
    dynamic_bandwidth_split: bool = Field(
        default=False,
        description="Automatically split bandwidth among active sessions.",
    )

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        return v.strip()


# ============================================================================
# CRUD OPERTATIONS
# ============================================================================


class RadiusProfileCreate(RadiusProfileBase):
    """Payload create profile."""


class RadiusProfileUpdate(BaseModel):
    """Payload update profile (Partial)."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str | None = Field(
        default=None,
        min_length=2,
        max_length=64,
        pattern=r"^[A-Za-z0-9_.\-]+$",
    )
    description: str | None = Field(default=None, max_length=200)
    tracking_mode: TrackingMode | None = None
    is_active: bool | None = None

    # Optional: Update attributes list (Full replace if provided)
    attributes: list[RadiusProfileAttributeSchema] | None = None

    bandwidth_profile_id: int | None = None

    simultaneous_use: int | None = None
    session_timeout: int | None = None
    schedule_days: list[str] | None = None
    schedule_start_time: str | None = None
    schedule_end_time: str | None = None

    mikrotik_address_list: str | None = None
    mikrotik_group: str | None = None

    auto_disconnect_oldest: bool | None = None
    dynamic_bandwidth_split: bool | None = None


class RadiusProfileRead(RadiusProfileBase):
    """Response schema."""

    id: int
    version: int

    created_at: datetime
    updated_at: datetime | None = None
    created_by: str | None = None

    model_config = ConfigDict(from_attributes=True)


# [STABILITY] Pydantic 2 Model Rebuild
RadiusProfileBase.model_rebuild()
RadiusProfileCreate.model_rebuild()
RadiusProfileUpdate.model_rebuild()
RadiusProfileRead.model_rebuild()
