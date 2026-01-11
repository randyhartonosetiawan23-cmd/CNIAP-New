"""
Dashboard Configuration Models.

Stores user dashboard layouts and widget configurations for Grafana-like customization.
"""

from datetime import UTC, datetime
from typing import Any

from sqlalchemy import Column, DateTime, Integer, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    """Helper timezone-aware UTC timestamp."""
    return datetime.now(UTC)


class DashboardConfig(SQLModel, table=True):
    """
    User's custom dashboard configuration.

    Stores widget layout, types, and settings for each user's dashboard.
    """

    __tablename__ = "dashboard_configs"

    id: int | None = Field(default=None, primary_key=True)

    # Owner
    user_id: int = Field(
        foreign_key="admin_users.id",
        nullable=False,
        index=True,
        description="Owner of this dashboard configuration.",
    )

    # Dashboard metadata
    name: str = Field(
        max_length=100,
        nullable=False,
        default="My Dashboard",
        description="Dashboard display name.",
    )
    description: str | None = Field(
        max_length=255,
        default=None,
        description="Optional description.",
    )

    # Layout configuration (JSON)
    layout: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(
            JSONB,
            nullable=False,
            server_default=text("'{}'::jsonb"),
        ),
        description="Widget layout configuration (positions, sizes).",
    )

    # Widget configurations (JSON array)
    widgets: list[dict[str, Any]] = Field(
        default_factory=list,
        sa_column=Column(
            JSONB,
            nullable=False,
            server_default=text("'[]'::jsonb"),
        ),
        description="List of widget configurations.",
    )

    # State
    is_default: bool = Field(
        default=False,
        description="Whether this is the user's default dashboard.",
    )
    is_shared: bool = Field(
        default=False,
        description="Whether this dashboard is shared (read-only for others).",
    )

    # Soft delete
    is_deleted: bool = Field(default=False, index=True)

    # Concurrency control
    version: int = Field(
        default=1,
        sa_column=Column(Integer, nullable=False, server_default=text("1")),
    )

    # Audit
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )


class DashboardWidget(SQLModel):
    """
    Widget configuration schema (not a table, embedded in DashboardConfig.widgets).
    """

    id: str  # Unique widget ID (uuid)
    type: (
        str  # Widget type: 'site_pie', 'traffic_trend', 'top_users', 'hierarchy', etc.
    )
    title: str  # Display title

    # Grid position (react-grid-layout compatible)
    x: int = 0
    y: int = 0
    w: int = 4  # Width in grid units
    h: int = 4  # Height in grid units

    # Widget-specific configuration
    config: dict[str, Any] = Field(default_factory=dict)


# Available widget types
WIDGET_TYPES = {
    "site_traffic_pie": {
        "name": "Site Traffic Distribution",
        "description": "Pie chart showing traffic by site",
        "default_size": {"w": 6, "h": 4},
    },
    "traffic_trends": {
        "name": "Traffic Trends",
        "description": "Area chart showing bandwidth over time",
        "default_size": {"w": 8, "h": 4},
    },
    "top_users": {
        "name": "Top Users",
        "description": "List of highest bandwidth consumers",
        "default_size": {"w": 4, "h": 6},
    },
    "top_users_bar": {
        "name": "Top Users (Bar Chart)",
        "description": "Horizontal bar chart of user bandwidth",
        "default_size": {"w": 6, "h": 4},
    },
    "system_health": {
        "name": "System Health",
        "description": "CPU, Memory, Storage metrics",
        "default_size": {"w": 4, "h": 4},
    },
    "quick_actions": {
        "name": "Quick Actions",
        "description": "Shortcut buttons to common actions",
        "default_size": {"w": 4, "h": 3},
    },
    "network_status": {
        "name": "Network Status",
        "description": "Device counts by type",
        "default_size": {"w": 4, "h": 4},
    },
    "hierarchy_drilldown": {
        "name": "Hierarchy Drill-Down",
        "description": "Site → Floor → Room pyramid view",
        "default_size": {"w": 12, "h": 6},
        "config_schema": {
            "site_id": {"type": "number", "required": False},
        },
    },
    "stat_widget": {
        "name": "Stat Widget",
        "description": "Single metric display",
        "default_size": {"w": 3, "h": 2},
        "config_schema": {
            "metric": {
                "type": "string",
                "options": [
                    "active_sites",
                    "total_traffic",
                    "peak_bandwidth",
                    "heavy_hitter",
                ],
            },
        },
    },
}
