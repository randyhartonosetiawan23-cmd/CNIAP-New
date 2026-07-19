"""Payment Endpoints - CNIAP Enterprise v0.9
Purpose: Payment transactions, methods, and reporting

Use Cases:
- Voucher purchases
- Transaction history
- Admin reporting
"""

# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve payment schema and endpoint types at runtime.
# REASON  : Pydantic 2.13 requires contract types while generating OpenAPI.
# IMPACT  : Billing OpenAPI metadata; payment HTTP contracts unchanged.
# REF     : none

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Annotated, Any

import structlog
from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel

from app.api.deps import CurrentUserDep, SessionDep
from app.domains.billing.models.payment import PaymentProvider, PaymentStatus
from app.domains.billing.services.payment_service import payment_service
from app.domains.identity.models.user_model import AdminRole

logger = structlog.get_logger("app.billing.payment")
router = APIRouter()


# =============================================================================
# SCHEMAS
# =============================================================================


class PaymentMethodCreate(BaseModel):
    """Schema for creating payment method."""

    code: str
    name: str
    provider: PaymentProvider = PaymentProvider.MANUAL
    fee_flat: int = 0
    fee_percent: Decimal = Decimal("0.00")
    logo_url: str | None = None
    description: str | None = None
    min_amount: int = 0


class TransactionCreate(BaseModel):
    """Schema for creating transaction."""

    item_type: str
    item_id: str
    item_name: str
    amount: int
    payment_method_code: str | None = None
    provider: PaymentProvider = PaymentProvider.MANUAL


class TransactionResponse(BaseModel):
    """Response schema for transaction."""

    id: int
    transaction_uid: uuid.UUID
    order_id: str
    username: str
    item_type: str
    item_name: str
    amount: int
    admin_fee: int
    total_amount: int
    status: PaymentStatus
    payment_url: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


# =============================================================================
# PAYMENT METHODS
# =============================================================================


@router.get("/methods", summary="List Payment Methods")
async def list_payment_methods(
    session: SessionDep,
    provider: PaymentProvider | None = None,
    *,
    active_only: bool = True,
) -> dict[str, Any]:
    """Get available payment methods."""
    try:
        methods = await payment_service.get_payment_methods(
            session,
            active_only=active_only,
            provider=provider,
        )
        return {"status": "success", "data": methods}
    except Exception:
        logger.exception(
            "billing.payment_methods.list.error",
            provider=str(provider) if provider else None,
        )
        return {"status": "success", "data": []}


@router.post(
    "/methods",
    summary="Create Payment Method",
    status_code=status.HTTP_201_CREATED,
)
async def create_payment_method(
    session: SessionDep,
    current_user: CurrentUserDep,
    data: PaymentMethodCreate,
) -> dict[str, Any]:
    """Create a new payment method (admin only)."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required",
        )

    # Check if code already exists
    existing = await payment_service.get_payment_method_by_code(session, data.code)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Payment method with code '{data.code}' already exists",
        )

    method = await payment_service.create_payment_method(
        session,
        code=data.code,
        name=data.name,
        provider=data.provider,
        fee_flat=data.fee_flat,
        fee_percent=data.fee_percent,
        logo_url=data.logo_url,
        description=data.description,
        min_amount=data.min_amount,
    )

    return {"status": "success", "data": method}


# =============================================================================
# TRANSACTIONS
# =============================================================================


@router.post(
    "/transactions",
    summary="Create Transaction",
    status_code=status.HTTP_201_CREATED,
)
async def create_transaction(
    session: SessionDep,
    current_user: CurrentUserDep,
    data: TransactionCreate,
) -> dict[str, Any]:
    """Create a new payment transaction."""
    transaction = await payment_service.create_transaction(
        session,
        username=current_user.username,
        item_type=data.item_type,
        item_id=data.item_id,
        item_name=data.item_name,
        amount=data.amount,
        payment_method_code=data.payment_method_code,
        provider=data.provider,
    )

    return {"status": "success", "data": transaction}


@router.get("/transactions", summary="Get My Transactions")
async def get_my_transactions(
    session: SessionDep,
    current_user: CurrentUserDep,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
    status_filter: PaymentStatus | None = None,
) -> dict[str, Any]:
    """Get current user's transaction history."""
    transactions = await payment_service.get_user_transactions(
        session,
        current_user.username,
        limit=limit,
        offset=offset,
        status=status_filter,
    )

    return {"status": "success", "data": transactions}


@router.get("/transactions/{transaction_uid}", summary="Get Transaction by UID")
async def get_transaction(
    session: SessionDep,
    current_user: CurrentUserDep,
    transaction_uid: uuid.UUID,
) -> dict[str, Any]:
    """Get transaction by public UID."""
    transaction = await payment_service.get_transaction_by_uid(session, transaction_uid)

    if not transaction:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transaction not found",
        )

    # Check ownership or admin
    if (
        transaction.username != current_user.username
        and current_user.admin_role
        not in (
            AdminRole.SUPER_ADMIN,
            AdminRole.NET_OPS,
        )
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied",
        )

    return {"status": "success", "data": transaction}


@router.post("/transactions/{transaction_id}/pay", summary="Mark as Paid (Admin)")
async def mark_as_paid(
    session: SessionDep,
    current_user: CurrentUserDep,
    transaction_id: int,
    external_id: str | None = None,
    payment_channel: str | None = None,
) -> dict[str, Any]:
    """Mark a transaction as paid (admin only for manual verification)."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required",
        )

    transaction = await payment_service.mark_as_paid(
        session,
        transaction_id,
        external_id=external_id,
        payment_channel=payment_channel,
        gateway_response={"verified_by": current_user.username},
    )

    if not transaction:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transaction not found",
        )

    return {"status": "success", "data": transaction}


@router.post("/transactions/{transaction_id}/cancel", summary="Cancel Transaction")
async def cancel_transaction(
    session: SessionDep,
    current_user: CurrentUserDep,
    transaction_id: int,
) -> dict[str, Any]:
    """Cancel a pending transaction."""
    try:
        transaction = await payment_service.cancel_transaction(
            session,
            transaction_id,
            cancelled_by=current_user.username,
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        ) from e

    if not transaction:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transaction not found",
        )

    return {"status": "success", "data": transaction}


# =============================================================================
# REPORTING
# =============================================================================


@router.get("/reports/daily", summary="Get Daily Summary")
async def get_daily_summary(
    session: SessionDep,
    current_user: CurrentUserDep,
    date: datetime | None = None,
) -> dict[str, Any]:
    """Get daily transaction summary (admin only)."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required",
        )

    summary = await payment_service.get_daily_summary(session, date)

    return {"status": "success", "data": summary}
