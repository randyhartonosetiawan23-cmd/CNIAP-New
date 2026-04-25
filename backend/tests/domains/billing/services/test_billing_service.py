"""
Billing Service Unit Tests.

Tests for:
- Bandwidth Profile CRUD
- Internet Plan CRUD
- Voucher generation
"""

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest
from app.domains.billing.schemas.billing import VoucherGenerateRequest
from app.domains.billing.services.billing_service import (
    bandwidth_profile_service,
    internet_plan_service,
    voucher_service,
)

if TYPE_CHECKING:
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

        await bandwidth_profile_service.get_by_name(
            db_session,
            sample_bandwidth_profile_data["name"],
        )

    @pytest.mark.asyncio
    async def test_remove_profile_success(
        self,
        db_session: AsyncSession,
        sample_bandwidth_profile_data: dict,
    ) -> None:
        """Test successful profile removal."""
        from app.domains.billing.schemas.billing import BandwidthProfileCreate

        create_data = BandwidthProfileCreate(**sample_bandwidth_profile_data)
        profile = await bandwidth_profile_service.create(db_session, obj_in=create_data)

        removed = await bandwidth_profile_service.remove(db_session, id=profile.id)
        assert removed is not None
        assert removed.id == profile.id

    @pytest.mark.asyncio
    async def test_remove_profile_in_use_error(
        self,
        db_session: AsyncSession,
        sample_bandwidth_profile_data: dict,
        sample_internet_plan_data: dict,
    ) -> None:
        """Test error when removing profile in use."""
        from app.domains.billing.schemas.billing import (
            BandwidthProfileCreate,
            InternetPlanCreate,
        )

        # Create Profile
        p_data = BandwidthProfileCreate(**sample_bandwidth_profile_data)
        profile = await bandwidth_profile_service.create(db_session, obj_in=p_data)

        # Create Plan using Profile
        sample_internet_plan_data["bandwidth_profile_id"] = profile.id
        plan_data = InternetPlanCreate(**sample_internet_plan_data)
        await internet_plan_service.create(db_session, obj_in=plan_data)

        # Attempt Remove
        with pytest.raises(ValueError, match="still in use"):
            await bandwidth_profile_service.remove(db_session, id=profile.id)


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

    @pytest.mark.asyncio
    async def test_remove_internet_plan_soft_delete(
        self,
        db_session: AsyncSession,
        sample_internet_plan_data: dict,
    ) -> None:
        """Test soft delete of internet plan."""
        from app.domains.billing.schemas.billing import InternetPlanCreate

        create_data = InternetPlanCreate(**sample_internet_plan_data)
        plan = await internet_plan_service.create(db_session, obj_in=create_data)

        removed = await internet_plan_service.remove(db_session, id=plan.id)
        assert removed is not None
        assert removed.is_deleted is True
        assert removed.is_active is False

    @pytest.mark.asyncio
    async def test_remove_internet_plan_not_found(
        self,
        db_session: AsyncSession,
    ) -> None:
        """Test removing non-existent plan returns None."""
        res = await internet_plan_service.remove(db_session, id=999999)
        assert res is None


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

    @pytest.mark.asyncio
    async def test_generate_batch_plan_not_found(
        self,
        db_session: AsyncSession,
    ) -> None:
        """Test error when plan not found."""
        request = VoucherGenerateRequest(plan_id=999, quantity=1)
        with pytest.raises(ValueError, match="not found"):
            await voucher_service.generate_batch(db_session, request=request)

    @pytest.mark.asyncio
    async def test_voucher_lifecycle(
        self,
        db_session: AsyncSession,
        sample_internet_plan_data: dict,
    ) -> None:
        """Test voucher revocation and reactivation."""
        from app.domains.billing.models.billing import VoucherStatus
        from app.domains.billing.schemas.billing import InternetPlanCreate

        # Setup
        plan = await internet_plan_service.create(
            db_session,
            obj_in=InternetPlanCreate(**sample_internet_plan_data),
        )
        batch = await voucher_service.generate_batch(
            db_session,
            request=VoucherGenerateRequest(
                plan_id=plan.id,
                quantity=1,
                code_prefix="LIFECYCLE",
            ),
            generated_by="admin",
        )
        voucher = batch.vouchers[0]

        # Get by Code
        v_fetched = await voucher_service.get_voucher_by_code(db_session, voucher.code)
        assert v_fetched.id == voucher.id

        # Revoke
        revoked = await voucher_service.revoke_voucher(
            db_session,
            voucher_id=voucher.id,
            reason="Fraud",
            revoked_by="admin",
        )
        assert revoked.status == VoucherStatus.BLOCKED
        assert revoked.extra_data["revoke_reason"] == "Fraud"

        # Revoke again (warns but returns)
        revoked_again = await voucher_service.revoke_voucher(
            db_session,
            voucher_id=voucher.id,
        )
        assert revoked_again.id == voucher.id

        # Reactivate
        reactivated = await voucher_service.reactivate_voucher(
            db_session,
            voucher_id=voucher.id,
            reactivated_by="admin",
        )
        assert reactivated.status == VoucherStatus.GENERATED
        assert "reactivated_at" in reactivated.extra_data

    @pytest.mark.asyncio
    async def test_list_vouchers(
        self,
        db_session: AsyncSession,
        sample_internet_plan_data: dict,
    ) -> None:
        """Test listing vouchers with filters."""
        from app.domains.billing.models.billing import VoucherStatus
        from app.domains.billing.schemas.billing import InternetPlanCreate

        plan = await internet_plan_service.create(
            db_session,
            obj_in=InternetPlanCreate(**sample_internet_plan_data),
        )
        batch = await voucher_service.generate_batch(
            db_session,
            request=VoucherGenerateRequest(plan_id=plan.id, quantity=3),
        )

        # Filter by Batch
        vouchers = await voucher_service.list_vouchers(
            db_session,
            batch_id=batch.id,
        )
        assert len(vouchers) == 3

        # Filter by Plan
        vouchers = await voucher_service.list_vouchers(
            db_session,
            plan_id=plan.id,
        )
        assert len(vouchers) == 3

        # Filter by Status
        vouchers = await voucher_service.list_vouchers(
            db_session,
            status=VoucherStatus.GENERATED,
        )
        assert len(vouchers) >= 3

    @pytest.mark.asyncio
    async def test_reactivate_voucher_not_blocked(
        self,
        db_session: AsyncSession,
        sample_internet_plan_data: dict,
    ) -> None:
        """Test error when reactivating non-blocked voucher."""
        from app.domains.billing.schemas.billing import InternetPlanCreate

        plan = await internet_plan_service.create(
            db_session,
            obj_in=InternetPlanCreate(**sample_internet_plan_data),
        )
        batch = await voucher_service.generate_batch(
            db_session,
            request=VoucherGenerateRequest(plan_id=plan.id, quantity=1),
        )
        voucher = batch.vouchers[0]

        with pytest.raises(ValueError, match="Cannot reactivate"):
            await voucher_service.reactivate_voucher(db_session, voucher_id=voucher.id)

    @pytest.mark.asyncio
    async def test_revoke_reactivate_not_found(self, db_session: AsyncSession) -> None:
        assert (
            await voucher_service.revoke_voucher(db_session, voucher_id=99999) is None
        )
        assert (
            await voucher_service.reactivate_voucher(db_session, voucher_id=99999)
            is None
        )
