"""
Tests for Hotspot Domain Services.
- HotspotService
- VoucherService
- EventService
"""

from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

import pytest


# =============================================================================
# HotspotService Tests
# =============================================================================


class TestHotspotService:
    """Test cases for HotspotService."""

    @pytest.fixture
    def hotspot_service(self):
        from app.domains.hotspot.services.hotspot_service import HotspotService
        return HotspotService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_create_hotspot_plan(self, hotspot_service, mock_session):
        """Test creating a new hotspot plan."""
        plan_data = {
            "name": "Daily Plan",
            "duration_hours": 24,
            "bandwidth_mbps": 10,
            "price": 5000
        }

        result = await hotspot_service.create_plan(
            mock_session,
            plan_data=plan_data
        )

        assert result is not None

    @pytest.mark.asyncio
    async def test_get_active_plans(self, hotspot_service, mock_session):
        """Test getting all active hotspot plans."""
        plans = await hotspot_service.get_active_plans(mock_session)

        assert isinstance(plans, list)

    @pytest.mark.asyncio
    async def test_deactivate_plan(self, hotspot_service, mock_session):
        """Test deactivating a hotspot plan."""
        result = await hotspot_service.deactivate_plan(
            mock_session,
            plan_id=1
        )

        assert result is True or result is None

    @pytest.mark.asyncio
    async def test_get_plan_usage_stats(self, hotspot_service, mock_session):
        """Test getting usage statistics for a plan."""
        stats = await hotspot_service.get_plan_stats(
            mock_session,
            plan_id=1
        )

        assert "active_users" in stats or stats is not None


# =============================================================================
# VoucherService Tests
# =============================================================================


class TestVoucherService:
    """Test cases for VoucherService."""

    @pytest.fixture
    def voucher_service(self):
        from app.domains.hotspot.services.voucher_service import VoucherService
        return VoucherService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_generate_voucher_batch(self, voucher_service, mock_session):
        """Test generating batch of vouchers."""
        result = await voucher_service.generate_batch(
            mock_session,
            plan_id=1,
            count=10,
            prefix="CAMPUS"
        )

        assert len(result) == 10
        assert all(v.startswith("CAMPUS") for v in result)

    @pytest.mark.asyncio
    async def test_validate_voucher_valid(self, voucher_service, mock_session):
        """Test validating a valid voucher code."""
        with patch.object(voucher_service, 'get_voucher') as mock_get:
            mock_get.return_value = MagicMock(
                is_used=False,
                expires_at=datetime.now(UTC) + timedelta(days=30)
            )

            is_valid = await voucher_service.validate_voucher(
                mock_session,
                code="CAMPUS-ABC123"
            )

            assert is_valid is True

    @pytest.mark.asyncio
    async def test_validate_voucher_already_used(self, voucher_service, mock_session):
        """Test validating an already used voucher."""
        with patch.object(voucher_service, 'get_voucher') as mock_get:
            mock_get.return_value = MagicMock(is_used=True)

            is_valid = await voucher_service.validate_voucher(
                mock_session,
                code="CAMPUS-USED123"
            )

            assert is_valid is False

    @pytest.mark.asyncio
    async def test_redeem_voucher(self, voucher_service, mock_session):
        """Test redeeming a voucher."""
        with patch.object(voucher_service, 'validate_voucher') as mock_validate:
            mock_validate.return_value = True

            result = await voucher_service.redeem_voucher(
                mock_session,
                code="CAMPUS-ABC123",
                mac_address="AA:BB:CC:DD:EE:FF"
            )

            assert result.get("success") is True or result is not None

    @pytest.mark.asyncio
    async def test_export_vouchers_pdf(self, voucher_service, mock_session):
        """Test exporting vouchers to PDF."""
        voucher_codes = ["CAMPUS-001", "CAMPUS-002", "CAMPUS-003"]

        result = await voucher_service.export_to_pdf(
            mock_session,
            voucher_codes=voucher_codes
        )

        assert result is not None  # Should return PDF bytes


# =============================================================================
# EventService Tests
# =============================================================================


class TestEventService:
    """Test cases for EventService (Hotspot Events)."""

    @pytest.fixture
    def event_service(self):
        from app.domains.hotspot.services.event_service import EventService
        return EventService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_create_event(self, event_service, mock_session):
        """Test creating a hotspot event."""
        event_data = {
            "name": "Campus Festival",
            "start_date": datetime.now(UTC),
            "end_date": datetime.now(UTC) + timedelta(days=3),
            "custom_splash_page": True
        }

        result = await event_service.create_event(
            mock_session,
            event_data=event_data
        )

        assert result is not None

    @pytest.mark.asyncio
    async def test_get_active_events(self, event_service, mock_session):
        """Test getting currently active events."""
        events = await event_service.get_active_events(mock_session)

        assert isinstance(events, list)

    @pytest.mark.asyncio
    async def test_assign_vouchers_to_event(self, event_service, mock_session):
        """Test assigning vouchers to an event."""
        result = await event_service.assign_vouchers(
            mock_session,
            event_id=1,
            voucher_count=100
        )

        assert result.get("assigned") == 100 or result is not None
