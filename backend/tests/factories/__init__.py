"""
Test Factories - CNIAP Enterprise

Factory classes for creating test data.
Uses static methods for simple object creation without external dependencies.
"""

from tests.factories.billing_factory import InternetPlanFactory, VoucherFactory
from tests.factories.nas_factory import NASFactory
from tests.factories.radius_factory import RadiusUserFactory
from tests.factories.role_factory import RoleFactory
from tests.factories.user_factory import UserFactory

__all__ = [
    "InternetPlanFactory",
    "NASFactory",
    "RadiusUserFactory",
    "RoleFactory",
    "UserFactory",
    "VoucherFactory",
]
