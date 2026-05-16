# ==============================================================================
# Tests: Dashboard Configuration Model - CNIAP Enterprise v0.9
# ==============================================================================
# Purpose: Test DashboardConfig CRUD, DashboardWidget schema, WIDGET_TYPES
# ==============================================================================


from typing import TYPE_CHECKING

import pytest
import pytest_asyncio
from app.domains.analytics.models.dashboard_model import (
    WIDGET_TYPES,
    DashboardConfig,
    DashboardWidget,
)
from app.domains.identity.models.user_model import AdminRole, AdminUser
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# Fixtures
# ==============================================================================


@pytest_asyncio.fixture
async def dashboard_owner(db_session: AsyncSession) -> AdminUser:
    """Create a user to own dashboards."""
    user = AdminUser(
        username="dashboard_user",
        email="dash@campus.edu",
        full_name="Dashboard User",
        hashed_password="hash123",
        admin_role=AdminRole.NET_OPS,
        is_active=True,
    )
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user)
    return user


# ==============================================================================
# Widget Schema Tests
# ==============================================================================


class TestDashboardWidget:
    """Tests for DashboardWidget schema (non-table model)."""

    def test_create_minimal(self):
        widget = DashboardWidget(
            id="widget-1",
            type="site_traffic_pie",
            title="Traffic by Site",
        )
        assert widget.x == 0
        assert widget.y == 0
        assert widget.w == 4
        assert widget.h == 4
        assert widget.config == {}

    def test_create_full(self):
        widget = DashboardWidget(
            id="widget-2",
            type="traffic_trends",
            title="Bandwidth Over Time",
            x=4,
            y=2,
            w=8,
            h=6,
            config={"time_range": "24h", "site_id": 1},
        )
        assert widget.w == 8
        assert widget.config["time_range"] == "24h"


class TestWidgetTypes:
    """Tests for WIDGET_TYPES constant."""

    def test_widget_types_not_empty(self):
        assert len(WIDGET_TYPES) > 0

    def test_all_types_have_required_keys(self):
        for name, cfg in WIDGET_TYPES.items():
            assert "name" in cfg, f"{name} missing 'name'"
            assert "description" in cfg, f"{name} missing 'description'"
            assert "default_size" in cfg, f"{name} missing 'default_size'"
            assert "w" in cfg["default_size"]
            assert "h" in cfg["default_size"]

    def test_known_widget_types_exist(self):
        expected = ["site_traffic_pie", "traffic_trends", "top_users", "system_health"]
        for t in expected:
            assert t in WIDGET_TYPES


# ==============================================================================
# DashboardConfig Instantiation Tests
# ==============================================================================


class TestDashboardConfigInstantiation:
    """Tests for DashboardConfig model instantiation."""

    def test_defaults(self):
        config = DashboardConfig(user_id=1)
        assert config.name == "My Dashboard"
        assert config.description is None
        assert config.layout == {}
        assert config.widgets == []
        assert config.is_default is False
        assert config.is_shared is False
        assert config.is_deleted is False
        assert config.version == 1

    def test_with_widgets_json(self):
        config = DashboardConfig(
            user_id=1,
            name="Custom Dashboard",
            widgets=[
                {"id": "w1", "type": "top_users", "title": "Top Users"},
                {"id": "w2", "type": "system_health", "title": "Health"},
            ],
            layout={"columns": 12, "rowHeight": 30},
        )
        assert len(config.widgets) == 2
        assert config.layout["columns"] == 12


# ==============================================================================
# CRUD Tests (DB Integration)
# ==============================================================================


class TestDashboardConfigCRUD:
    """Database integration tests for DashboardConfig."""

    @pytest.mark.asyncio
    async def test_create_and_read(
        self,
        db_session: AsyncSession,
        dashboard_owner: AdminUser,
    ):
        config = DashboardConfig(
            user_id=dashboard_owner.id,
            name="Test Dashboard",
            layout={"columns": 12},
            widgets=[{"id": "w1", "type": "stat_widget", "title": "Active Sites"}],
        )
        db_session.add(config)
        await db_session.commit()
        await db_session.refresh(config)

        assert config.id is not None
        assert config.created_at is not None

    @pytest.mark.asyncio
    async def test_query_by_user(
        self,
        db_session: AsyncSession,
        dashboard_owner: AdminUser,
    ):
        for i in range(3):
            db_session.add(
                DashboardConfig(user_id=dashboard_owner.id, name=f"Dash {i}"),
            )
        await db_session.commit()

        stmt = select(DashboardConfig).where(
            DashboardConfig.user_id == dashboard_owner.id,
        )
        result = await db_session.execute(stmt)
        dashboards = result.scalars().all()
        assert len(dashboards) == 3

    @pytest.mark.asyncio
    async def test_soft_delete(
        self,
        db_session: AsyncSession,
        dashboard_owner: AdminUser,
    ):
        config = DashboardConfig(user_id=dashboard_owner.id, name="To Soft Delete")
        db_session.add(config)
        await db_session.commit()

        config.is_deleted = True
        await db_session.commit()
        await db_session.refresh(config)

        assert config.is_deleted is True

    @pytest.mark.asyncio
    async def test_update_layout(
        self,
        db_session: AsyncSession,
        dashboard_owner: AdminUser,
    ):
        config = DashboardConfig(user_id=dashboard_owner.id, name="Layout Test")
        db_session.add(config)
        await db_session.commit()

        config.layout = {"columns": 12, "rowHeight": 50}
        config.widgets = [
            {
                "id": "w1",
                "type": "top_users",
                "title": "Top Users",
                "x": 0,
                "y": 0,
                "w": 6,
                "h": 4,
            },
        ]
        await db_session.commit()
        await db_session.refresh(config)

        assert config.layout["rowHeight"] == 50
        assert len(config.widgets) == 1
