# Feature Flag Model - Campus NMS
"""
Feature Toggle System for production maintainability.
Allows SuperAdmin to enable/disable optional features.

[DESIGN] Core features (RADIUS, Zabbix, Audit) cannot be disabled.
"""

from datetime import UTC, datetime
from typing import TYPE_CHECKING

from sqlmodel import Field, SQLModel

if TYPE_CHECKING:
    pass


class FeatureFlagBase(SQLModel):
    """Base schema for FeatureFlag."""

    name: str = Field(
        index=True,
        unique=True,
        max_length=50,
        description="Unique feature identifier (e.g., 'voucher', 'ml_traffic')",
    )
    display_name: str = Field(max_length=100, description="Human-readable name")
    description: str = Field(default="", max_length=500)
    category: str = Field(
        default="general",
        max_length=50,
        description="Feature category (core, billing, analytics, etc.)",
    )
    is_enabled: bool = Field(default=True, description="Whether feature is active")
    is_core: bool = Field(default=False, description="Core features cannot be disabled")


class FeatureFlag(FeatureFlagBase, table=True):
    """
    Feature Flag for toggling system capabilities.

    [SECURITY] Only SuperAdmin can modify feature flags.
    [DESIGN] Core features (is_core=True) cannot be disabled.
    """

    __tablename__ = "feature_flags"

    id: int | None = Field(default=None, primary_key=True)

    # Audit fields - use naive datetime for PostgreSQL TIMESTAMP WITHOUT TIME ZONE
    updated_by: str | None = Field(default=None, max_length=100)
    updated_at: datetime = Field(
        default_factory=datetime.utcnow,
        sa_column_kwargs={"onupdate": datetime.utcnow},
    )
    created_at: datetime = Field(default_factory=datetime.utcnow)

    def can_be_disabled(self) -> bool:
        """Check if this feature can be toggled off."""
        return not self.is_core

    def toggle(self, enabled: bool, by_user: str) -> bool:
        """
        Toggle feature state.

        Returns:
            True if toggle successful, False if feature is core.
        """
        if self.is_core and not enabled:
            return False  # Cannot disable core features

        self.is_enabled = enabled
        self.updated_by = by_user
        self.updated_at = datetime.now(UTC)
        return True


# ==============================================================================
# FEATURE REGISTRY - Initial seed data
# ==============================================================================

FEATURE_REGISTRY: list[dict] = [
    # Core Features (cannot be disabled)
    {
        "name": "radius",
        "display_name": "RADIUS AAA",
        "description": "Core RADIUS authentication and accounting",
        "category": "core",
        "is_core": True,
        "is_enabled": True,
    },
    {
        "name": "zabbix",
        "display_name": "Zabbix Monitoring",
        "description": "Network monitoring integration",
        "category": "core",
        "is_core": True,
        "is_enabled": True,
    },
    {
        "name": "audit",
        "display_name": "Audit Logging",
        "description": "Security audit trail",
        "category": "core",
        "is_core": True,
        "is_enabled": True,
    },
    {
        "name": "user_management",
        "display_name": "User Management",
        "description": "Admin user and role management",
        "category": "core",
        "is_core": True,
        "is_enabled": True,
    },
    # Optional Features (can be toggled)
    {
        "name": "voucher",
        "display_name": "Voucher System",
        "description": "Hotspot voucher generation and management",
        "category": "billing",
        "is_core": False,
        "is_enabled": True,
    },
    {
        "name": "ml_traffic",
        "display_name": "Traffic Forecast (ML)",
        "description": "Machine learning traffic prediction",
        "category": "analytics",
        "is_core": False,
        "is_enabled": True,
    },
    {
        "name": "ml_anomaly",
        "display_name": "Anomaly Detection",
        "description": "ML-based anomaly detection",
        "category": "analytics",
        "is_core": False,
        "is_enabled": True,
    },
    {
        "name": "ml_segmentation",
        "display_name": "User Segmentation",
        "description": "ML user clustering and segmentation",
        "category": "analytics",
        "is_core": False,
        "is_enabled": True,
    },
    {
        "name": "dhcp_integration",
        "display_name": "DHCP Integration",
        "description": "DHCP lease synchronization",
        "category": "integration",
        "is_core": False,
        "is_enabled": True,
    },
    {
        "name": "policy_engine",
        "display_name": "Advanced Policies",
        "description": "Dynamic policy engine with conditions",
        "category": "policy",
        "is_core": False,
        "is_enabled": True,
    },
    {
        "name": "report_pdf",
        "display_name": "PDF Reports",
        "description": "PDF report generation",
        "category": "reporting",
        "is_core": False,
        "is_enabled": True,
    },
    {
        "name": "report_excel",
        "display_name": "Excel Export",
        "description": "Excel/XLSX export functionality",
        "category": "reporting",
        "is_core": False,
        "is_enabled": True,
    },
    {
        "name": "config_automation",
        "display_name": "Device Config Automation",
        "description": "SSH config push and backup",
        "category": "automation",
        "is_core": False,
        "is_enabled": True,
    },
    {
        "name": "topology_visual",
        "display_name": "Topology Visualization",
        "description": "Network topology graph and SVG export",
        "category": "topology",
        "is_core": False,
        "is_enabled": True,
    },
    # Collectors & Analytics
    {
        "name": "dns_analytics",
        "display_name": "DNS Analytics (Syslog)",
        "description": "Collect DNS query logs from MikroTik Core via UDP Syslog. Enables 'Top Websites' dashboard.",
        "category": "analytics",
        "is_core": False,
        "is_enabled": True,
    },
    {
        "name": "netflow_collector",
        "display_name": "NetFlow/IPFIX Collector",
        "description": "Collect network flow data from routers/switches for traffic analysis.",
        "category": "collectors",
        "is_core": False,
        "is_enabled": True,
    },
    {
        "name": "sflow_collector",
        "display_name": "sFlow Collector",
        "description": "Collect sampled flow data from switches.",
        "category": "collectors",
        "is_core": False,
        "is_enabled": True,
    },
    # Security Settings
    {
        "name": "tls_internal_services",
        "display_name": "TLS for Internal Services",
        "description": "Enforce TLS encryption between backend services (Redis, RabbitMQ, DB).",
        "category": "security",
        "is_core": False,
        "is_enabled": False,
    },
    {
        "name": "syslog_tls",
        "display_name": "TLS for Syslog (RFC 5425)",
        "description": "Use TLS-encrypted TCP instead of plain UDP for syslog. Requires MikroTik configuration change.",
        "category": "security",
        "is_core": False,
        "is_enabled": False,
    },
    {
        "name": "api_rate_limiting",
        "display_name": "API Rate Limiting",
        "description": "Enable request rate limiting on public API endpoints.",
        "category": "security",
        "is_core": False,
        "is_enabled": True,
    },
]
