# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve Pydantic schema field types at runtime.
# REASON  : Pydantic 2.13 requires schema field types while generating OpenAPI.
# IMPACT  : OpenAPI metadata only; request and response JSON contracts unchanged.
# REF     : none

import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field

from app.domains.billing.models.payment import PaymentProvider, PaymentStatus

# ==============================================================================
# PAYMENT METHOD SCHEMAS
# ==============================================================================


class PaymentMethodBase(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    code: str = Field(..., max_length=50, description="Slug unique (e.g. bca_va)")
    name: str = Field(..., max_length=100)
    provider: PaymentProvider = PaymentProvider.MANUAL

    # Fees
    fee_flat: int = Field(default=0, ge=0)
    fee_percent: Decimal = Field(default=Decimal("0.00"), ge=0, le=100)

    min_amount: int = Field(default=0, ge=0)
    logo_url: str | None = None
    description: str | None = None
    is_active: bool = True


class PaymentMethodCreate(PaymentMethodBase):
    pass


class PaymentMethodUpdate(BaseModel):
    """[SECURITY] Partial update with mass assignment protection."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str | None = None
    provider: PaymentProvider | None = None
    fee_flat: int | None = None
    fee_percent: Decimal | None = None
    min_amount: int | None = None
    logo_url: str | None = None
    description: str | None = None
    is_active: bool | None = None


class PaymentMethodRead(PaymentMethodBase):
    id: int
    created_at: datetime
    updated_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# PAYMENT TRANSACTION SCHEMAS
# ==============================================================================


class PaymentTransactionCreate(BaseModel):
    """Payload for initiating a payment (Checkout).
    Usually created by the backend automatically when a user buys a voucher,
    but this schema validates the internal service call.
    """

    model_config = ConfigDict(extra="forbid")

    username: str = Field(..., min_length=3, max_length=64)
    payment_method_code: str = Field(..., max_length=50)

    # Item Selection
    item_type: str = Field(..., pattern="^(voucher|internet_plan)$")
    item_id: str = Field(..., description="ID of the item being bought")

    # Amount validation is usually done on backend based on item_id,
    # but we might accept a hint or coupon code here.


class PaymentTransactionRead(BaseModel):
    """Response schema for Transaction History.
    """

    id: int
    transaction_uid: uuid.UUID
    order_id: str
    external_id: str | None

    username: str

    # Item Snapshot
    item_type: str
    item_name: str

    # Financials
    amount: int
    admin_fee: int
    total_amount: int
    currency: str

    # Status
    status: PaymentStatus
    provider: PaymentProvider
    payment_method_code: str | None
    payment_channel: str | None

    # Payment Instructions (Virtual Account, etc)
    virtual_account_number: str | None
    payment_url: str | None

    created_at: datetime
    paid_at: datetime | None
    expired_at: datetime | None

    model_config = ConfigDict(from_attributes=True)
