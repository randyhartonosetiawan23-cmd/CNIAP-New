"""[2026-05-13] engineer@sistem.id
CHANGE  : Add models for NAS port-level monitoring
REASON  : Enable per-port/VLAN monitoring with throughput, bandwidth, error tracking
IMPACT  : NAS management UI, Rust SNMP poller, telemetry pipeline
REF     : NAS-PERF-OPTIMIZATION
"""

from datetime import datetime
from typing import TYPE_CHECKING, Optional

from sqlalchemy import BigInteger, Index, Integer, String, Boolean, Float, DateTime, ForeignKey, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, Relationship, SQLModel

if TYPE_CHECKING:
    from app.domains.radius.models.radius_models import Nas


class NasInterfaceMonitoringBase(SQLModel):
    """Base configuration for interface monitoring."""
    
    nas_id: int = Field(foreign_key="nas.id", ondelete="CASCADE", index=True)
    interface_index: int = Field(description="SNMP ifIndex")
    interface_name: Optional[str] = Field(default=None, max_length=64, description="ifDescr (e.g., eth1, ge-0/0/0)")
    interface_alias: Optional[str] = Field(default=None, max_length=64, description="ifAlias (configured description)")
    vlan_id: Optional[int] = Field(default=None, description="VLAN ID (if tagged)")
    
    is_enabled: bool = Field(default=True, description="Enable monitoring for this interface")
    monitor_bandwidth: bool = Field(default=True, description="Track throughput")
    monitor_errors: bool = Field(default=True, description="Track ifInErrors/ifOutErrors")
    monitor_discards: bool = Field(default=True, description="Track ifInDiscards/ifOutDiscards")
    
    if_speed_bps: Optional[int] = Field(default=None, description="Interface speed from ifSpeed")
    
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)


class NasInterfaceMonitoring(NasInterfaceMonitoringBase, table=True):
    """Per-port/VLAN monitoring configuration for NAS devices."""
    
    __tablename__ = "nas_interface_monitoring"
    
    id: Optional[int] = Field(default=None, primary_key=True)
    
    # Relationships
    nas: "Nas" = Relationship(back_populates="interface_monitors")
    
    # Constraints
    __table_args__ = (
        UniqueConstraint("nas_id", "interface_index", "vlan_id", name="uq_nas_interface_vlan"),
        Index("idx_nas_interface_enabled", "is_enabled"),
    )


class NasInterfaceTelemetryBase(SQLModel):
    """Base telemetry data for interfaces."""
    
    nas_id: int = Field(foreign_key="nas.id", ondelete="CASCADE")
    interface_index: int = Field(description="SNMP ifIndex")
    vlan_id: Optional[int] = Field(default=None, description="VLAN ID")
    timestamp: datetime = Field(default_factory=datetime.utcnow, primary_key=True, index=True)
    
    # Throughput metrics (calculated from octet deltas)
    throughput_in_bps: Optional[int] = Field(default=None, description="Bytes per second (in)")
    throughput_out_bps: Optional[int] = Field(default=None, description="Bytes per second (out)")
    packets_in_per_sec: Optional[int] = Field(default=None, description="Packets per second (in)")
    packets_out_per_sec: Optional[int] = Field(default=None, description="Packets per second (out)")
    
    # Error metrics
    errors_in: Optional[int] = Field(default=None)
    errors_out: Optional[int] = Field(default=None)
    error_rate_in_pct: Optional[float] = Field(default=None, description="Error rate percentage (in)")
    error_rate_out_pct: Optional[float] = Field(default=None, description="Error rate percentage (out)")
    
    # Discard metrics
    discards_in: Optional[int] = Field(default=None)
    discards_out: Optional[int] = Field(default=None)
    discard_rate_in_pct: Optional[float] = Field(default=None)
    discard_rate_out_pct: Optional[float] = Field(default=None)
    
    # Bandwidth utilization
    bandwidth_utilization_pct: Optional[float] = Field(default=None, description="Utilization vs if_speed_bps")
    
    # Raw SNMP counters (for delta calculation)
    if_in_octets: Optional[int] = Field(default=None)
    if_out_octets: Optional[int] = Field(default=None)
    if_in_packets: Optional[int] = Field(default=None)
    if_out_packets: Optional[int] = Field(default=None)


class NasInterfaceTelemetry(NasInterfaceTelemetryBase, table=True):
    """Time-series telemetry data for NAS interfaces (TimescaleDB hypertable)."""
    
    __tablename__ = "nas_interface_telemetry"
    
    id: Optional[int] = Field(default=None, primary_key=True)
    
    # Relationships
    nas: "Nas" = Relationship(back_populates="interface_telemetry")
    
    # TimescaleDB indexes (managed by hypertable)
    # Primary index: (nas_id, interface_index, timestamp DESC)


# Create schema for API responses
class NasInterfaceMonitoringCreate(NasInterfaceMonitoringBase):
    """Schema for creating new interface monitoring config."""
    pass


class NasInterfaceMonitoringUpdate(SQLModel):
    """Schema for updating interface monitoring config."""
    is_enabled: Optional[bool] = None
    monitor_bandwidth: Optional[bool] = None
    monitor_errors: Optional[bool] = None
    monitor_discards: Optional[bool] = None
    interface_alias: Optional[str] = None


class NasInterfaceMonitoringRead(NasInterfaceMonitoringBase):
    """Schema for reading interface monitoring config."""
    id: int
    nas_id: int
    interface_index: int
    interface_name: Optional[str] = None
    interface_alias: Optional[str] = None
    vlan_id: Optional[int] = None
    is_enabled: bool
    monitor_bandwidth: bool
    monitor_errors: bool
    monitor_discards: bool
    if_speed_bps: Optional[int] = None
    created_at: datetime
    updated_at: datetime


class PortMetrics(SQLModel):
    """Real-time port metrics (for API response + WebSocket)."""
    
    port_index: int
    port_name: str
    vlan_id: Optional[int] = None
    enabled: bool
    
    # Real-time metrics
    throughput_in_mbps: float
    throughput_out_mbps: float
    errors_in: int
    errors_out: int
    discards_in: int
    discards_out: int
    bandwidth_utilization_pct: float
    
    # Rate calculations
    error_rate_in_pct: float
    error_rate_out_pct: float
    discard_rate_in_pct: float
    
    timestamp: datetime


class NasPortStatsResponse(SQLModel):
    """Response for NAS port statistics endpoint."""
    
    nas_id: int
    nas_name: str
    ports: list[PortMetrics]
    total_throughput_mbps: float
    total_errors: int
    total_discards: int
    timestamp: datetime


class PortAnalyticsDataPoint(SQLModel):
    """Historical aggregated data point for interface analytics."""
    timestamp: datetime
    avg_throughput_in_mbps: float
    avg_throughput_out_mbps: float
    total_bytes_in: int
    total_bytes_out: int
    peak_utilization_pct: float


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

