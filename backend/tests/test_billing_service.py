"""
Billing Service Unit Tests.

Tests for:
- Bandwidth Profile CRUD
- Internet Plan CRUD
- Voucher generation
"""

from __future__ import annotations

import pytest
from app.domains.billing.schemas.billing import VoucherGenerateRequest
from app.domains.billing.services.billing_service import (
    bandwidth_profile_service,
    internet_plan_service,
    voucher_service,
)
from sqlalchemy.ext.asyncio import AsyncSession

# =============================================================================
# BANDWIDTH PROFILE TESTS
# =============================================================================


# Enabled: Session isolation resolved


class TestBandwidthProfileService:
    """Tests for bandwidth profile management."""

    @pytest.mark.asyncio
    async def test_create_bandwidth_profile(
        self,
        db_session: AsyncSession,
        sample_bandwidth_profile_data: dict,
    ) -> None:
        """Test bandwidth profile creation."""
        from app.domains.billing.schemas.billing import BandwidthProfileCreate

        create_data = BandwidthProfileCreate(**sample_bandwidth_profile_data)
        profile = await bandwidth_profile_service.create(db_session, obj_in=create_data)

        assert profile is not None
        assert profile.name == sample_bandwidth_profile_data["name"]
        assert (
            profile.upload_limit_kbps
            == sample_bandwidth_profile_data["upload_limit_kbps"]
        )
        assert (
            profile.download_limit_kbps
            == sample_bandwidth_profile_data["download_limit_kbps"]
        )

    @pytest.mark.asyncio
    async def test_get_bandwidth_profile_by_name(
        self,
        db_session: AsyncSession,
        sample_bandwidth_profile_data: dict,
    ) -> None:
        """Test getting bandwidth profile by name."""
        from app.domains.billing.schemas.billing import BandwidthProfileCreate

        create_data = BandwidthProfileCreate(**sample_bandwidth_profile_data)
        await bandwidth_profile_service.create(db_session, obj_in=create_data)

        found = await bandwidth_profile_service.get_by_name(
            db_session,
            sample_bandwidth_profile_data["name"],
        )

        assert found is not None
        assert found.name == sample_bandwidth_profile_data["name"]


# =============================================================================
# INTERNET PLAN TESTS
# =============================================================================


# Enabled: Session isolation resolved


class TestInternetPlanService:
    """Tests for internet plan management."""

    @pytest.mark.asyncio
    async def test_create_internet_plan(
        self,
        db_session: AsyncSession,
        sample_internet_plan_data: dict,
    ) -> None:
        """Test internet plan creation."""
        from app.domains.billing.schemas.billing import InternetPlanCreate

        create_data = InternetPlanCreate(**sample_internet_plan_data)
        plan = await internet_plan_service.create(db_session, obj_in=create_data)

        assert plan is not None
        assert plan.name == sample_internet_plan_data["name"]
        assert plan.slug == sample_internet_plan_data["slug"]
        assert plan.price == sample_internet_plan_data["price"]

    @pytest.mark.asyncio
    async def test_get_internet_plan_by_slug(
        self,
        db_session: AsyncSession,
        sample_internet_plan_data: dict,
    ) -> None:
        """Test getting internet plan by slug."""
        from app.domains.billing.schemas.billing import InternetPlanCreate

        create_data = InternetPlanCreate(**sample_internet_plan_data)
        await internet_plan_service.create(db_session, obj_in=create_data)

        found = await internet_plan_service.get_by_slug(
            db_session,
            sample_internet_plan_data["slug"],
        )

        assert found is not None
        assert found.slug == sample_internet_plan_data["slug"]


# =============================================================================
# VOUCHER TESTS
# =============================================================================


# Enabled: Session isolation resolved


class TestVoucherService:
    """Tests for voucher generation and management."""

    @pytest.mark.asyncio
    async def test_generate_voucher_code_format(self) -> None:
        """Test voucher code generation format."""
        code = voucher_service._generate_code(
            length=8,
            prefix="TEST",
            use_numbers=True,
            use_uppercase=True,
        )

        assert code.startswith("TEST")
        assert len(code) == 12  # TEST prefix (4) + 8 chars

    @pytest.mark.asyncio
    async def test_generate_voucher_batch(
        self,
        db_session: AsyncSession,
        sample_internet_plan_data: dict,
    ) -> None:
        """Test batch voucher generation."""
        from app.domains.billing.schemas.billing import InternetPlanCreate

        # First create an internet plan
        create_data = InternetPlanCreate(**sample_internet_plan_data)
        plan = await internet_plan_service.create(db_session, obj_in=create_data)

        # Generate vouchers
        request = VoucherGenerateRequest(
            plan_id=plan.id,
            quantity=5,
            code_prefix="TST",
            code_length=6,
        )

        batch = await voucher_service.generate_batch(
            db_session,
            request=request,
            generated_by="test_admin",
        )

        assert batch is not None
        assert batch.quantity == 5

        # Verify vouchers are created with verification
        # Assuming eager loading or refresh happened in service, otherwise we'd need to fetch them
        # If batch.vouchers is empty, we might need await db_session.refresh(batch, ["vouchers"])
        if not batch.vouchers:
            await db_session.refresh(batch, ["vouchers"])

        assert len(batch.vouchers) == 5
        for v in batch.vouchers:
            assert v.code.startswith("TST")

    @pytest.mark.asyncio
    async def test_voucher_code_uniqueness(self) -> None:
        """Test that generated codes are unique."""
        codes = set()
        for _ in range(100):
            code = voucher_service._generate_code(length=8)
            assert code not in codes, "Duplicate code generated"
            codes.add(code)
