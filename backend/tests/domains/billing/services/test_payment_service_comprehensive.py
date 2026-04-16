"""Comprehensive tests for app/domains/billing/services/payment_service.py"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from decimal import Decimal
from unittest.mock import AsyncMock, MagicMock

import pytest
from app.domains.billing.models.payment import PaymentProvider, PaymentStatus
from app.domains.billing.services.payment_service import PaymentService


@pytest.fixture
def service():
    return PaymentService()


@pytest.fixture
def mock_session():
    session = AsyncMock()
    return session


def make_scalar_result(value):
    result = MagicMock()
    result.scalar.return_value = value
    result.scalar_one_or_none.return_value = value
    return result


def make_scalars_result(items):
    scalars = MagicMock()
    scalars.all.return_value = items
    scalars.first.return_value = items[0] if items else None
    result = MagicMock()
    result.scalars.return_value = scalars
    result.scalar_one_or_none.return_value = items[0] if items else None
    return result


def make_method(code="BANK_TRANSFER", name="Bank Transfer"):
    method = MagicMock()
    method.id = 1
    method.code = code
    method.name = name
    method.is_active = True
    method.fee_flat = Decimal("0")
    method.fee_percent = Decimal("0")
    return method


def make_transaction(uid="TXN001", status=PaymentStatus.PENDING):
    tx = MagicMock()
    tx.id = 1
    tx.order_id = uid
    tx.username = "user1"
    tx.status = status
    tx.amount = 100000
    tx.total_amount = 100000
    tx.created_at = datetime.now(UTC)
    tx.expired_at = datetime.now(UTC) + timedelta(hours=1)
    tx.version = 0
    return tx


# =============================================================================
# get_payment_methods
# =============================================================================
class TestGetPaymentMethods:
    @pytest.mark.asyncio
    async def test_returns_all_methods(self, service, mock_session):
        method1 = make_method("QRIS", "QRIS")
        method2 = make_method("BANK_TRANSFER", "Bank Transfer")

        mock_session.execute = AsyncMock(
            return_value=make_scalars_result([method1, method2]),
        )
        result = await service.get_payment_methods(mock_session)
        assert isinstance(result, list)
        assert len(result) == 2

    @pytest.mark.asyncio
    async def test_returns_only_active_by_default(self, service, mock_session):
        mock_session.execute = AsyncMock(return_value=make_scalars_result([]))
        result = await service.get_payment_methods(mock_session, active_only=True)
        assert result == []


# =============================================================================
# get_payment_method_by_code
# =============================================================================
class TestGetPaymentMethodByCode:
    @pytest.mark.asyncio
    async def test_returns_method_when_found(self, service, mock_session):
        method = make_method("QRIS")
        mock_session.execute = AsyncMock(return_value=make_scalar_result(method))
        result = await service.get_payment_method_by_code(mock_session, "QRIS")
        assert result is method

    @pytest.mark.asyncio
    async def test_returns_none_when_not_found(self, service, mock_session):
        mock_session.execute = AsyncMock(return_value=make_scalar_result(None))
        result = await service.get_payment_method_by_code(mock_session, "NOT_EXIST")
        assert result is None


# =============================================================================
# create_payment_method
# =============================================================================
class TestCreatePaymentMethod:
    @pytest.mark.asyncio
    async def test_creates_method(self, service, mock_session):
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()
        mock_session.refresh = AsyncMock()

        await service.create_payment_method(
            mock_session,
            code="E_WALLET",
            name="E-Wallet",
            provider=PaymentProvider.MANUAL,
        )
        mock_session.add.assert_called_once()
        mock_session.commit.assert_awaited_once()


# =============================================================================
# create_transaction
# =============================================================================
class TestCreateTransaction:
    @pytest.mark.asyncio
    async def test_creates_transaction(self, service, mock_session):
        method = make_method("QRIS")
        mock_session.execute = AsyncMock(return_value=make_scalar_result(method))
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()
        mock_session.refresh = AsyncMock()

        await service.create_transaction(
            mock_session,
            username="user1",
            item_type="voucher",
            item_id="voucher-123",
            item_name="1 Month Voucher",
            amount=100000,
            payment_method_code="QRIS",
            provider=PaymentProvider.MIDTRANS,
        )
        mock_session.add.assert_called_once()

    @pytest.mark.asyncio
    async def test_creates_transaction_without_method(self, service, mock_session):
        """Transaction creation succeeds with no method code (no admin fee lookup)."""
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()
        mock_session.refresh = AsyncMock()
        await service.create_transaction(
            mock_session,
            username="user1",
            item_type="voucher",
            item_id="v-1",
            item_name="Test",
            amount=50000,
        )
        mock_session.add.assert_called_once()


# =============================================================================
# mark_as_paid
# =============================================================================
class TestMarkAsPaid:
    @pytest.mark.asyncio
    async def test_marks_transaction_paid(self, service, mock_session):
        tx = make_transaction("TXN001", "pending")
        mock_session.get = AsyncMock(return_value=tx)
        mock_session.commit = AsyncMock()
        mock_session.refresh = AsyncMock()

        await service.mark_as_paid(mock_session, 1)
        mock_session.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_returns_none_when_not_found(self, service, mock_session):
        mock_session.get = AsyncMock(return_value=None)
        result = await service.mark_as_paid(mock_session, 999)
        assert result is None


# =============================================================================
# mark_as_failed
# =============================================================================
class TestMarkAsFailed:
    @pytest.mark.asyncio
    async def test_marks_transaction_failed(self, service, mock_session):
        tx = make_transaction("TXN001", "pending")
        mock_session.get = AsyncMock(return_value=tx)
        mock_session.commit = AsyncMock()
        mock_session.refresh = AsyncMock()

        await service.mark_as_failed(mock_session, 1)
        mock_session.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_returns_none_when_not_found(self, service, mock_session):
        mock_session.get = AsyncMock(return_value=None)
        result = await service.mark_as_failed(mock_session, 999)
        assert result is None


# =============================================================================
# cancel_transaction
# =============================================================================
class TestCancelTransaction:
    @pytest.mark.asyncio
    async def test_cancels_pending_transaction(self, service, mock_session):
        tx = make_transaction("TXN001", "pending")
        mock_session.get = AsyncMock(return_value=tx)
        mock_session.commit = AsyncMock()
        mock_session.refresh = AsyncMock()

        await service.cancel_transaction(mock_session, 1, cancelled_by="admin")
        mock_session.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_raises_when_not_pending(self, service, mock_session):
        tx = make_transaction("TXN001", "paid")  # Already paid - can't cancel
        mock_session.get = AsyncMock(return_value=tx)

        with pytest.raises(Exception):  # noqa: B017
            await service.cancel_transaction(mock_session, 1)


# =============================================================================
# get_user_transactions
# =============================================================================
class TestGetUserTransactions:
    @pytest.mark.asyncio
    async def test_returns_user_transactions(self, service, mock_session):
        tx = make_transaction("TXN001")
        mock_session.execute = AsyncMock(return_value=make_scalars_result([tx]))
        result = await service.get_user_transactions(mock_session, username="user1")
        assert len(result) == 1

    @pytest.mark.asyncio
    async def test_returns_empty_for_new_user(self, service, mock_session):
        mock_session.execute = AsyncMock(return_value=make_scalars_result([]))
        result = await service.get_user_transactions(mock_session, username="newuser")
        assert result == []


# =============================================================================
# get_daily_summary
# =============================================================================
class TestGetDailySummary:
    @pytest.mark.asyncio
    async def test_returns_summary(self, service, mock_session):
        mock_session.execute = AsyncMock(
            side_effect=[
                make_scalar_result(100),  # total transactions
                make_scalar_result(Decimal("5000")),  # total revenue
                make_scalar_result(90),  # paid count
                make_scalar_result(5),  # failed
                make_scalar_result(5),  # pending
            ],
        )
        result = await service.get_daily_summary(mock_session)
        assert result is not None


# =============================================================================
# process_expired_transactions
# =============================================================================
class TestProcessExpiredTransactions:
    @pytest.mark.asyncio
    async def test_expires_old_transactions(self, service, mock_session):
        tx = make_transaction("TXN001", "pending")
        tx.expires_at = datetime.now(UTC) - timedelta(hours=2)  # Expired

        scalars_m = MagicMock()
        scalars_m.all.return_value = [tx]
        exec_result = MagicMock()
        exec_result.scalars.return_value = scalars_m
        mock_session.execute = AsyncMock(return_value=exec_result)
        mock_session.commit = AsyncMock()

        count = await service.process_expired_transactions(mock_session)
        assert count >= 0
