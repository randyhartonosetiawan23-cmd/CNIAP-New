"""
Role Factory - Test Data Generation
"""

import uuid

from app.domains.identity.models.role_model import Role


class RoleFactory:
    """Factory for creating Role test data."""

    @staticmethod
    def create(
        name: str = "Test Role",
        slug: str = "test_role",
        description: str = "A role for testing",
        permissions: list[str] | None = None,
        is_system_role: bool = False,
        is_privileged: bool = False,
    ) -> Role:
        """Create a Role record for testing."""
        return Role(
            public_id=uuid.uuid4(),
            name=name,
            slug=slug,
            description=description,
            permissions=permissions or ["device:read"],
            is_system_role=is_system_role,
            is_privileged=is_privileged,
        )

    @staticmethod
    def create_admin_role() -> Role:
        """Create a privileged admin role for testing."""
        return RoleFactory.create(
            name="Admin",
            slug="admin",
            description="Administrator role",
            permissions=["*"],
            is_privileged=True,
        )

    @staticmethod
    def create_viewer_role() -> Role:
        """Create a read-only viewer role for testing."""
        return RoleFactory.create(
            name="Viewer",
            slug="viewer",
            description="Read-only access",
            permissions=["device:read", "telemetry:read"],
            is_privileged=False,
        )
