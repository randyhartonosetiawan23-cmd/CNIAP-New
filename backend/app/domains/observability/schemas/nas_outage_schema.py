"""
NAS Outage Audit & SLA Schemas — Phase 1
══════════════════════════════════════════════════════════════════════════════

Pydantic v2 request/response schemas for the NAS Outage Audit feature.
All schemas follow existing codebase conventions (from_attributes, field validators).

[2026-07-03] OpenCode
CHANGE  : Initial Phase 1 NAS Outage Audit schemas.
REASON  : API contract for outage/SLA/service-impact endpoints.
IMPACT  : New response schemas for radius router endpoints.
REF     : Phase 1 — NAS Outage Audit & SLA
"""

from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator


# ═══════════════════════════════════════════════════════════════════════════════
# COMMON / SHARED
# ═══════════════════════════════════════════════════════════════════════════════


class PaginationMeta(BaseModel):
    """Standard pagination metadata matching existing API patterns."""

    total: int
    page: int
    page_size: int
    total_pages: int

    model_config = ConfigDict(from_attributes=True)


# ═══════════════════════════════════════════════════════════════════════════════
# STATUS EVENT SCHEMAS
# ═══════════════════════════════════════════════════════════════════════════════


class NasStatusEventRead(BaseModel):
    """Response schema for a single status event entry."""

    id: int
    nas_id: int
    signal_source: str
    previous_state: Optional[str] = None
    new_state: str
    observed_at: datetime
    ingested_at: datetime
    reason_code: Optional[str] = None
    confidence: Optional[float] = None
    evidence_json: dict[str, Any] = Field(default_factory=dict)
    event_fingerprint: str

    model_config = ConfigDict(from_attributes=True)


class NasStatusEventListResponse(BaseModel):
    """Paginated list of status events."""

    items: list[NasStatusEventRead]
    pagination: PaginationMeta


# ═══════════════════════════════════════════════════════════════════════════════
# OUTAGE INCIDENT SCHEMAS
# ═══════════════════════════════════════════════════════════════════════════════


class NasOutageIncidentRead(BaseModel):
    """Response schema for an outage incident."""

    id: int
    nas_id: int
    opened_at: datetime
    closed_at: Optional[datetime] = None
    duration_seconds: Optional[int] = None
    status: str = "open"
    severity: str = "major"
    primary_signal: Optional[str] = None
    estimated_cause: Optional[str] = None
    cause_confidence: Optional[float] = None
    evidence_json: dict[str, Any] = Field(default_factory=dict)
    correlation_id: Optional[str] = None
    affected_sessions_count: Optional[int] = None
    sla_impact_seconds: Optional[int] = None
    maintenance_excluded_seconds: int = 0
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class NasOutageIncidentDetail(NasOutageIncidentRead):
    """Detailed outage incident with annotation history."""

    annotations: list["NasOutageAnnotationRead"] = Field(default_factory=list)


class NasOutageIncidentListResponse(BaseModel):
    """Paginated list of outage incidents."""

    items: list[NasOutageIncidentRead]
    pagination: PaginationMeta


class NasOutageOpenResponse(BaseModel):
    """Current open outage for a NAS (or null)."""

    has_open_outage: bool
    outage: Optional[NasOutageIncidentRead] = None


class NasOutageAcknowledgeRequest(BaseModel):
    """Request to acknowledge an open outage."""

    annotation: str = Field(min_length=1, max_length=2000)


class NasOutageResolveRequest(BaseModel):
    """Request to manually resolve an outage."""

    annotation: str = Field(min_length=1, max_length=2000)
    estimated_cause: Optional[str] = Field(default=None, max_length=255)
    cause_confidence: Optional[float] = Field(default=None, ge=0.0, le=1.0)


class NasOutageOverrideRequest(BaseModel):
    """Request to override cause or severity."""

    annotation: str = Field(min_length=1, max_length=2000)
    field: str = Field(pattern=r"^(estimated_cause|severity)$")
    new_value: str = Field(max_length=255)


# ═══════════════════════════════════════════════════════════════════════════════
# ANNOTATION SCHEMAS
# ═══════════════════════════════════════════════════════════════════════════════


class NasOutageAnnotationRead(BaseModel):
    """Response schema for an annotation entry."""

    id: int
    outage_id: int
    action: str
    annotation: str
    previous_value: Optional[str] = None
    new_value: Optional[str] = None
    created_by: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class NasOutageAnnotationListResponse(BaseModel):
    """Paginated list of annotations for an outage."""

    items: list[NasOutageAnnotationRead]
    pagination: PaginationMeta


class NasOutageAnnotateRequest(BaseModel):
    """Request to add a free-form annotation to an outage."""

    annotation: str = Field(min_length=1, max_length=2000)


# ═══════════════════════════════════════════════════════════════════════════════
# SLA SCHEMAS
# ═══════════════════════════════════════════════════════════════════════════════


class NasSlaPeriodSummary(BaseModel):
    """SLA summary for a specific time period."""

    period_label: str  # "24h", "7d", "30d"
    period_hours: int
    total_downtime_seconds: int
    total_downtime_hours: float
    uptime_percentage: float
    sla_target_pct: float = 99.9
    sla_met: bool
    outage_count: int
    total_outage_duration_seconds: int
    mttr_seconds: Optional[float] = None  # Mean Time To Repair
    mtbf_seconds: Optional[float] = None  # Mean Time Between Failures
    maintenance_excluded_seconds: int = 0

    model_config = ConfigDict(from_attributes=True)


class NasSlaResponse(BaseModel):
    """Full SLA response for a NAS device."""

    nas_id: int
    nasname: str
    sla_target_pct: float = 99.9
    periods: list[NasSlaPeriodSummary]

    model_config = ConfigDict(from_attributes=True)


class NasSlaSummaryResponse(BaseModel):
    """Aggregated SLA summary across all NAS devices."""

    total_nas: int
    monitored_nas: int
    within_sla_24h: int
    within_sla_7d: int
    within_sla_30d: int
    breached_24h: int
    breached_7d: int
    breached_30d: int
    overall_uptime_24h: float
    overall_uptime_7d: float
    overall_uptime_30d: float
    sla_target_pct: float = 99.9


# ═══════════════════════════════════════════════════════════════════════════════
# SERVICE CATALOG SCHEMAS
# ═══════════════════════════════════════════════════════════════════════════════


class ServiceCatalogRead(BaseModel):
    """Response schema for a service catalog entry."""

    id: int
    name: str
    service_type: str
    criticality: str
    sla_target_pct: float = 99.9
    description: Optional[str] = None
    owner: Optional[str] = None
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ServiceCatalogCreate(BaseModel):
    """Request schema for creating a service."""

    name: str = Field(min_length=1, max_length=128)
    service_type: str = "other"
    criticality: str = "medium"
    sla_target_pct: float = 99.9
    description: Optional[str] = Field(default=None, max_length=2000)
    owner: Optional[str] = Field(default=None, max_length=128)
    is_active: bool = True

    model_config = ConfigDict(extra="ignore")


class ServiceCatalogUpdate(BaseModel):
    """Request schema for updating a service (all optional)."""

    name: Optional[str] = Field(default=None, min_length=1, max_length=128)
    service_type: Optional[str] = None
    criticality: Optional[str] = None
    sla_target_pct: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    description: Optional[str] = Field(default=None, max_length=2000)
    owner: Optional[str] = Field(default=None, max_length=128)
    is_active: Optional[bool] = None

    model_config = ConfigDict(extra="ignore")


# ═══════════════════════════════════════════════════════════════════════════════
# SERVICE-NAS DEPENDENCY SCHEMAS
# ═══════════════════════════════════════════════════════════════════════════════


class ServiceNasDependencyRead(BaseModel):
    """Response schema for a service-NAS dependency."""

    id: int
    service_id: int
    nas_id: int
    dependency_type: str
    is_required: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ServiceNasDependencyCreate(BaseModel):
    """Request schema for creating a service-NAS dependency."""

    service_id: int
    nas_id: int
    dependency_type: str = "required"
    is_required: bool = True

    model_config = ConfigDict(extra="ignore")


# ═══════════════════════════════════════════════════════════════════════════════
# SERVICE IMPACT SCHEMAS
# ═══════════════════════════════════════════════════════════════════════════════


class NasOutageServiceImpactRead(BaseModel):
    """Response schema for an outage-service impact record."""

    id: int
    outage_id: int
    service_id: int
    service_name: Optional[str] = None  # Enriched via join
    impact_level: str
    started_at: datetime
    ended_at: Optional[datetime] = None
    duration_seconds: Optional[int] = None

    model_config = ConfigDict(from_attributes=True)


class NasServiceStatusResponse(BaseModel):
    """Current status of a service based on its NAS dependencies."""

    service_id: int
    service_name: str
    service_type: str
    criticality: str
    sla_target_pct: float
    overall_status: str  # healthy|degraded|down
    total_dependencies: int
    healthy_dependencies: int
    degraded_dependencies: int
    down_dependencies: int
    active_outages: int


# ═══════════════════════════════════════════════════════════════════════════════
# TRANSITION DETECTION (Internal)
# ═══════════════════════════════════════════════════════════════════════════════


class RedisChannelState(BaseModel):
    """Parsed state from a Redis canonical channel key."""

    is_online: bool = True
    latency_ms: Optional[float] = None
    packet_loss: Optional[float] = None
    availability_pct: Optional[float] = None
    last_seen: Optional[str] = None
    last_attempt_at: Optional[str] = None
    reason: Optional[str] = None
    state: Optional[str] = None  # healthy|degraded|stale|inactive|unknown

    model_config = ConfigDict(extra="allow")


class DetectedTransition(BaseModel):
    """A detected state transition from polling."""

    nas_id: int
    signal_source: str
    previous_state: str
    new_state: str
    observed_at: datetime
    reason_code: Optional[str] = None
    confidence: float = 0.8
    evidence: dict[str, Any] = Field(default_factory=dict)


# ═══════════════════════════════════════════════════════════════════════════════
# CAUSE ESTIMATION
# ═══════════════════════════════════════════════════════════════════════════════


class CauseEstimate(BaseModel):
    """Result of the cause estimation engine."""

    estimated_cause: str
    confidence: float  # 0.0–1.0
    evidence_sources: list[str] = Field(default_factory=list)
    reasoning: str = ""


# Forward reference for detail schema
NasOutageIncidentDetail.model_rebuild()
