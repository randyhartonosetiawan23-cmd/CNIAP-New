from typing import TYPE_CHECKING, Any

from pydantic import BaseModel, ConfigDict, Field

from app.domains.billing.models.billing import PlanType, VoucherStatus

from datetime import datetime
from decimal import Decimal

if TYPE_CHECKING:
    pass

# ==============================================================================
# BANDWIDTH PROFILE SCHEMAS
# ==============================================================================


class BandwidthProfileBase(BaseModel):
    """Shared properties for Bandwidth Profile."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    name: str = Field(
        ...,
        min_length=3,
        max_length=50,
        pattern=r"^[A-Za-z0-9_.\- ]+$",
        description="Nama Profile Unik (mis. '5Mbps_Up_10Mbps_Down').",
    )
    upload_limit_kbps: int = Field(..., ge=0, description="Max Upload (kbps)")
    download_limit_kbps: int = Field(..., ge=0, description="Max Download (kbps)")

    # Bursting (Advanced QoS)
    allow_burst: bool = False
    burst_upload_kbps: int | None = Field(default=None, ge=0)
    burst_download_kbps: int | None = Field(default=None, ge=0)
    burst_threshold_upload_kbps: int | None = Field(default=None, ge=0)
    burst_threshold_download_kbps: int | None = Field(default=None, ge=0)
    burst_time_seconds: int | None = Field(default=None, ge=0)

    priority: int = Field(default=8, ge=1, le=8, description="1=High, 8=Low")
    description: str | None = Field(default=None, max_length=255)


class BandwidthProfileCreate(BandwidthProfileBase):
    pass


class BandwidthProfileUpdate(BaseModel):
    name: str | None = Field(
        default=None,
        min_length=3,
        max_length=50,
        pattern=r"^[A-Za-z0-9_.\- ]+$",
    )
    upload_limit_kbps: int | None = Field(default=None, ge=0)
    download_limit_kbps: int | None = Field(default=None, ge=0)

    allow_burst: bool | None = None
    burst_upload_kbps: int | None = Field(default=None, ge=0)
    burst_download_kbps: int | None = Field(default=None, ge=0)
    burst_threshold_upload_kbps: int | None = Field(default=None, ge=0)
    burst_threshold_download_kbps: int | None = Field(default=None, ge=0)
    burst_time_seconds: int | None = Field(default=None, ge=0)

    priority: int | None = Field(default=None, ge=1, le=8)
    description: str | None = Field(default=None, max_length=255)

    model_config = ConfigDict(extra="forbid")


class BandwidthProfilePublic(BandwidthProfileBase):
    id: int
    version: int  # Optimistic Locking
    created_at: datetime
    updated_at: datetime | None = None
    created_by: str | None = None
    updated_by: str | None = None

    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# INTERNET PLAN SCHEMAS
# ==============================================================================


class InternetPlanBase(BaseModel):
    """Shared properties for Internet Plan (Product)."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    name: str = Field(..., min_length=3, max_length=100)
    slug: str = Field(..., min_length=3, max_length=100, pattern=r"^[a-z0-9_-]+$")
    type: PlanType = PlanType.PREPAID_QUOTA

    price: Decimal = Field(..., ge=0, max_digits=12, decimal_places=2)
    currency: str = Field(default="IDR", min_length=3, max_length=3)

    # Radius Limits
    max_total_octets: int | None = Field(default=None, ge=0)
    max_daily_octets: int | None = Field(default=None, ge=0)
    validity_days: int = Field(default=1, ge=1)
    max_session_seconds: int | None = Field(default=None, ge=0)
    simultaneous_use: int = Field(default=1, ge=1)

    bandwidth_profile_id: int | None = None
    is_active: bool = True


class InternetPlanCreate(InternetPlanBase):
    pass


class InternetPlanUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=3, max_length=100)
    slug: str | None = Field(default=None, min_length=3, max_length=100)
    type: PlanType | None = None
    price: Decimal | None = Field(default=None, ge=0)
    currency: str | None = Field(default=None, min_length=3, max_length=3)

    max_total_octets: int | None = Field(default=None, ge=0)
    max_daily_octets: int | None = Field(default=None, ge=0)
    validity_days: int | None = Field(default=None, ge=1)
    max_session_seconds: int | None = Field(default=None, ge=0)
    simultaneous_use: int | None = Field(default=None, ge=1)

    bandwidth_profile_id: int | None = None
    is_active: bool | None = None

    model_config = ConfigDict(extra="forbid")


class InternetPlanPublic(InternetPlanBase):
    id: int
    bandwidth_profile: BandwidthProfilePublic | None = None

    version: int  # Optimistic Locking
    created_at: datetime
    updated_at: datetime | None = None
    created_by: str | None = None
    updated_by: str | None = None

    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# VOUCHER SCHEMAS
# ==============================================================================


class VoucherGenerateRequest(BaseModel):
    """Payload untuk generate voucher massal."""

    plan_id: int
    quantity: int = Field(
        default=1,
        ge=1,
        le=5000,
        description="Limit batch generation per request untuk mencegah DoS.",
    )
    batch_note: str | None = Field(default=None, max_length=200)

    # Options
    code_length: int = Field(default=6, ge=4, le=12)
    # [SECURITY] Regex whitelist: Hanya huruf besar & angka untuk prefix
    code_prefix: str | None = Field(default=None, max_length=10, pattern=r"^[A-Z0-9]*$")

    use_numbers: bool = True
    use_uppercase: bool = True
    use_lowercase: bool = False

    # Exclude ambiguous characters (I, l, 1, 0, O) by default
    exclude_ambiguous: bool = True


class VoucherBatchPublic(BaseModel):
    id: int
    batch_code: str
    plan_id: int
    quantity: int
    generated_by: str | None
    note: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class VoucherPublic(BaseModel):
    """Representasi Voucher ke client/API.

    Security:
    - PIN disembunyikan secara default (None) kecuali saat action Print.
    """

    id: int
    code: str

    # [SECURITY] PIN is sensitive. Only show if explicitly requested or on print.
    pin: str | None = Field(default=None)

    status: VoucherStatus
    plan_id: int

    # Optional nested plan to reduce queries, handle circular ref carefully

    batch_id: int | None

    first_login_at: datetime | None
    expired_at: datetime | None

    # Usage Snapshot
    total_upload_bytes: int
    total_download_bytes: int

    extra_data: dict[str, Any] = {}

    created_at: datetime
    updated_at: datetime | None
    updated_by: str | None

    model_config = ConfigDict(from_attributes=True)

# [STABILITY] Pydantic 2 Model Rebuild
BandwidthProfileBase.model_rebuild()
BandwidthProfileCreate.model_rebuild()
BandwidthProfileUpdate.model_rebuild()
BandwidthProfilePublic.model_rebuild()

InternetPlanBase.model_rebuild()
InternetPlanCreate.model_rebuild()
InternetPlanUpdate.model_rebuild()
InternetPlanPublic.model_rebuild()

VoucherGenerateRequest.model_rebuild()
VoucherBatchPublic.model_rebuild()
VoucherPublic.model_rebuild()
