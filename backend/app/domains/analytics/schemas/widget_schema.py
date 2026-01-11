"""
Widget Engine Schemas - Campus NMS Enterprise
Purpose: Defines the structure for dynamic widgets, data contracts, and dashboard layouts.
"""

from __future__ import annotations

from enum import Enum
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class WidgetType(str, Enum):
    KPI = "kpi"  # Single value with trend
    CHART = "chart"  # Time series (area, line, bar)
    TOPOLOGY = "topology"  # Network map
    LIST = "list"  # Tabular data (Top Users, Alerts)
    HEATMAP = "heatmap"  # Status grid
    ACTION = "action"  # Buttons/Controls (CoA)


class DataSourceType(str, Enum):
    INTERNAL_DB = "internal_db"  # SQL Query via Service
    ZABBIX = "zabbix"  # Zabbix API
    PROMETHEUS = "prometheus"  # PromQL
    STATIC = "static"  # Hardcoded/Mock data
    DERIVED = "derived"  # Computed from other metrics


class VisualConfig(BaseModel):
    """Configuration for frontend rendering."""

    model_config = ConfigDict(extra="allow")

    color_scheme: str | None = Field(default="default", description="Theme color")
    icon: str | None = Field(default=None, description="Lucide icon name")
    show_trend: bool = Field(default=True)
    show_sparkline: bool = Field(default=False)
    grid_w: int = Field(default=1, description="Default width in grid units")
    grid_h: int = Field(default=1, description="Default height in grid units")


class DataSourceConfig(BaseModel):
    """Configuration for data fetching."""

    type: DataSourceType
    target: str = Field(..., description="Query key / API endpoint / SQL View")
    params: dict[str, Any] = Field(default_factory=dict, description="Query parameters")
    refresh_interval_sec: int = Field(default=60)


class TransformRule(BaseModel):
    """
    Logic to transform raw data into displayable value.
    Simple expression engine or extraction logic.
    """

    output_key: str = Field(
        ..., description="Key for the output dict (e.g., 'value', 'status')"
    )
    expression: str = Field(
        ..., description="Simple expression e.g. 'data.success / data.total * 100'"
    )


class ActionTrigger(str, Enum):
    ON_CLICK = "on_click"
    ON_HOVER = "on_hover"
    ON_CONTEXT_MENU = "on_context_menu"


class ActionType(str, Enum):
    NAVIGATE = "navigate"  # Internal router push
    OPEN_EXTERNAL = "open_external"  # New tab
    API_CALL = "api_call"  # POST/PUT to backend
    EMIT_EVENT = "emit_event"  # Client-side event bus


class WidgetAction(BaseModel):
    """
    Interactive capabilities for the widget.
    """

    trigger: ActionTrigger
    action_type: ActionType
    target: str = Field(..., description="URL, Path, or API endpoint")
    label: str | None = None
    params: dict[str, Any] = Field(
        default_factory=dict, description="Context parameters to pass"
    )


class WidgetDefinition(BaseModel):
    """
    The Blueprint for a generic widget.
    Frontend uses this to know HOW to render data.
    """

    id: str = Field(..., description="Unique Identifier (e.g., 'kpi-active-sessions')")
    title: str = Field(..., description="Display Title")
    description: str | None = None
    type: WidgetType
    visual_config: VisualConfig
    data_source: DataSourceConfig

    # [ENTERPRISE] Data Transformation Logic
    transform_rules: list[TransformRule] = Field(default_factory=list)

    # [ENTERPRISE] Action Hooks
    actions: list[WidgetAction] = Field(default_factory=list)


class DashboardLayoutItem(BaseModel):
    """Instance of a widget on a specific dashboard."""

    instance_id: str = Field(..., description="Unique instance ID")
    widget_id: str = Field(..., description="Reference to WidgetDefinition.id")

    # Grid Position (React-Grid-Layout compatible)
    x: int
    y: int
    w: int
    h: int

    # Overrides (per-instance customization)
    title_override: str | None = None
    params_override: dict[str, Any] | None = None


class DashboardConfig(BaseModel):
    """Full Dashboard Configuration."""

    id: str
    name: str
    layout: list[DashboardLayoutItem]
    is_default: bool = False
    role_access: list[str] = Field(default_factory=lambda: ["admin"])
