"""
Payment Service - CNIAP Enterprise v2.3.0
Purpose: Payment transaction management, gateway integration

Features:
- Transaction creation with order ID generation
- Payment gateway integration (Midtrans, Xendit, Manual)
- Callback processing with idempotency
- Transaction history and reporting
- Optimistic locking for concurrent updates
"""


import secrets
import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import TYPE_CHECKING, Any

from sqlalchemy import func
from sqlmodel import select
from structlog import get_logger

from app.domains.billing.models.payment import (
    PaymentMethod,
    PaymentProvider,
    PaymentStatus,
    PaymentTransaction,
)

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.payment")


def utcnow() -> datetime:
    """Helper: timezone-aware UTC timestamp."""
    return datetime.now(UTC)


def generate_order_id() -> str:
    """Generate unique human-readable order ID: INV/YYYYMMDD/XXXXXX."""
    date_part = utcnow().strftime("%Y%m%d")
    random_part = secrets.token_hex(3).upper()  # 6 chars
    return f"INV/{date_part}/{random_part}"


class PaymentService:
    """
    Service for Payment Transaction Management.

    Provides:
    - Transaction CRUD
    - Payment method management
    - Gateway callback processing
    - Transaction reporting
    """

    # Default expiry in hours
    DEFAULT_EXPIRY_HOURS = 24

    # ==========================================================================
    # PAYMENT METHOD MANAGEMENT
    # ==========================================================================

    async def get_payment_methods(
        self,
        session: AsyncSession,
        *,
        active_only: bool = True,
        provider: PaymentProvider | None = None,
    ) -> list[PaymentMethod]:
        """Get available payment methods."""
        stmt = select(PaymentMethod)

        if active_only:
            stmt = stmt.where(PaymentMethod.is_active)
        if provider:
            stmt = stmt.where(PaymentMethod.provider == provider)

        stmt = stmt.order_by(PaymentMethod.code)

        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def get_payment_method_by_code(
        self,
        session: AsyncSession,
        code: str,
    ) -> PaymentMethod | None:
        """Get payment method by code."""
        stmt = select(PaymentMethod).where(PaymentMethod.code == code)
        result = await session.execute(stmt)
        return result.scalar_one_or_none()

    async def create_payment_method(
        self,
        session: AsyncSession,
        *,
        code: str,
        name: str,
        provider: PaymentProvider = PaymentProvider.MANUAL,
        fee_flat: int = 0,
        fee_percent: Decimal = Decimal("0.00"),
        logo_url: str | None = None,
        description: str | None = None,
        min_amount: int = 0,
    ) -> PaymentMethod:
        """Create a new payment method."""
        method = PaymentMethod(
            code=code,
            name=name,
            provider=provider,
            fee_flat=fee_flat,
            fee_percent=fee_percent,
            logo_url=logo_url,
            description=description,
            min_amount=min_amount,
            is_active=True,
            created_at=utcnow(),
        )

        session.add(method)
        await session.commit()
        await session.refresh(method)

        logger.info("payment.method_created", code=code, provider=provider.value)
        return method

    # ==========================================================================
    # TRANSACTION MANAGEMENT
    # ==========================================================================

    async def create_transaction(
        self,
        session: AsyncSession,
        *,
        username: str,
        item_type: str,
        item_id: str,
        item_name: str,
        amount: int,
        payment_method_code: str | None = None,
        provider: PaymentProvider = PaymentProvider.MANUAL,
        client_ip: str | None = None,
        user_agent: str | None = None,
        expiry_hours: int | None = None,
    ) -> PaymentTransaction:
        """
        Create a new payment transaction.

        Args:
            username: Customer username
            item_type: Type of item (voucher, internet_plan, etc.)
            item_id: ID of the item
            item_name: Snapshot of item name
            amount: Base amount in smallest currency unit
            payment_method_code: Selected payment method
            provider: Payment provider
            client_ip: Client IP for audit
            user_agent: Client user agent for audit
            expiry_hours: Hours until transaction expires

        Returns:
            Created PaymentTransaction
        """
        expiry = expiry_hours or self.DEFAULT_EXPIRY_HOURS

        # Calculate admin fee if payment method specified
        admin_fee = 0
        if payment_method_code:
            method = await self.get_payment_method_by_code(session, payment_method_code)
            if method:
                admin_fee = method.fee_flat
                if method.fee_percent > 0:
                    admin_fee += int(float(amount) * float(method.fee_percent) / 100)

        total_amount = amount + admin_fee

        transaction = PaymentTransaction(
            transaction_uid=uuid.uuid4(),
            order_id=generate_order_id(),
            username=username,
            item_type=item_type,
            item_id=str(item_id),
            item_name=item_name,
            amount=amount,
            admin_fee=admin_fee,
            total_amount=total_amount,
            currency="IDR",
            status=PaymentStatus.PENDING,
            provider=provider,
            payment_method_code=payment_method_code,
            client_ip=client_ip,
            user_agent=user_agent,
            created_at=utcnow(),
            expired_at=utcnow() + timedelta(hours=expiry),
        )

        session.add(transaction)
        await session.commit()
        await session.refresh(transaction)

        logger.info(
            "payment.transaction_created",
            order_id=transaction.order_id,
            amount=total_amount,
            user=username,
            provider=provider.value,
        )

        return transaction

    async def get_transaction_by_uid(
        self,
        session: AsyncSession,
        transaction_uid: uuid.UUID,
    ) -> PaymentTransaction | None:
        """Get transaction by public UID (safe for external use)."""
        stmt = select(PaymentTransaction).where(
            PaymentTransaction.transaction_uid == transaction_uid,
        )
        result = await session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_transaction_by_order_id(
        self,
        session: AsyncSession,
        order_id: str,
    ) -> PaymentTransaction | None:
        """Get transaction by order ID."""
        stmt = select(PaymentTransaction).where(PaymentTransaction.order_id == order_id)
        result = await session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_transaction_by_external_id(
        self,
        session: AsyncSession,
        external_id: str,
    ) -> PaymentTransaction | None:
        """Get transaction by gateway external ID."""
        stmt = select(PaymentTransaction).where(
            PaymentTransaction.external_id == external_id,
        )
        result = await session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_user_transactions(
        self,
        session: AsyncSession,
        username: str,
        *,
        limit: int = 50,
        offset: int = 0,
        status: PaymentStatus | None = None,
    ) -> list[PaymentTransaction]:
        """Get transaction history for a user."""
        stmt = (
            select(PaymentTransaction)
            .where(PaymentTransaction.username == username)
            .order_by(PaymentTransaction.created_at.desc())
        )

        if status:
            stmt = stmt.where(PaymentTransaction.status == status)

        stmt = stmt.offset(offset).limit(limit)

        result = await session.execute(stmt)
        return list(result.scalars().all())

    # ==========================================================================
    # PAYMENT PROCESSING
    # ==========================================================================

    async def mark_as_paid(
        self,
        session: AsyncSession,
        transaction_id: int,
        *,
        external_id: str | None = None,
        payment_channel: str | None = None,
        gateway_response: dict[str, Any] | None = None,
    ) -> PaymentTransaction | None:
        """
        Mark a transaction as paid (called by gateway callback or admin).

        Uses optimistic locking to prevent double processing.
        """
        transaction = await session.get(PaymentTransaction, transaction_id)
        if not transaction:
            return None

        # Check if already processed
        if transaction.status != PaymentStatus.PENDING:
            logger.warning(
                "payment.already_processed",
                order_id=transaction.order_id,
                current_status=transaction.status.value,
            )
            return transaction

        # Check if expired
        if transaction.expired_at and transaction.expired_at < utcnow():
            transaction.status = PaymentStatus.EXPIRED
            session.add(transaction)
            await session.commit()
            return transaction

        # Update status
        transaction.status = PaymentStatus.PAID
        transaction.paid_at = utcnow()
        transaction.version += 1  # Optimistic lock increment

        if external_id:
            transaction.external_id = external_id
        if payment_channel:
            transaction.payment_channel = payment_channel
        if gateway_response:
            transaction.gateway_response = gateway_response

        session.add(transaction)
        await session.commit()
        await session.refresh(transaction)

        logger.info(
            "payment.transaction_paid",
            order_id=transaction.order_id,
            amount=transaction.total_amount,
        )

        return transaction

    async def mark_as_failed(
        self,
        session: AsyncSession,
        transaction_id: int,
        *,
        gateway_response: dict[str, Any] | None = None,
    ) -> PaymentTransaction | None:
        """Mark a transaction as failed."""
        transaction = await session.get(PaymentTransaction, transaction_id)
        if not transaction:
            return None

        if transaction.status != PaymentStatus.PENDING:
            return transaction

        transaction.status = PaymentStatus.FAILED
        transaction.version += 1
        if gateway_response:
            transaction.gateway_response = gateway_response

        session.add(transaction)
        await session.commit()

        logger.info("payment.transaction_failed", order_id=transaction.order_id)
        return transaction

    async def cancel_transaction(
        self,
        session: AsyncSession,
        transaction_id: int,
        *,
        cancelled_by: str | None = None,
    ) -> PaymentTransaction | None:
        """Cancel a pending transaction."""
        transaction = await session.get(PaymentTransaction, transaction_id)
        if not transaction:
            return None

        if transaction.status != PaymentStatus.PENDING:
            msg = f"Cannot cancel transaction with status {transaction.status.value}"
            raise ValueError(
                msg,
            )

        transaction.status = PaymentStatus.CANCELLED
        transaction.version += 1
        transaction.gateway_response["cancelled_by"] = cancelled_by
        transaction.gateway_response["cancelled_at"] = utcnow().isoformat()

        session.add(transaction)
        await session.commit()

        logger.info(
            "payment.transaction_cancelled",
            order_id=transaction.order_id,
            by=cancelled_by,
        )

        return transaction

    async def process_expired_transactions(
        self,
        session: AsyncSession,
        batch_size: int = 100,
    ) -> int:
        """Mark expired pending transactions as expired (scheduled job)."""
        stmt = (
            select(PaymentTransaction)
            .where(
                PaymentTransaction.status == PaymentStatus.PENDING,
                PaymentTransaction.expired_at < utcnow(),
            )
            .limit(batch_size)
        )

        result = await session.execute(stmt)
        transactions = list(result.scalars().all())

        count = 0
        for trx in transactions:
            trx.status = PaymentStatus.EXPIRED
            trx.version += 1
            session.add(trx)
            count += 1

        if count > 0:
            await session.commit()
            logger.info("payment.expired_processed", count=count)

        return count

    # ==========================================================================
    # REPORTING
    # ==========================================================================

    async def get_daily_summary(
        self,
        session: AsyncSession,
        date: datetime | None = None,
    ) -> dict[str, Any]:
        """Get daily transaction summary for reporting."""
        target_date = (date or utcnow()).date()
        start = datetime.combine(target_date, datetime.min.time(), tzinfo=UTC)
        end = start + timedelta(days=1)

        # Total transactions
        total_stmt = select(func.count(PaymentTransaction.id)).where(
            PaymentTransaction.created_at >= start,
            PaymentTransaction.created_at < end,
        )

        # Paid transactions
        paid_stmt = select(
            func.count(PaymentTransaction.id),
            func.coalesce(func.sum(PaymentTransaction.total_amount), 0),
        ).where(
            PaymentTransaction.paid_at >= start,
            PaymentTransaction.paid_at < end,
            PaymentTransaction.status == PaymentStatus.PAID,
        )

        total_result = await session.execute(total_stmt)
        paid_result = await session.execute(paid_stmt)

        total_count = total_result.scalar() or 0
        paid_row = paid_result.one()

        return {
            "date": target_date.isoformat(),
            "total_transactions": total_count,
            "paid_transactions": paid_row[0] or 0,
            "total_revenue": paid_row[1] or 0,
        }


# Singleton instance
payment_service = PaymentService()
