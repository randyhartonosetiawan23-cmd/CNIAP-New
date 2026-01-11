"""
RADIUS User Factory - Test Data Generation
"""

from app.domains.radius.models import RadCheck


class RadiusUserFactory:
    """Factory for creating RADIUS user test data."""

    @staticmethod
    def create(
        username: str = "testradius",
        password: str = "testpass123",
        attribute: str = "Cleartext-Password",
        op: str = ":=",
    ) -> RadCheck:
        """Create a RadCheck record for testing."""
        return RadCheck(
            username=username,
            attribute=attribute,
            op=op,
            value=password,
        )

    @staticmethod
    def create_batch(count: int = 5, prefix: str = "user") -> list[RadCheck]:
        """Create multiple RADIUS users for batch testing."""
        return [
            RadiusUserFactory.create(
                username=f"{prefix}_{i:03d}",
                password=f"pass_{i:03d}",
            )
            for i in range(1, count + 1)
        ]
