
import secrets
import string
from datetime import UTC, datetime
from typing import TYPE_CHECKING

from sqlalchemy import func
from sqlalchemy.exc import SQLAlchemyError as SAError
from sqlmodel import select
from structlog import get_logger

from app.domains.billing.models.billing import (
    BandwidthProfile,
    InternetPlan,
    Voucher,
    VoucherBatch,
    VoucherStatus,
)
from app.domains.billing.schemas.billing import (
    BandwidthProfileCreate,
    BandwidthProfileUpdate,
    InternetPlanCreate,
    InternetPlanUpdate,
    VoucherGenerateRequest,
)
from app.services.base import CRUDBase

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.billing")


# ==============================================================================
# BANDWIDTH PROFILE SERVICE
# ==============================================================================


class BandwidthProfileService(
    CRUDBase[BandwidthProfile, BandwidthProfileCreate, BandwidthProfileUpdate],
):
    """
    Service for Bandwidth Profile management (QoS).
    """

    async def get_by_name(
        self,
        session: AsyncSession,
        name: str,
    ) -> BandwidthProfile | None:
        stmt = select(BandwidthProfile).where(BandwidthProfile.name == name)
        res = await session.execute(stmt)
        return res.scalars().first()

    async def remove(  # type: ignore[override]
        self,
        session: AsyncSession,
        *,
        id: int,
    ) -> BandwidthProfile | None:
        """
        Safe delete profile.
        Prevent deletion if still used by an InternetPlan.
        """
        # Check usage in InternetPlan
        plan_count = await session.scalar(
            select(func.count())
            .select_from(InternetPlan)
            .where(InternetPlan.bandwidth_profile_id == id),
        )
        if (plan_count or 0) > 0:
            logger.warning(
                "billing.profile.delete.blocked",
                profile_id=id,
                plan_count=plan_count,
            )
            msg = "Profile cannot be deleted because it is still in use by an Internet Plan."
            raise ValueError(
                msg,
            )

        return await super().remove(session, id=id)


# ==============================================================================
# INTERNET PLAN SERVICE
# ==============================================================================


class InternetPlanService(
    CRUDBase[InternetPlan, InternetPlanCreate, InternetPlanUpdate],
):
    """
    Service for Internet Product / Plan management.
    """

    async def get_by_slug(
        self,
        session: AsyncSession,
        slug: str,
    ) -> InternetPlan | None:
        stmt = select(InternetPlan).where(InternetPlan.slug == slug)
        res = await session.execute(stmt)
        return res.scalars().first()

    async def remove(  # type: ignore[override]
        self,
        session: AsyncSession,
        *,
        id: int,
    ) -> InternetPlan | None:
        """
        Soft delete Internet Plan.
        Plan must not be hard-deleted because Voucher references are critical.
        """
        plan = await session.get(InternetPlan, id)
        if not plan:
            return None

        # Check if active vouchers exist (optional, business policy)
        # Here we allow soft-delete anytime, but old vouchers remain valid.

        plan.is_deleted = True
        plan.is_active = False  # Automatically deactivate
        session.add(plan)
        await session.commit()
        await session.refresh(plan)

        logger.info("billing.plan.soft_delete", plan_id=id, name=plan.name)
        return plan


# ==============================================================================
# VOUCHER SERVICE
# ==============================================================================


class VoucherService:
    """
    Service specifically for Voucher Lifecycle.
    Does not use CRUDBase because generation & printing logic is very specific.
    """

    # --------------------------------------------------------------------------
    # GENERATOR HELPERS
    # --------------------------------------------------------------------------
    def _generate_code(
        self,
        length: int = 6,
        prefix: str | None = None,
        use_numbers: bool = True,
        use_uppercase: bool = True,
        use_lowercase: bool = False,
        exclude_ambiguous: bool = True,
    ) -> str:
        """Generate random voucher code string."""
        chars = ""
        if use_numbers:
            chars += string.digits
        if use_uppercase:
            chars += string.ascii_uppercase
        if use_lowercase:
            chars += string.ascii_lowercase

        if exclude_ambiguous:
            # Remove I, l, 1, 0, O
            for bad in "Il10O":
                chars = chars.replace(bad, "")

        if not chars:
            msg = "Character set empty. Check generator configuration."
            raise ValueError(msg)

        random_part = "".join(secrets.choice(chars) for _ in range(length))
        if prefix:
            return f"{prefix}{random_part}"
        return random_part

    # --------------------------------------------------------------------------
    # CORE ACTIONS
    # --------------------------------------------------------------------------

    async def generate_batch(
        self,
        session: AsyncSession,
        *,
        request: VoucherGenerateRequest,
        generated_by: str | None = None,
    ) -> VoucherBatch:
        """
        Generate vouchers in batch.
        """
        # 1. Validate Plan
        plan = await session.get(InternetPlan, request.plan_id)
        if not plan:
            msg = f"Internet Plan ID {request.plan_id} not found."
            raise ValueError(msg)

        # 2. Create Batch Record
        batch_code = (
            f"B{datetime.now(UTC).strftime('%y%m%d%H%M%S')}"  # Simple unique batch code
        )
        batch = VoucherBatch(
            batch_code=batch_code,
            plan_id=plan.id,
            quantity=request.quantity,
            generated_by=generated_by,
            note=request.batch_note,
        )
        session.add(batch)
        await session.flush()  # Get batch ID

        # 3. Generate Codes & Insert Vouchers
        vouchers_to_add: list[Voucher] = []
        existing_codes = (
            set()
        )  # Collision check: real-time DB check implemented at lines 219-229

        # Safety loop limit
        max_attempts = request.quantity * 2
        attempts = 0

        while len(vouchers_to_add) < request.quantity and attempts < max_attempts:
            attempts += 1
            code = self._generate_code(
                length=request.code_length,
                prefix=request.code_prefix,
                use_numbers=request.use_numbers,
                use_uppercase=request.use_uppercase,
                use_lowercase=request.use_lowercase,
                exclude_ambiguous=request.exclude_ambiguous,
            )

            if code in existing_codes:
                continue

            # [IMPLEMENTED] Real-time DB Collision Check
            # Check if this specific code exists in DB before adding to batch
            stmt = select(Voucher.id).where(Voucher.code == code).limit(1)
            result = await session.execute(stmt)
            if result.first():
                logger.warning(
                    "billing.voucher.collision_detected",
                    code=code,
                    attempt=attempts,
                )
                continue

            # Generate PIN if needed (e.g. 4 digit number)
            pin = "".join(secrets.choice(string.digits) for _ in range(4))

            voucher = Voucher(
                code=code,
                pin=pin,
                plan_id=plan.id,
                batch_id=batch.id,
                status=VoucherStatus.GENERATED,
                created_by=generated_by,
            )
            vouchers_to_add.append(voucher)
            existing_codes.add(code)

        if len(vouchers_to_add) < request.quantity:
            msg = "Failed to generate vouchers: Too many code collisions."
            raise RuntimeError(msg)

        session.add_all(vouchers_to_add)

        try:
            await session.commit()
            await session.refresh(batch)
            logger.info(
                "billing.voucher.generate_batch.success",
                batch_id=batch.id,
                quantity=request.quantity,
                plan_id=plan.id,
            )
            return batch
        except SAError as e:
            await session.rollback()
            logger.exception("billing.voucher.generate_batch.db_error", error=str(e))
            msg = "Failed to save voucher batch to database."
            raise RuntimeError(msg) from e

    async def get_voucher_by_code(
        self,
        session: AsyncSession,
        code: str,
    ) -> Voucher | None:
        stmt = select(Voucher).where(Voucher.code == code)
        res = await session.execute(stmt)
        return res.scalars().first()

    async def get_voucher_by_id(
        self,
        session: AsyncSession,
        voucher_id: int,
    ) -> Voucher | None:
        """Get voucher by ID."""
        return await session.get(Voucher, voucher_id)

    async def revoke_voucher(
        self,
        session: AsyncSession,
        *,
        voucher_id: int,
        reason: str | None = None,
        revoked_by: str | None = None,
    ) -> Voucher | None:
        """
        Revoke/block a voucher.

        Args:
            voucher_id: Voucher ID to revoke
            reason: Optional reason for revocation
            revoked_by: Admin username

        Returns:
            Updated Voucher or None if not found
        """
        voucher = await session.get(Voucher, voucher_id)
        if not voucher:
            return None

        if voucher.status == VoucherStatus.BLOCKED:
            logger.warning("billing.voucher.already_blocked", voucher_id=voucher_id)
            return voucher

        old_status = voucher.status
        voucher.status = VoucherStatus.BLOCKED
        voucher.updated_by = revoked_by

        # Store revocation info in extra_data
        extra = dict(voucher.extra_data)
        extra["revoked_at"] = datetime.now(UTC).isoformat()
        extra["revoked_by"] = revoked_by
        extra["revoke_reason"] = reason
        extra["previous_status"] = old_status.value
        voucher.extra_data = extra

        session.add(voucher)
        await session.commit()
        await session.refresh(voucher)

        logger.info(
            "billing.voucher.revoked",
            voucher_id=voucher_id,
            code=voucher.code,
            by=revoked_by,
            reason=reason,
        )

        return voucher

    async def reactivate_voucher(
        self,
        session: AsyncSession,
        *,
        voucher_id: int,
        reactivated_by: str | None = None,
    ) -> Voucher | None:
        """
        Reactivate a blocked voucher.

        Returns:
            Updated Voucher or None if not found
        """
        voucher = await session.get(Voucher, voucher_id)
        if not voucher:
            return None

        if voucher.status != VoucherStatus.BLOCKED:
            msg = f"Cannot reactivate voucher with status {voucher.status.value}"
            raise ValueError(
                msg,
            )

        # Restore previous status or set to GENERATED
        previous = voucher.extra_data.get(
            "previous_status",
            VoucherStatus.GENERATED.value,
        )
        voucher.status = VoucherStatus(previous)
        voucher.updated_by = reactivated_by

        # Update extra_data
        extra = dict(voucher.extra_data)
        extra["reactivated_at"] = datetime.now(UTC).isoformat()
        extra["reactivated_by"] = reactivated_by
        voucher.extra_data = extra

        session.add(voucher)
        await session.commit()
        await session.refresh(voucher)

        logger.info(
            "billing.voucher.reactivated",
            voucher_id=voucher_id,
            code=voucher.code,
            by=reactivated_by,
        )

        return voucher

    async def list_vouchers(
        self,
        session: AsyncSession,
        *,
        batch_id: int | None = None,
        status: VoucherStatus | None = None,
        plan_id: int | None = None,
        limit: int = 100,
        offset: int = 0,
    ) -> list[Voucher]:
        """
        List vouchers with optional filters.
        """
        stmt = select(Voucher)

        if batch_id:
            stmt = stmt.where(Voucher.batch_id == batch_id)
        if status:
            stmt = stmt.where(Voucher.status == status)
        if plan_id:
            stmt = stmt.where(Voucher.plan_id == plan_id)

        stmt = stmt.order_by(Voucher.created_at.desc()).offset(offset).limit(limit)
        result = await session.execute(stmt)
        return list(result.scalars().all())


# Singleton Instances
bandwidth_profile_service = BandwidthProfileService(BandwidthProfile)
internet_plan_service = InternetPlanService(InternetPlan)
voucher_service = VoucherService()
