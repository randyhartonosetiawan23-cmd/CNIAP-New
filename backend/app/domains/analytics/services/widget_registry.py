"""
Widget Registry Service
Purpose: Central repository for all available widgets in the Enterprise NMS.
"""

from app.domains.analytics.schemas.widget_schema import (
    DataSourceConfig,
    DataSourceType,
    VisualConfig,
    WidgetDefinition,
    WidgetType,
)


class WidgetRegistry:
    """
    In-Memory Registry for Core Widgets.
    Future: Load from Database or YAML plugins.
    """

    def __init__(self) -> None:
        self._registry: dict[str, WidgetDefinition] = {}
        self._bootstrap_core_widgets()

    def _bootstrap_core_widgets(self) -> None:
        """Register the built-in enterprise widgets."""

        # 1. KPI: Active Sessions
        self.register(
            WidgetDefinition(
                id="kpi_active_sessions",
                title="Active Sessions",
                type=WidgetType.KPI,
                visual_config=VisualConfig(
                    icon="Users",
                    color_scheme="primary",
                    grid_w=1,
                    grid_h=1,
                ),
                data_source=DataSourceConfig(
                    type=DataSourceType.INTERNAL_DB,
                    target="analytics.get_active_sessions",
                    refresh_interval_sec=30,
                ),
            ),
        )

        # 2. KPI: System Health
        self.register(
            WidgetDefinition(
                id="kpi_system_health",
                title="System Health",
                type=WidgetType.KPI,
                visual_config=VisualConfig(
                    icon="Activity",
                    color_scheme="success",
                    show_sparkline=False,
                ),
                data_source=DataSourceConfig(
                    type=DataSourceType.INTERNAL_DB,
                    target="system.get_health_summary_kpi",
                    refresh_interval_sec=60,
                ),
            ),
        )

        # 3. Chart: Traffic Trend
        self.register(
            WidgetDefinition(
                id="chart_traffic_trend",
                title="Ingress Traffic",
                type=WidgetType.CHART,
                visual_config=VisualConfig(
                    icon="Network",
                    grid_w=2,
                    grid_h=2,
                    show_trend=True,
                ),
                data_source=DataSourceConfig(
                    type=DataSourceType.ZABBIX,
                    target="net.if.in[total]",
                    params={"aggregation": "avg", "period": "1h"},
                ),
            ),
        )

        # 4. List: Top Heavy Users
        self.register(
            WidgetDefinition(
                id="list_top_users",
                title="Top Heavy Users",
                type=WidgetType.LIST,
                visual_config=VisualConfig(icon="ArrowUp", grid_w=2, grid_h=2),
                data_source=DataSourceConfig(
                    type=DataSourceType.INTERNAL_DB,
                    target="analytics.get_top_users",
                    params={"limit": 5},
                ),
            ),
        )

        # 5. Chart: CPU Load (Cluster)
        self.register(
            WidgetDefinition(
                id="chart_cpu_load",
                title="Cluster CPU Load",
                type=WidgetType.CHART,
                visual_config=VisualConfig(
                    icon="Cpu",
                    grid_w=2,
                    grid_h=2,
                    show_trend=True,
                    color_scheme="indigo",
                ),
                data_source=DataSourceConfig(
                    type=DataSourceType.ZABBIX,
                    target="system.cpu.util",
                    params={"aggregation": "avg", "period": "1h"},
                    refresh_interval_sec=30,
                ),
            ),
        )

        # 6. Chart: Memory Usage (Cluster)
        self.register(
            WidgetDefinition(
                id="chart_memory_usage",
                title="Cluster Memory",
                type=WidgetType.CHART,
                visual_config=VisualConfig(
                    icon="MemoryStick",
                    grid_w=2,
                    grid_h=2,
                    show_trend=True,
                    color_scheme="emerald",
                ),
                data_source=DataSourceConfig(
                    type=DataSourceType.ZABBIX,
                    target="vm.memory.util",
                    params={"aggregation": "avg", "period": "1h"},
                    refresh_interval_sec=30,
                ),
            ),
        )

        # 7. List: Active Alerts
        self.register(
            WidgetDefinition(
                id="list_active_problems",
                title="Active Alerts",
                type=WidgetType.LIST,
                visual_config=VisualConfig(
                    icon="AlertTriangle",
                    grid_w=2,
                    grid_h=3,
                    color_scheme="rose",
                ),
                data_source=DataSourceConfig(
                    type=DataSourceType.ZABBIX,
                    target="problem.get",
                    params={"severity": 3},
                    refresh_interval_sec=30,
                ),
            ),
        )

        # 8. KPI: AI Threat Pulse (New)
        self.register(
            WidgetDefinition(
                id="kpi_ai_threat_pulse",
                title="AI Threat Pulse",
                type=WidgetType.KPI,
                visual_config=VisualConfig(
                    icon="ShieldAlert",
                    color_scheme="rose",
                    grid_w=1,
                    grid_h=1,
                ),
                data_source=DataSourceConfig(
                    type=DataSourceType.INTERNAL_DB,
                    target="analytics.get_security_pulse",
                    refresh_interval_sec=10,  # Fast refresh for realtime feel
                ),
            ),
        )

        # 9. Chart: Rust Engine Performance (New)
        self.register(
            WidgetDefinition(
                id="chart_rust_performance",
                title="Engine Performance (XDP)",
                type=WidgetType.CHART,
                visual_config=VisualConfig(
                    icon="Cpu",
                    grid_w=2,
                    grid_h=2,
                    show_trend=True,
                    color_scheme="amber",
                    show_sparkline=True,
                ),
                data_source=DataSourceConfig(
                    type=DataSourceType.INTERNAL_DB,
                    target="analytics.get_engine_metrics",
                    refresh_interval_sec=5,  # Realtime monitoring
                ),
            ),
        )

        # 10. List: User Risk Leaderboard (New)
        self.register(
            WidgetDefinition(
                id="list_user_risk_score",
                title="Identity Risk Leaderboard",
                type=WidgetType.LIST,
                visual_config=VisualConfig(
                    icon="Fingerprint",
                    color_scheme="rose",
                    grid_w=2,
                    grid_h=3,
                ),
                data_source=DataSourceConfig(
                    type=DataSourceType.INTERNAL_DB,
                    target="analytics.get_high_risk_users",
                    params={"limit": 5},
                    refresh_interval_sec=60,
                ),
            ),
        )

    def register(self, widget: WidgetDefinition) -> None:
        self._registry[widget.id] = widget

    def get_widget(self, widget_id: str) -> WidgetDefinition | None:
        return self._registry.get(widget_id)

    def list_widgets(self) -> list[WidgetDefinition]:
        return list(self._registry.values())

    def get_defaults_for_dashboard(self) -> list[dict]:
        """Return a default layout for new users."""
        # [2026 UPDATE] Prioritize AI and Engine visibility in default view

        # 1. Top Row: KPIs (Active Sessions + AI Threat Pulse + System Health)
        # 2. Second Row: Rust Engine Performance + Ingress Traffic
        # 3. Third Row: Risk Leaderboard + Active Alerts + Top Users

        return [
            # Row 1: KPIs (Height 2)
            {"widget_id": "kpi_active_sessions", "x": 0, "y": 0, "w": 2, "h": 2},
            {"widget_id": "kpi_ai_threat_pulse", "x": 2, "y": 0, "w": 2, "h": 2},
            {"widget_id": "kpi_system_health", "x": 4, "y": 0, "w": 2, "h": 2},
            # Row 2: Charts (Height 4)
            {"widget_id": "chart_rust_performance", "x": 0, "y": 2, "w": 3, "h": 4},
            {"widget_id": "chart_traffic_trend", "x": 3, "y": 2, "w": 3, "h": 4},
            # Row 3: Detail Lists (Height 4)
            {
                "widget_id": "list_user_risk_score",
                "x": 0,
                "y": 6,
                "w": 2,
                "h": 4,
            },  # Risk
            {
                "widget_id": "list_active_problems",
                "x": 2,
                "y": 6,
                "w": 2,
                "h": 4,
            },  # Alerts
            {
                "widget_id": "list_top_users",
                "x": 4,
                "y": 6,
                "w": 2,
                "h": 4,
            },  # Bandwidth
        ]


# Global Instance
widget_registry = WidgetRegistry()
