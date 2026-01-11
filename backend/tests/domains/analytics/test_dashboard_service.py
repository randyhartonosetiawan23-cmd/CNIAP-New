# ==============================================================================
# Tests: Dashboard Service - Campus NMS vNext
# ==============================================================================
# Purpose: Comprehensive CRUD and edge case tests for DashboardService
# Coverage: Create, Read, Update, Delete, Default handling, Soft delete
# Security: Authorization boundary checks
# ==============================================================================

import pytest
import pytest_asyncio
from app.domains.analytics.models.dashboard_model import DashboardConfig
from app.domains.analytics.services.dashboard_service import DashboardService
from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# Fixtures
# ==============================================================================


@pytest_asyncio.fixture
async def dashboard_service() -> DashboardService:
    """Fixture: DashboardService instance."""
    return DashboardService()


@pytest_asyncio.fixture
async def sample_dashboard(
    db_session: AsyncSession,
    dashboard_service: DashboardService,
    superuser,  # Need user for FK
) -> DashboardConfig:
    """Fixture: Create a sample dashboard for testing."""
    return await dashboard_service.create_dashboard(
        session=db_session,
        user_id=superuser.id,
        name="Test Dashboard",
        description="Test description",
        is_default=False,
    )


# ==============================================================================
# CREATE Tests
# ==============================================================================


class TestDashboardCreate:
    """Test suite for dashboard creation."""

    @pytest.mark.asyncio
    async def test_create_dashboard_success(
        self,
        db_session: AsyncSession,
        dashboard_service: DashboardService,
        superuser,
    ) -> None:
        """Test: Create dashboard with valid data."""
        dashboard = await dashboard_service.create_dashboard(
            session=db_session,
            user_id=superuser.id,
            name="My Dashboard",
            description="A test dashboard",
        )

        assert dashboard is not None
        assert dashboard.id is not None
        assert dashboard.name == "My Dashboard"
        assert dashboard.description == "A test dashboard"
        assert dashboard.user_id == superuser.id
        assert dashboard.is_default is False
        assert dashboard.is_deleted is False
        assert dashboard.version == 1
        assert len(dashboard.widgets) > 0  # Default widgets assigned

    @pytest.mark.asyncio
    async def test_create_dashboard_with_custom_widgets(
        self,
        db_session: AsyncSession,
        dashboard_service: DashboardService,
        superuser,
    ) -> None:
        """Test: Create dashboard with custom widget configuration."""
        custom_widgets = [
            {
                "id": "custom-1",
                "type": "stat_widget",
                "title": "Custom Widget",
                "x": 0,
                "y": 0,
                "w": 4,
                "h": 2,
                "config": {"metric": "custom_metric"},
            }
        ]

        dashboard = await dashboard_service.create_dashboard(
            session=db_session,
            user_id=superuser.id,
            name="Custom Dashboard",
            widgets=custom_widgets,
        )

        assert dashboard.widgets == custom_widgets

    @pytest.mark.asyncio
    async def test_create_dashboard_as_default(
        self,
        db_session: AsyncSession,
        dashboard_service: DashboardService,
        superuser,
    ) -> None:
        """Test: Creating default dashboard unsets previous defaults."""
        # Create first default dashboard
        first = await dashboard_service.create_dashboard(
            session=db_session,
            user_id=superuser.id,
            name="First Default",
            is_default=True,
        )
        assert first.is_default is True

        # Create second default dashboard for same user
        second = await dashboard_service.create_dashboard(
            session=db_session,
            user_id=superuser.id,
            name="Second Default",
            is_default=True,
        )

        # Refresh first dashboard
        await db_session.refresh(first)

        assert second.is_default is True
        assert first.is_default is False  # Should be unset

    @pytest.mark.asyncio
    async def test_create_dashboard_empty_name(
        self,
        db_session: AsyncSession,
        dashboard_service: DashboardService,
        superuser,
    ) -> None:
        """Test: Create dashboard with empty name (should technically work, validation at API level)."""
        dashboard = await dashboard_service.create_dashboard(
            session=db_session,
            user_id=superuser.id,
            name="",
        )
        assert dashboard.name == ""


# ==============================================================================
# READ Tests
# ==============================================================================


class TestDashboardRead:
    """Test suite for dashboard retrieval operations."""

    @pytest.mark.asyncio
    async def test_get_dashboard_by_id(
        self,
        db_session: AsyncSession,
        dashboard_service: DashboardService,
        sample_dashboard: DashboardConfig,
    ) -> None:
        """Test: Get dashboard by ID."""
        result = await dashboard_service.get_dashboard(
            session=db_session,
            dashboard_id=sample_dashboard.id,
        )

        assert result is not None
        assert result.id == sample_dashboard.id
        assert result.name == sample_dashboard.name

    @pytest.mark.asyncio
    async def test_get_dashboard_with_user_filter(
        self,
        db_session: AsyncSession,
        dashboard_service: DashboardService,
        sample_dashboard: DashboardConfig,
        superuser,
    ) -> None:
        """Test: Get dashboard with user_id filter for authorization."""
        # Correct user
        result = await dashboard_service.get_dashboard(
            session=db_session,
            dashboard_id=sample_dashboard.id,
            user_id=superuser.id,
        )
        assert result is not None

        # Wrong user - should return None
        result_wrong = await dashboard_service.get_dashboard(
            session=db_session,
            dashboard_id=sample_dashboard.id,
            user_id=999,
        )
        assert result_wrong is None

    @pytest.mark.asyncio
    async def test_get_dashboard_nonexistent(
        self,
        db_session: AsyncSession,
        dashboard_service: DashboardService,
    ) -> None:
        """Test: Get nonexistent dashboard returns None."""
        result = await dashboard_service.get_dashboard(
            session=db_session,
            dashboard_id=99999,
        )
        assert result is None

    @pytest.mark.asyncio
    async def test_get_user_dashboards_list(
        self,
        db_session: AsyncSession,
        dashboard_service: DashboardService,
        superuser,
    ) -> None:
        """Test: Get all dashboards for a user."""
        # Create multiple dashboards
        await dashboard_service.create_dashboard(
            session=db_session, user_id=superuser.id, name="Dashboard A"
        )
        await dashboard_service.create_dashboard(
            session=db_session, user_id=superuser.id, name="Dashboard B"
        )
        # Create dashboard for other user (need another user fixture, or just use hardcoded if constraint allows, but constraint WON'T allow.
        # So we skip creating 'other user' dashboard for now, or just test current user count)
        # Assuming we just test listing for current user.

        # Get dashboards for superuser
        dashboards = await dashboard_service.get_user_dashboards(
            session=db_session, user_id=superuser.id
        )

        assert len(dashboards) == 2
        assert all(d.user_id == superuser.id for d in dashboards)

    @pytest.mark.asyncio
    async def test_get_default_dashboard(
        self,
        db_session: AsyncSession,
        dashboard_service: DashboardService,
        superuser,
    ) -> None:
        """Test: Get user's default dashboard."""
        # Create non-default first
        await dashboard_service.create_dashboard(
            session=db_session, user_id=superuser.id, name="Not Default"
        )
        # Create default
        default = await dashboard_service.create_dashboard(
            session=db_session,
            user_id=superuser.id,
            name="Default One",
            is_default=True,
        )

        result = await dashboard_service.get_default_dashboard(
            session=db_session, user_id=superuser.id
        )

        assert result is not None
        assert result.id == default.id
        assert result.is_default is True


# ==============================================================================
# UPDATE Tests
# ==============================================================================


class TestDashboardUpdate:
    """Test suite for dashboard update operations."""

    @pytest.mark.asyncio
    async def test_update_dashboard_name(
        self,
        db_session: AsyncSession,
        dashboard_service: DashboardService,
        sample_dashboard: DashboardConfig,
    ) -> None:
        """Test: Update dashboard name."""
        result = await dashboard_service.update_dashboard(
            session=db_session,
            dashboard_id=sample_dashboard.id,
            user_id=sample_dashboard.user_id,
            name="Updated Name",
        )

        assert result is not None
        assert result.name == "Updated Name"
        assert result.version == 2  # Version incremented

    @pytest.mark.asyncio
    async def test_update_dashboard_widgets(
        self,
        db_session: AsyncSession,
        dashboard_service: DashboardService,
        sample_dashboard: DashboardConfig,
    ) -> None:
        """Test: Update dashboard widgets."""
        new_widgets = [{"id": "new-widget", "type": "stat_widget", "title": "New"}]

        result = await dashboard_service.update_dashboard(
            session=db_session,
            dashboard_id=sample_dashboard.id,
            user_id=sample_dashboard.user_id,
            widgets=new_widgets,
        )

        assert result is not None
        assert result.widgets == new_widgets

    @pytest.mark.asyncio
    async def test_update_dashboard_set_default(
        self,
        db_session: AsyncSession,
        dashboard_service: DashboardService,
        superuser,
    ) -> None:
        """Test: Setting dashboard as default unsets others."""
        first = await dashboard_service.create_dashboard(
            session=db_session, user_id=superuser.id, name="First", is_default=True
        )
        second = await dashboard_service.create_dashboard(
            session=db_session, user_id=superuser.id, name="Second", is_default=False
        )

        # Update second to be default
        await dashboard_service.update_dashboard(
            session=db_session,
            dashboard_id=second.id,
            user_id=superuser.id,
            is_default=True,
        )

        await db_session.refresh(first)
        await db_session.refresh(second)

        assert second.is_default is True
        assert first.is_default is False

    @pytest.mark.asyncio
    async def test_update_dashboard_wrong_user(
        self,
        db_session: AsyncSession,
        dashboard_service: DashboardService,
        sample_dashboard: DashboardConfig,
    ) -> None:
        """Test: Cannot update dashboard with wrong user_id."""
        result = await dashboard_service.update_dashboard(
            session=db_session,
            dashboard_id=sample_dashboard.id,
            user_id=999,  # Wrong user
            name="Hacked Name",
        )

        assert result is None

    @pytest.mark.asyncio
    async def test_update_nonexistent_dashboard(
        self,
        db_session: AsyncSession,
        dashboard_service: DashboardService,
        superuser,
    ) -> None:
        """Test: Update nonexistent dashboard returns None."""
        result = await dashboard_service.update_dashboard(
            session=db_session,
            dashboard_id=99999,
            user_id=superuser.id,
            name="Ghost",
        )

        assert result is None


# ==============================================================================
# DELETE Tests
# ==============================================================================


class TestDashboardDelete:
    """Test suite for dashboard deletion operations."""

    @pytest.mark.asyncio
    async def test_delete_dashboard_soft(
        self,
        db_session: AsyncSession,
        dashboard_service: DashboardService,
        sample_dashboard: DashboardConfig,
    ) -> None:
        """Test: Soft delete marks is_deleted=True."""
        result = await dashboard_service.delete_dashboard(
            session=db_session,
            dashboard_id=sample_dashboard.id,
            user_id=sample_dashboard.user_id,
        )

        assert result is True

        # Refresh and check
        await db_session.refresh(sample_dashboard)
        assert sample_dashboard.is_deleted is True

    @pytest.mark.asyncio
    async def test_delete_dashboard_hides_from_list(
        self,
        db_session: AsyncSession,
        dashboard_service: DashboardService,
        sample_dashboard: DashboardConfig,
        superuser,
    ) -> None:
        """Test: Deleted dashboards don't appear in user's list."""
        # Delete
        await dashboard_service.delete_dashboard(
            session=db_session,
            dashboard_id=sample_dashboard.id,
            user_id=sample_dashboard.user_id,
        )

        # List should be empty
        dashboards = await dashboard_service.get_user_dashboards(
            session=db_session, user_id=superuser.id
        )
        # sample_dashboard.id might still be in object, but listing for superuser should exclude it
        assert sample_dashboard.id not in [d.id for d in dashboards]

    @pytest.mark.asyncio
    async def test_delete_dashboard_wrong_user(
        self,
        db_session: AsyncSession,
        dashboard_service: DashboardService,
        sample_dashboard: DashboardConfig,
    ) -> None:
        """Test: Cannot delete dashboard with wrong user_id."""
        result = await dashboard_service.delete_dashboard(
            session=db_session,
            dashboard_id=sample_dashboard.id,
            user_id=999,  # Wrong user
        )

        assert result is False

    @pytest.mark.asyncio
    async def test_delete_nonexistent_dashboard(
        self,
        db_session: AsyncSession,
        dashboard_service: DashboardService,
        superuser,
    ) -> None:
        """Test: Delete nonexistent dashboard returns False."""
        result = await dashboard_service.delete_dashboard(
            session=db_session,
            dashboard_id=99999,
            user_id=superuser.id,
        )

        assert result is False


# ==============================================================================
# UTILITY Tests
# ==============================================================================


class TestDashboardUtilities:
    """Test suite for dashboard utility methods."""

    @pytest.mark.asyncio
    async def test_get_available_widgets(
        self,
        dashboard_service: DashboardService,
    ) -> None:
        """Test: Get list of available widget types."""
        widgets = dashboard_service.get_available_widgets()

        assert widgets is not None
        assert isinstance(widgets, dict)
        assert len(widgets) > 0

    @pytest.mark.asyncio
    async def test_get_security_summary(
        self,
        db_session: AsyncSession,
        dashboard_service: DashboardService,
    ) -> None:
        """Test: Get security summary for dashboard."""
        summary = await dashboard_service.get_security_summary(db_session)

        assert "auth_failures_24h" in summary
        assert "failure_rate_percent" in summary
        assert "rogue_ap_count" in summary
        assert "compliance_score" in summary
        assert "threat_level" in summary
        assert summary["threat_level"] in ["LOW", "HIGH"]
