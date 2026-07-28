"""[2026-05-13] engineer@sistem.id
CHANGE  : Add models for NAS port-level monitoring
REASON  : Enable per-port/VLAN monitoring with throughput, bandwidth, error tracking
IMPACT  : NAS management UI, Rust SNMP poller, telemetry pipeline
REF     : NAS-PERF-OPTIMIZATION
"""

from datetime import datetime
from typing import TYPE_CHECKING, Literal

from sqlalchemy import (
    Index,
    UniqueConstraint,
)
from sqlmodel import Field, Relationship, SQLModel

if TYPE_CHECKING:
    from app.domains.radius.models.radius_models import Nas


class NasInterfaceMonitoringBase(SQLModel):
    """Base configuration for interface monitoring."""

    nas_id: int = Field(foreign_key="nas.id", ondelete="CASCADE", index=True)
    interface_index: int = Field(description="SNMP ifIndex")
    interface_name: str | None = Field(default=None, max_length=64, description="ifDescr (e.g., eth1, ge-0/0/0)")
    interface_alias: str | None = Field(default=None, max_length=64, description="ifAlias (configured description)")
    vlan_id: int | None = Field(default=None, description="VLAN ID (if tagged)")

    is_enabled: bool = Field(default=True, description="Enable monitoring for this interface")
    monitor_bandwidth: bool = Field(default=True, description="Track throughput")
    monitor_errors: bool = Field(default=True, description="Track ifInErrors/ifOutErrors")
    monitor_discards: bool = Field(default=True, description="Track ifInDiscards/ifOutDiscards")

    if_speed_bps: int | None = Field(default=None, description="Interface speed from ifSpeed")

    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)


class NasInterfaceMonitoring(NasInterfaceMonitoringBase, table=True):
    """Per-port/VLAN monitoring configuration for NAS devices."""

    __tablename__ = "nas_interface_monitoring"

    id: int | None = Field(default=None, primary_key=True)

    # Relationships
    nas: Nas = Relationship(back_populates="interface_monitors")

    # Constraints
    __table_args__ = (
        UniqueConstraint("nas_id", "interface_index", "vlan_id", name="uq_nas_interface_vlan"),
        Index("idx_nas_interface_enabled", "is_enabled"),
    )


class NasInterfaceTelemetryBase(SQLModel):
    """Base telemetry data for interfaces."""

    nas_id: int = Field(foreign_key="nas.id", ondelete="CASCADE")
    interface_index: int = Field(description="SNMP ifIndex")
    vlan_id: int | None = Field(default=None, description="VLAN ID")
    timestamp: datetime = Field(default_factory=datetime.utcnow, primary_key=True, index=True)

    # Throughput metrics (calculated from octet deltas)
    throughput_in_bps: int | None = Field(default=None, description="Bytes per second (in)")
    throughput_out_bps: int | None = Field(default=None, description="Bytes per second (out)")
    packets_in_per_sec: int | None = Field(default=None, description="Packets per second (in)")
    packets_out_per_sec: int | None = Field(default=None, description="Packets per second (out)")

    # Error metrics
    errors_in: int | None = Field(default=None)
    errors_out: int | None = Field(default=None)
    error_rate_in_pct: float | None = Field(default=None, description="Error rate percentage (in)")
    error_rate_out_pct: float | None = Field(default=None, description="Error rate percentage (out)")

    # Discard metrics
    discards_in: int | None = Field(default=None)
    discards_out: int | None = Field(default=None)
    discard_rate_in_pct: float | None = Field(default=None)
    discard_rate_out_pct: float | None = Field(default=None)

    # Bandwidth utilization
    bandwidth_utilization_pct: float | None = Field(default=None, description="Utilization vs if_speed_bps")

    # Raw SNMP counters (for delta calculation)
    if_in_octets: int | None = Field(default=None)
    if_out_octets: int | None = Field(default=None)
    if_in_packets: int | None = Field(default=None)
    if_out_packets: int | None = Field(default=None)


class NasInterfaceTelemetry(NasInterfaceTelemetryBase, table=True):
    """Time-series telemetry data for NAS interfaces (TimescaleDB hypertable)."""

    __tablename__ = "nas_interface_telemetry"

    id: int | None = Field(default=None, primary_key=True)

    # Relationships
    nas: Nas = Relationship(back_populates="interface_telemetry")

    # TimescaleDB indexes (managed by hypertable)
    # Primary index: (nas_id, interface_index, timestamp DESC)


# Create schema for API responses
# [DATE: 2026-07-20] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Define an explicit interface-create payload without path-owned nas_id.
# REASON  : Inheriting the table base required nas_id in the body and duplicated the handler path argument.
# IMPACT  : POST /radius/nas/{nas_id}/interfaces request validation and construction.
# REF     : NAS-INTERFACE-PATH-OWNERSHIP-2026-07-20
class NasInterfaceMonitoringCreate(SQLModel):
    """Create payload; NAS ownership is supplied exclusively by the route path."""

    interface_index: int = Field(description="SNMP ifIndex")
    interface_name: str | None = Field(default=None, max_length=64)
    interface_alias: str | None = Field(default=None, max_length=64)
    vlan_id: int | None = None
    is_enabled: bool = True
    monitor_bandwidth: bool = True
    monitor_errors: bool = True
    monitor_discards: bool = True
    if_speed_bps: int | None = None


class NasInterfaceMonitoringUpdate(SQLModel):
    """Schema for updating interface monitoring config."""
    is_enabled: bool | None = None
    monitor_bandwidth: bool | None = None
    monitor_errors: bool | None = None
    monitor_discards: bool | None = None
    interface_alias: str | None = None


class NasInterfaceMonitoringRead(NasInterfaceMonitoringBase):
    """Schema for reading interface monitoring config."""
    id: int
    nas_id: int
    interface_index: int
    interface_name: str | None = None
    interface_alias: str | None = None
    vlan_id: int | None = None
    is_enabled: bool
    monitor_bandwidth: bool
    monitor_errors: bool
    monitor_discards: bool
    if_speed_bps: int | None = None
    created_at: datetime
    updated_at: datetime


class PortMetrics(SQLModel):
    """Real-time port metrics (for API response + WebSocket)."""

    port_index: int
    port_name: str
    vlan_id: int | None = None
    enabled: bool

    # ============================================================
    # 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    # ============================================================
    # [DATE: 2026-07-07] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE      : Added optional SNMP link status, admin status, and speed metadata to port metrics.
    # REASON      : NAS detail must not infer operational link state from telemetry freshness alone.
    # RISK        : Additive API fields may be ignored by old clients; no existing field is removed.
    # MITIGATION  : Roll back these optional fields and frontend fallback logic if consumers regress.
    # TESTING     : py_compile, ruff, live /ports/stats contract validation, frontend type-check/build.
    # APPROVAL    : pending reviewer
    # REF         : NAS-DETAIL-INTERFACE-VALIDITY-2026-07-07
    # ============================================================
    status: str | None = Field(default=None, description="Normalized SNMP ifOperStatus/link state")
    admin_status: str | None = Field(default=None, description="Normalized SNMP ifAdminStatus/admin state")
    speed_bps: int | None = Field(default=None, description="Interface speed in bits per second")

    # [2026-06-01] Codex
    # CHANGE  : Allow port telemetry responses to represent stale or missing samples without fabricating zero values.
    # REASON  : NAS detail consumers must distinguish real measured zero from the absence of interface telemetry.
    # IMPACT  : NAS interface API response contract and frontend sample-state handling.
    # REF     : docs/architecture/inter_service_contracts.md

    # Real-time metrics
    throughput_in_mbps: float | None = None
    throughput_out_mbps: float | None = None
    errors_in: int | None = None
    errors_out: int | None = None
    discards_in: int | None = None
    discards_out: int | None = None
    bandwidth_utilization_pct: float | None = None

    # Rate calculations
    error_rate_in_pct: float | None = None
    error_rate_out_pct: float | None = None
    discard_rate_in_pct: float | None = None
    discard_rate_out_pct: float | None = None

    timestamp: datetime | None = None
    sample_state: Literal["fresh", "stale", "no_sample"] = "no_sample"
    sample_reason: str | None = None

    metric_meta: PortMetricMeta | None = Field(
        default=None,
        description="Metadata about the source, freshness, and quality of this port metric",
    )



class PortMetricMeta(SQLModel):
    """Metadata about the source and quality of a port metric sample."""

    source: str = Field(
        default="none",
        description="Data source: redis_live, timescaleddb_fallback, none",
    )
    observed_at: datetime | None = Field(
        default=None,
        description="Timestamp when the metric was last observed",
    )
    state: Literal["fresh", "stale", "no_sample"] = Field(
        default="no_sample",
        description="Freshness classification of the sample",
    )
    reason: str | None = Field(
        default=None,
        description="Human-readable reason for degraded state",
    )
    quality: Literal["complete", "partial", "degraded", "unavailable"] = Field(
        default="unavailable",
        description="Data quality classification",
    )
    scope: str | None = Field(
        default=None,
        description="Aggregation scope: internet_edge, campus_uplink, unassigned",
    )
    calculation_version: str = Field(
        default="v1",
        description="Version of the calculation logic used",
    )


class NasPortStatsResponse(SQLModel):
    """Response for NAS port statistics endpoint."""

    nas_id: int
    nas_name: str
    ports: list[PortMetrics]
    total_throughput_mbps: float
    total_errors: int
    total_discards: int
    timestamp: datetime
    overall_sample_state: Literal["fresh", "stale", "no_sample"] = Field(
        default="no_sample",
        description="Aggregate sample state across all ports",
    )
    metric_calculation_version: str = Field(
        default="v1",
        description="Version of the metric calculation logic",
    )


# [2026-05-21] Codex
# CHANGE  : Add typed Rust interface discovery result models.
# REASON  : Backend persists only validated live discovery results for NAS UI.
# IMPACT  : NAS interface API and discovery frontend feedback.
# REF     : NAS-RUST-INTERFACE-DISCOVERY
class DiscoveredNasInterface(SQLModel):
    """SNMP discovery result emitted by the Rust data plane."""

    interface_index: int
    interface_name: str
    interface_alias: str | None = None
    if_speed_bps: int | None = None


class NasInterfaceDiscoveryResult(SQLModel):
    """Persisted discovery outcome returned to the NAS frontend."""

    nas_id: int
    nas_name: str
    discovered: list[DiscoveredNasInterface]
    created_count: int
    skipped_count: int
    timestamp: datetime
    error: str | None = None


class PortAnalyticsDataPoint(SQLModel):
    """Historical aggregated data point for interface analytics."""
    timestamp: datetime
    avg_throughput_in_mbps: float
    avg_throughput_out_mbps: float
    total_bytes_in: int
    total_bytes_out: int
    peak_utilization_pct: float





class NasInterfaceMonthlyStats(SQLModel, table=True):
    """[2026-07-07] randyhartonosetiawan23@mhs.politala.ac.id
    CHANGE  : Persisted monthly aggregate for NAS interface telemetry.
    REASON  : Monthly analytics must be computed once and stored, not recomputed from raw telemetry per-request.
    IMPACT  : NAS interface monthly ledger, backend analytics performance, data durability.
    REF     : NAS-INTERFACE-MONTHLY-STATS-2026-07-07
    """

    __tablename__ = "nas_interface_monthly_stats"

    id: int | None = Field(default=None, primary_key=True)
    nas_id: int = Field(foreign_key="nas.id", ondelete="CASCADE", index=True)
    interface_index: int = Field(description="SNMP ifIndex")
    interface_name: str | None = Field(default=None, max_length=64, description="ifDescr")
    year: int = Field(description="Bucket year")
    month: int = Field(description="Bucket month 1-12")

    total_bytes_in: int = Field(default=0, description="Total ingress bytes (counter delta)")
    total_bytes_out: int = Field(default=0, description="Total egress bytes (counter delta)")
    avg_throughput_in_mbps: float = Field(default=0.0)
    avg_throughput_out_mbps: float = Field(default=0.0)
    peak_throughput_in_mbps: float = Field(default=0.0)
    peak_throughput_out_mbps: float = Field(default=0.0)
    avg_utilization_pct: float = Field(default=0.0)
    peak_utilization_pct: float = Field(default=0.0)

    sample_count: int = Field(default=0, description="Number of raw samples in this bucket")
    first_sample_at: datetime | None = Field(default=None)
    last_sample_at: datetime | None = Field(default=None)

    source: str = Field(default="counter_delta")
    computed_at: datetime = Field(default_factory=datetime.utcnow)

    __table_args__ = (
        UniqueConstraint("nas_id", "interface_index", "year", "month", name="uq_nas_interface_monthly"),
    )


class NasInterfaceMonthlyStatsRead(SQLModel):
    """Read schema for monthly stats."""
    nas_id: int
    interface_index: int
    interface_name: str | None = None
    year: int
    month: int
    total_bytes_in: int
    total_bytes_out: int
    avg_throughput_in_mbps: float
    avg_throughput_out_mbps: float
    peak_throughput_in_mbps: float
    peak_throughput_out_mbps: float
    avg_utilization_pct: float
    peak_utilization_pct: float
    sample_count: int
    first_sample_at: datetime | None = None
    last_sample_at: datetime | None = None
    source: str = "counter_delta"
    computed_at: datetime


class PortAnalyticsResponse(SQLModel):
    """Aggregated analytical response for a specific port/interface over time."""
    nas_id: int
    interface_index: int
    bucket_interval: str
    time_window: str
    data: list[PortAnalyticsDataPoint]
    summary_avg_in_mbps: float
    summary_avg_out_mbps: float
    summary_total_bytes_in: int
    summary_total_bytes_out: int

