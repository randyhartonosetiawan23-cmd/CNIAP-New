"""Dashboard Response Schemas - CNIAP Enterprise v0.9
Purpose: Real-time dashboard widgets and system health monitoring
"""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, computed_field

# ==============================================================================
# 0. EXECUTIVE DASHBOARD WIDGETS
# ==============================================================================


class ActiveUsersWidget(BaseModel):
    """Widget: Active Users Metrics."""

    model_config = ConfigDict(extra="forbid")

    current_active: int = Field(..., description="Currently active users")
    peak_today: int = Field(..., description="Peak active users today")
    avg_today: float = Field(..., description="Average active users today")
    change_percent: float = Field(
        default=0.0,
        description="Percentage change from yesterday",
    )


class SessionsWidget(BaseModel):
    """Widget: Session Metrics."""

    model_config = ConfigDict(extra="forbid")

    active_sessions: int = Field(..., description="Currently active RADIUS sessions")
    sessions_today: int = Field(..., description="Total sessions started today")
    sessions_week: int = Field(..., description="Total sessions this week")
    avg_duration_hours: float = Field(
        ...,
        description="Average session duration in hours",
    )


class BandwidthWidget(BaseModel):
    """Widget: Bandwidth Usage Metrics."""

    model_config = ConfigDict(extra="forbid")

    total_bytes_today: int = Field(..., description="Total traffic today (bytes)")
    total_mb_today: float = Field(..., description="Total traffic today (MB)")
    avg_bytes_per_user: float = Field(
        ...,
        description="Average traffic per user (bytes)",
    )
    peak_bandwidth_mbps: float = Field(
        default=0.0,
        description="Peak bandwidth usage (Mbps)",
    )


class AuthStatsWidget(BaseModel):
    """Widget: Authentication Statistics."""

    model_config = ConfigDict(extra="forbid")

    success_today: int = Field(..., description="Total successful logins")
    failed_today: int = Field(..., description="Total failed logins")
    success_rate: float = Field(..., description="Authentication success rate (%)")
    locked_accounts: int = Field(default=0, description="Currently locked accounts")


class InfrastructureSummary(BaseModel):
    """Infrastructure health summary."""

    total_hosts: int
    online_hosts: int
    offline_hosts: int
    managed_sites: int = 1
    managed_devices: int


class SecuritySummary(BaseModel):
    """Security posture summary."""

    critical_alerts: int
    compliance_score: float = 100.0
    active_threats: int


class TrafficSummary(BaseModel):
    """Network traffic summary."""

    avg_throughput: str
    peak_throughput: str
    trend: str = "stable"


class ExecutiveSummary(BaseModel):
    """Aggregated Executive Summary for Dashboard Header."""

    model_config = ConfigDict(extra="forbid")

    generated_at: datetime = Field(default_factory=datetime.now)
    health_score: float
    health_grade: str = "A"

    # Nested Summaries
    infrastructure: InfrastructureSummary
    security: SecuritySummary
    traffic: TrafficSummary

    # Legacy fields (kept for compatibility)
    active_users: int
    active_sessions: int
    total_traffic_mb: float
    auth_success_rate: float
    alerts_count: int = 0
    uptime_percent: float = 100.0
    ai_context: dict[str, Any] | None = Field(default=None, description="AI Intelligence Context")


# ==============================================================================
# 0.5. TRAFFIC WIDGET (Time Series)
# ==============================================================================


class TrafficPoint(BaseModel):
    """Single point in traffic series."""

    timestamp: str  # HH:MM format
    download_mbps: float
    upload_mbps: float


class TrafficSeriesWidget(BaseModel):
    """Widget: Traffic Time Series.

    [CONTRACT 2026-07-06] Field names aligned to frontend NetworkTrafficWidget.
    Frontend expects: timeseries, current_download_mbps, current_upload_mbps,
    peak_download_mbps, peak_upload_mbps.
    """

    model_config = ConfigDict(extra="forbid")

    timeseries: list[TrafficPoint] = Field(..., description="Time series data points")
    current_download_mbps: float = Field(default=0.0, description="Current download rate (Mbps)")
    current_upload_mbps: float = Field(default=0.0, description="Current upload rate (Mbps)")
    peak_download_mbps: float = Field(default=0.0, description="Peak download rate (Mbps)")
    peak_upload_mbps: float = Field(default=0.0, description="Peak upload rate (Mbps)")
    total_transferred_mb: float = Field(default=0.0, description="Total transferred (MB)")
    source: str = Field(default="radacct", description="Traffic source: radacct or netflow")
    calculation_method: str = Field(
        default="session_overlap_rate_estimate",
        description="Method used to calculate bucket throughput",
    )
    is_estimated: bool = Field(default=True, description="True when traffic is estimated from accounting data")
    sample_interval_seconds: int = Field(default=300, description="Bucket interval in seconds")
    window_seconds: int = Field(default=7200, description="Dashboard traffic window in seconds")


# ==============================================================================
# 1. ACTIVE SESSIONS (Real-time User Count)
# ==============================================================================


class ActiveSessionsResponse(BaseModel):
    """Real-time active sessions dashboard widget."""

    model_config = ConfigDict(extra="forbid")

    total_active: int = Field(
        ...,
        ge=0,
        description="Total active sessions (acctstoptime IS NULL)",
    )
    total_today: int = Field(..., ge=0, description="Total sessions started today")

    # Breakdown by location
    by_site: dict[str, int] = Field(
        default_factory=dict,
        description="Active users per gedung",
    )
    by_room: dict[str, int] = Field(
        default_factory=dict,
        description="Active users per kelas/room",
    )
    by_ap: dict[str, int] = Field(
        default_factory=dict,
        description="Active users per AP",
    )

    # Statistics
    peak_concurrent_today: int = Field(
        default=0,
        ge=0,
        description="Peak concurrent users today",
    )
    avg_session_duration_minutes: float | None = Field(
        default=None,
        description="Average session duration today",
    )

    # Timestamp
    snapshot_at: datetime = Field(..., description="Snapshot timestamp (UTC)")

    @computed_field
    @property
    def has_active_users(self) -> bool:
        """Check if there are any active users."""
        return self.total_active > 0


# ==============================================================================
# 2. TOP USERS (Heavy Traffic Ranking)
# ==============================================================================


class TopUserItem(BaseModel):
    """Single top user entry."""

    model_config = ConfigDict(extra="forbid")

    rank: int = Field(..., ge=1, le=100, description="Ranking position")
    username: str = Field(..., min_length=1, max_length=64)

    # Traffic stats
    total_bytes: int = Field(..., ge=0, description="Total traffic (bytes)")
    bytes_in: int = Field(default=0, ge=0, description="Download")
    bytes_out: int = Field(default=0, ge=0, description="Upload")

    # Session stats
    session_count: int = Field(default=0, ge=0)
    total_duration_seconds: int = Field(default=0, ge=0)

    # Computed metrics
    @computed_field
    @property
    def total_mb(self) -> float:
        """Total traffic in MB."""
        return round(self.total_bytes / (1024 * 1024), 2)

    @computed_field
    @property
    def total_gb(self) -> float:
        """Total traffic in GB."""
        return round(self.total_bytes / (1024 * 1024 * 1024), 3)

    @computed_field
    @property
    def avg_mbps(self) -> float | None:
        """Average throughput (Mbps)."""
        if self.total_duration_seconds <= 0:
            return None
        bits = self.total_bytes * 8
        mbps = bits / self.total_duration_seconds / 1_000_000
        return round(mbps, 2)


class TopUsersResponse(BaseModel):
    """Top N users by traffic (dashboard widget)."""

    model_config = ConfigDict(extra="forbid")

    period_start: datetime = Field(..., description="Query period start")
    period_end: datetime = Field(..., description="Query period end")

    top_users: list[TopUserItem] = Field(
        ...,
        max_length=100,
        description="Top users list",
    )

    # Aggregates
    total_traffic_bytes: int = Field(
        default=0,
        ge=0,
        description="Sum of all traffic in period",
    )
    total_unique_users: int = Field(
        default=0,
        ge=0,
        description="Total unique users in period",
    )

    @computed_field
    @property
    def top_count(self) -> int:
        """Number of top users returned."""
        return len(self.top_users)

    @computed_field
    @property
    def total_traffic_gb(self) -> float:
        """Total traffic in GB."""
        return round(self.total_traffic_bytes / (1024 * 1024 * 1024), 2)


# ==============================================================================
# 3. SYSTEM HEALTH (Infrastructure Status)
# ==============================================================================


class ServiceStatus(BaseModel):
    """Single service health status."""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(..., description="Service name (db, redis, rabbitmq, etc)")
    is_healthy: bool = Field(..., description="Health check result")
    status_code: str = Field(
        default="unknown",
        description="Status code (healthy, degraded, down)",
    )
    response_time_ms: float | None = Field(
        default=None,
        ge=0,
        description="Response time in milliseconds",
    )
    message: str | None = Field(default=None, description="Status message")
    last_check: datetime = Field(..., description="Last health check time")


class ApStatus(BaseModel):
    """Single AP/NAS device status."""

    model_config = ConfigDict(extra="forbid")

    nas_id: int = Field(..., description="NAS ID from database")
    nasname: str = Field(..., description="IP or hostname")
    shortname: str | None = Field(default=None, description="Friendly name")

    # Status
    is_online: bool = Field(..., description="Reachable via ping/SNMP")
    is_monitored: bool = Field(default=True, description="Monitoring enabled")

    # Metrics (from SNMP polling)
    active_clients: int | None = Field(
        default=None,
        ge=0,
        description="Current connected clients",
    )
    cpu_usage_percent: float | None = Field(
        default=None,
        ge=0,
        le=100,
        description="CPU utilization",
    )
    memory_usage_percent: float | None = Field(
        default=None,
        ge=0,
        le=100,
        description="Memory utilization",
    )
    uptime_seconds: int | None = Field(default=None, ge=0, description="System uptime")

    # Location
    site_name: str | None = Field(default=None, description="Gedung/site name")
    room_name: str | None = Field(default=None, description="Room/location")

    last_seen: datetime = Field(..., description="Last successful health check")


class SystemHealthResponse(BaseModel):
    """Complete system health dashboard."""

    model_config = ConfigDict(extra="forbid")

    # Service statuses
    services: list[ServiceStatus] = Field(
        ...,
        description="Backend services (db, redis, etc)",
    )

    # Infrastructure devices
    access_points: list[ApStatus] = Field(
        default_factory=list,
        description="AP/NAS device status",
    )

    # Summary
    snapshot_at: datetime = Field(..., description="Health check timestamp")

    @computed_field
    @property
    def all_services_healthy(self) -> bool:
        """Check if all services are healthy."""
        return all(s.is_healthy for s in self.services)

    @computed_field
    @property
    def total_aps(self) -> int:
        """Total number of APs."""
        return len(self.access_points)

    @computed_field
    @property
    def online_aps(self) -> int:
        """Number of online APs."""
        return sum(1 for ap in self.access_points if ap.is_online)

    @computed_field
    @property
    def offline_aps(self) -> int:
        """Number of offline APs."""
        return self.total_aps - self.online_aps

    @computed_field
    @property
    def total_active_clients(self) -> int:
        """Sum of all active clients across all APs."""
        return sum(
            ap.active_clients
            for ap in self.access_points
            if ap.active_clients is not None
        )


# ==============================================================================
# 4. DEEP HEALTH STATUS WIDGET (NEW)
# ==============================================================================


class DependencyHealth(BaseModel):
    """Single dependency health status for deep health widget."""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(..., description="Dependency name (database, redis, etc)")
    status: str = Field(..., description="Status: healthy, degraded, unhealthy, error")
    latency_ms: float | None = Field(default=None, description="Response latency")
    message: str | None = Field(default=None, description="Status message or error")


class DeepHealthWidget(BaseModel):
    """Widget: Deep Health Status (all dependencies)."""

    model_config = ConfigDict(extra="forbid")

    overall_status: str = Field(
        ...,
        description="Overall: healthy, degraded, unhealthy",
    )
    dependencies: list[DependencyHealth] = Field(
        default_factory=list,
        description="List of dependency statuses",
    )
    timestamp: datetime = Field(..., description="Health check timestamp")

    @computed_field
    @property
    def healthy_count(self) -> int:
        """Number of healthy dependencies."""
        return sum(1 for d in self.dependencies if d.status == "healthy")

    @computed_field
    @property
    def total_count(self) -> int:
        """Total number of dependencies."""
        return len(self.dependencies)

    @computed_field
    @property
    def health_percentage(self) -> float:
        """Percentage of healthy dependencies."""
        if self.total_count == 0:
            return 100.0
        return round((self.healthy_count / self.total_count) * 100, 1)


# ==============================================================================
# 5. SECURITY ALERTS WIDGET (NEW)
# ==============================================================================


class SecurityAlert(BaseModel):
    """Single security alert item."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(..., description="Alert ID")
    severity: str = Field(..., description="critical, high, medium, low")
    alert_type: str = Field(..., description="brute_force, locked_account, etc")
    source: str = Field(..., description="Source: radius, backend, zabbix")
    message: str = Field(..., description="Alert message")
    timestamp: datetime = Field(..., description="Alert timestamp")
    resolved: bool = Field(default=False, description="Whether alert is resolved")


class SecurityAlertsWidget(BaseModel):
    """Widget: Security Alerts Dashboard."""

    model_config = ConfigDict(extra="forbid")

    alerts: list[SecurityAlert] = Field(
        default_factory=list,
        description="Recent security alerts",
    )
    total_unresolved: int = Field(default=0, description="Total unresolved alerts")
    critical_count: int = Field(default=0, description="Critical severity count")
    high_count: int = Field(default=0, description="High severity count")

    @computed_field
    @property
    def has_critical_alerts(self) -> bool:
        """Check if there are critical unresolved alerts."""
        return self.critical_count > 0


# ==============================================================================
# 6. RESOURCE UTILIZATION WIDGET (NEW)
# ==============================================================================


class ResourceUtilization(BaseModel):
    """Widget: Resource Utilization (CPU, Memory, Disk)."""

    model_config = ConfigDict(extra="forbid")

    # Backend server
    backend_cpu_percent: float | None = Field(default=None, ge=0, le=100)
    backend_memory_percent: float | None = Field(default=None, ge=0, le=100)
    backend_disk_percent: float | None = Field(default=None, ge=0, le=100)

    # Database
    db_connections_used: int | None = Field(default=None, ge=0)
    db_connections_max: int | None = Field(default=None, ge=0)
    db_size_mb: float | None = Field(default=None, ge=0)

    # Redis
    redis_memory_used_mb: float | None = Field(default=None, ge=0)
    redis_connected_clients: int | None = Field(default=None, ge=0)

    # Queue
    rabbitmq_messages_ready: int | None = Field(default=None, ge=0)
    rabbitmq_consumers: int | None = Field(default=None, ge=0)

    timestamp: datetime = Field(..., description="Metrics timestamp")

    @computed_field
    @property
    def db_connection_usage_percent(self) -> float | None:
        """Database connection pool usage percentage."""
        if not self.db_connections_max or self.db_connections_max == 0:
            return None
        return round((self.db_connections_used or 0) / self.db_connections_max * 100, 1)
