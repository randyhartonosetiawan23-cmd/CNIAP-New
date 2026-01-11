"""
NAS Factory - Test Data Generation
"""

from app.domains.radius.models import NAS


class NASFactory:
    """Factory for creating NAS test data."""

    @staticmethod
    def create(
        nasname: str = "test-nas-01",
        shortname: str = "TEST-NAS",
        type: str = "other",
        secret: str = "testing123",
        ports: int | None = None,
        community: str | None = None,
        description: str = "Test NAS Device",
    ) -> NAS:
        """Create a NAS record for testing."""
        return NAS(
            nasname=nasname,
            shortname=shortname,
            type=type,
            secret=secret,
            ports=ports,
            community=community,
            description=description,
        )

    @staticmethod
    def create_batch(count: int = 3, prefix: str = "nas") -> list[NAS]:
        """Create multiple NAS devices for batch testing."""
        return [
            NASFactory.create(
                nasname=f"192.168.1.{i}",
                shortname=f"{prefix.upper()}-{i:02d}",
                description=f"Test NAS {i}",
            )
            for i in range(1, count + 1)
        ]
