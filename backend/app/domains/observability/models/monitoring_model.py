"""Monitoring Alert Models.

Stores alerts from Zabbix and internal monitoring systems.
"""

from datetime import UTC, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import BigInteger, Column, DateTime, Enum, Index, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    """Helper timezone-aware UTC timestamp."""
    return datetime.now(UTC)


class AlertSeverity(StrEnum):
    """Alert severity levels."""

    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    WARNING = "warning"
    INFO = "info"


class AlertStatus(StrEnum):
    """Alert status."""

    ACTIVE = "active"
    ACKNOWLEDGED = "acknowledged"
    RESOLVED = "resolved"


class AlertSource(StrEnum):
    """Alert source system."""

    ZABBIX = "zabbix"
    INTERNAL = "internal"
    RADIUS = "radius"
    SNMP = "snmp"


class MonitoringAlert(SQLModel, table=True):
    """Monitoring alert from Zabbix or internal systems.

    Stores all alerts in a unified format for dashboard display.
    """

    __tablename__ = "monitoring_alerts"
    __table_args__ = (
        Index("idx_alerts_status", "status"),
        Index("idx_alerts_severity", "severity"),
        Index("idx_alerts_host", "host"),
        Index("idx_alerts_source_external", "source", "external_id", unique=True),
    )

    id: int | None = Field(default=None, primary_key=True)

    # Source identification
    source: AlertSource = Field(
        sa_column=Column(
            Enum(
                AlertSource,
                name="alertsource",
                native_enum=True,
                values_callable=lambda obj: [e.value for e in obj],
            ),
            nullable=False,
            server_default=AlertSource.INTERNAL.value,
        ),
        description="Alert source system.",
    )
    external_id: str | None = Field(
        max_length=100,
        default=None,
        description="External ID from source system (e.g., Zabbix event_id).",
    )

    # Host information
    host: str = Field(
        max_length=255,
        nullable=False,
        index=True,
        description="Hostname or device name.",
    )
    host_ip: str | None = Field(
        max_length=45,
        default=None,
        description="IP address of the host.",
    )

    # Alert details
    severity: AlertSeverity = Field(
        sa_column=Column(
            Enum(
                AlertSeverity,
                name="alertseverity",
                native_enum=True,
                values_callable=lambda obj: [e.value for e in obj],
            ),
            nullable=False,
            server_default=AlertSeverity.INFO.value,
        ),
        description="Alert severity level.",
    )
    title: str = Field(
        max_length=500,
        nullable=False,
        description="Alert title/trigger name.",
    )
    description: str | None = Field(
        default=None,
        description="Detailed alert description.",
    )

    # Status tracking
    status: AlertStatus = Field(
        sa_column=Column(
            Enum(
                AlertStatus,
                name="alertstatus",
                native_enum=True,
                values_callable=lambda obj: [e.value for e in obj],
            ),
            nullable=False,
            server_default=AlertStatus.ACTIVE.value,
        ),
        description="Current alert status.",
    )

    # AI Analysis
    ai_insight: str | None = Field(
        default=None,
        sa_column=Column(
            Text,
            nullable=True,
            comment=(
                "AI/ML-generated Root Cause Analysis or anomaly insight text, "
                "populated by background workers (non-LLM). NULL = not yet analyzed."
            ),
        ),
        description="AI-generated Root Cause Analysis (RCA) insight for this alert.",
    )

    # Timestamps
    triggered_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), nullable=False),
        description="When the alert was triggered.",
    )
    acknowledged_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )
    acknowledged_by: str | None = Field(
        max_length=100,
        default=None,
    )
    resolved_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )

    # Additional data
    details: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(
            JSONB,
            nullable=False,
            server_default=text("'{}'::jsonb"),
        ),
        description="Additional alert metadata.",
    )

    # Site/location linkage
    site_id: int | None = Field(
        foreign_key="sites.id",
        default=None,
        description="Related site if known.",
    )
    nas_id: int | None = Field(
        foreign_key="nas.id",
        default=None,
        description="Related NAS device if known.",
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


class DeviceStatus(SQLModel, table=True):
    # ============================================================
    # CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    # ============================================================
    # [DATE: 2026-09-04] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE      : Declare NAS traffic projections as PostgreSQL BIGINT.
    # REASON      : Rust telemetry uses i64 bps values, which can exceed INTEGER capacity.
    # RISK        : Database migration is required for existing deployments.
    # MITIGATION  : Pair this backward-compatible widening with an audited Alembic migration and model regression test.
    # TESTING     : Focused model metadata and offline Alembic SQL validation.
    # APPROVAL    : Pending repository review.
    # REF         : NAS-TRAFFIC-BIGINT-2026-09-04
    # ============================================================
    # [2026-05-19] engineer@sistem.id
    # CHANGE  : Corrected outdated class docstring stating telemetry updates are from Go Engine to Rust Engine
    # REASON  : SNMP metric polling was migrated to Rust Engine (Supreme Telemetry Core) on 2026-05-16
    # IMPACT  : observability models, developer documentation
    # REF     : none
    """Cached device status from Zabbix/SNMP.

    Updated periodically by Rust Engine (Supreme Telemetry Core).
    """

    __tablename__ = "device_status"

    id: int | None = Field(default=None, primary_key=True)

    nas_id: int = Field(
        foreign_key="nas.id",
        nullable=False,
        unique=True,
        description="Related NAS device.",
    )

    # Status
    # [2026-05-19] engineer@sistem.id
    # CHANGE  : Added is_snmp_active, is_radius_active, and last_radius_seen fields to DeviceStatus model.
    # REASON  : Implementing NOC-Grade Dual-Status Model (Solusi B) to separate L3 Physical Ping, L7 SNMP, and RADIUS authentication telemetry.
    # IMPACT  : device_status database schema, backend observability schemas, NAS table UI
    # REF     : none
    is_online: bool = Field(default=False)
    is_snmp_active: bool = Field(default=False)
    is_radius_active: bool = Field(default=False)
    last_radius_seen: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )
    last_seen: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )
    uptime_seconds: int | None = Field(default=None)
    mac_address: str | None = Field(default=None, max_length=17)

    # Metrics (cached from Zabbix)
    cpu_percent: float | None = Field(default=None)
    cpu_temperature: float | None = Field(default=None)
    memory_percent: float | None = Field(default=None)
    active_clients: int | None = Field(default=None)
    interface_up_count: int | None = Field(default=None)
    interface_down_count: int | None = Field(default=None)

    # Traffic (bytes per second)
    traffic_in_bps: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, nullable=True),
    )
    traffic_out_bps: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, nullable=True),
    )

    # Connectivity & SLA (from SNMP/Ping)
    latency_ms: float | None = Field(
        default=None,
        description="Round-trip time in milliseconds",
    )
    packet_loss: float | None = Field(
        default=None,
        description="Percentage of packet loss",
    )
    availability_pct: float | None = Field(
        default=None,
        description="Availability SLA percentage",
    )

    # Additional metrics
    metrics: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(
            JSONB,
            nullable=False,
            server_default=text("'{}'::jsonb"),
        ),
    )

    # Audit
    updated_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )


class PeriodType(StrEnum):
    """Time period for aggregation."""

    HOUR = "hour"
    DAY = "day"
    WEEK = "week"
    MONTH = "month"
    YEAR = "year"


class DeviceMetrics(SQLModel, table=True):
    """Time-series device metrics.

    Stores raw metrics every 5 minutes for detailed analysis.
    [PERF] Use TimescaleDB hypertable for time-series optimization.
    """

    __tablename__ = "device_metrics"
    __table_args__ = (
        Index("idx_device_metrics_device_time", "device_id", "time"),
        Index("device_metrics_time_idx", text("time DESC")),
        Index(
            "idx_device_metrics_zabbix_source",
            "extra",
            postgresql_using="gin",
            postgresql_where=text("extra->>'source' = 'zabbix_sync'"),
        ),
    )

    id: int | None = Field(default=None, primary_key=True)

    # Time and device
    time: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), nullable=False),
        description="Measurement timestamp.",
    )
    device_id: int = Field(
        foreign_key="nas.id",
        nullable=False,
        index=True,
        description="Related NAS device.",
    )
    device_ip: str | None = Field(max_length=45, default=None)

    # Traffic metrics (bytes)
    bytes_in: int = Field(default=0, description="Total bytes received.")
    bytes_out: int = Field(default=0, description="Total bytes sent.")
    packets_in: int = Field(default=0, description="Total packets received.")
    packets_out: int = Field(default=0, description="Total packets sent.")

    # Speed metrics (bits per second)
    speed_in: int = Field(default=0, description="Current download speed (bps).")
    speed_out: int = Field(default=0, description="Current upload speed (bps).")

    # Device metrics
    cpu_percent: float | None = Field(default=None)
    cpu_temperature: float | None = Field(default=None)
    memory_percent: float | None = Field(default=None)
    uptime_seconds: int | None = Field(default=None)
    client_count: int | None = Field(default=None, description="Connected clients.")

    # Interface stats
    interfaces_up: int | None = Field(default=None)
    interfaces_down: int | None = Field(default=None)

    # Additional metrics as JSON
    extra: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(
            JSONB,
            nullable=False,
            server_default=text("'{}'::jsonb"),
        ),
    )


class MetricsAggregate(SQLModel, table=True):
    """Aggregated metrics by time period.

    Stores min/max/avg statistics for hour, day, week, month, year.
    [ANALYTICS] Used for peak speed tracking and bandwidth analysis.
    """

    __tablename__ = "metrics_aggregates"
    __table_args__ = (
        Index(
            "idx_aggregates_device_period",
            "device_id",
            "period_type",
            "period_start",
        ),
    )

    id: int | None = Field(default=None, primary_key=True)

    # Device and period
    device_id: int = Field(
        foreign_key="nas.id",
        nullable=False,
        index=True,
    )
    period_type: PeriodType = Field(
        nullable=False,
        description="Aggregation period type.",
    )
    period_start: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    period_end: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    # Traffic totals
    total_bytes_in: int = Field(default=0)
    total_bytes_out: int = Field(default=0)
    total_packets_in: int = Field(default=0)
    total_packets_out: int = Field(default=0)

    # Speed IN statistics (bps)
    speed_in_min: int = Field(default=0, description="Minimum download speed.")
    speed_in_max: int = Field(default=0, description="Maximum download speed (peak).")
    speed_in_avg: float = Field(default=0.0, description="Average download speed.")

    # Speed OUT statistics (bps)
    speed_out_min: int = Field(default=0, description="Minimum upload speed.")
    speed_out_max: int = Field(default=0, description="Maximum upload speed (peak).")
    speed_out_avg: float = Field(default=0.0, description="Average upload speed.")

    # Peak times
    peak_in_time: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
        description="When peak download occurred.",
    )
    peak_out_time: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
        description="When peak upload occurred.",
    )

    # Client count stats
    client_count_min: int | None = Field(default=None)
    client_count_max: int | None = Field(default=None)
    client_count_avg: float | None = Field(default=None)

    # Sample count for averaging
    sample_count: int = Field(
        default=0,
        description="Number of data points aggregated.",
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
