"""
Billing Factory - Test Data Generation
"""

import secrets

from app.domains.billing.models.billing import (
    InternetPlan,
    PlanType,
    Voucher,
    VoucherStatus,
)


class VoucherFactory:
    """Factory for creating Voucher test data."""

    @staticmethod
    def create(
        code: str | None = None,
        pin: str | None = None,
        plan_id: int = 1,
        status: VoucherStatus = VoucherStatus.UNUSED,
    ) -> Voucher:
        """Create a Voucher record for testing."""
        return Voucher(
            code=code or secrets.token_hex(4).upper(),
            pin=pin or secrets.token_hex(2).upper(),
            plan_id=plan_id,
            status=status,
        )

    @staticmethod
    def create_batch(
        quantity: int = 10,
        plan_id: int = 1,
        prefix: str = "TEST",
    ) -> list[Voucher]:
        """Create multiple vouchers for batch testing."""
        return [
            VoucherFactory.create(
                code=f"{prefix}{i:04d}",
                pin=f"{i:04d}",
                plan_id=plan_id,
            )
            for i in range(1, quantity + 1)
        ]


class InternetPlanFactory:
    """Factory for creating InternetPlan test data."""

    @staticmethod
    def create(
        name: str = "Test Plan",
        slug: str = "test-plan",
        price: float = 10000.00,
        validity_days: int = 30,
        plan_type: PlanType = PlanType.PREPAID_QUOTA,
        is_active: bool = True,
    ) -> InternetPlan:
        """Create an InternetPlan record for testing."""
        return InternetPlan(
            name=name,
            slug=slug,
            price=price,
            validity_days=validity_days,
            type=plan_type,
            is_active=is_active,
        )
