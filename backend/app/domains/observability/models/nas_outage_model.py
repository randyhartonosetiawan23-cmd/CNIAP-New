"""
Nas Outage Audit & SLA Models — Phase 1
══════════════════════════════════════════════════════════════════════════════

Canonical outage ledger, service catalog, dependency mapping,
outage-service impact, and annotation audit trail.

[2026-07-03] OpenCode
CHANGE  : Initial Phase 1 NAS Outage Audit tables.
REASON  : Enable auditable downtime tracking, cause estimation, SLA calculation,
          and service impact mapping. Backend polls Redis canonical channels
          to detect state transitions without modifying Rust engine.
IMPACT  : Six new tables, new WebSocket events, new background task.
REF     : Phase 1 — NAS Outage Audit & SLA
"""

from datetime import UTC, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    BigInteger,
    DateTime,
    Integer,
    Text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, Relationship, SQLModel

# ─── Helper ──────────────────────────────────────────────────────────────────


def utcnow() -> datetime:
    """UTC-aware now for server_default / default usage."""
    return datetime.now(UTC)


# ─── Enums ────────────────────────────────────────────────────────────────────


class SignalSource(StrEnum):
    """Sources of NAS telemetry signals."""

    ICMP = "icmp"
    SNMP = "snmp"
    RADIUS = "radius"
    FLOW = "flow"
    DNS = "dns"
    ZABBIX = "zabbix"


class TelemetryChannelState(StrEnum):
    """Normalized telemetry channel health states."""

    HEALTHY = "healthy"
    DEGRADED = "degraded"
    STALE = "stale"
    INACTIVE = "inactive"
    UNKNOWN = "unknown"


class OutageStatus(StrEnum):
    """Lifecycle status of an outage incident."""

    OPEN = "open"
    CLOSED = "closed"
    ACKNOWLEDGED = "acknowledged"
    MAINTENANCE = "maintenance"


class OutageSeverity(StrEnum):
    """Severity levels for outage incidents."""

    CRITICAL = "critical"
    MAJOR = "major"
    MINOR = "minor"
    WARNING = "warning"


class ServiceType(StrEnum):
    """Types of business services that depend on NAS infrastructure."""

    INTERNET = "internet"
    HOTSPOT = "hotspot"
    RADIUS_AUTH = "radius_auth"
    MONITORING = "monitoring"
    VPN = "vpn"
    OTHER = "other"


class ServiceCriticality(StrEnum):
    """Criticality levels for business services."""

    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class DependencyType(StrEnum):
    """Type of dependency a service has on a NAS device."""

    REQUIRED = "required"
    SUPPORTING = "supporting"


class ImpactLevel(StrEnum):
    """Impact level of an outage on a service."""

    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    NONE = "none"


class AnnotationAction(StrEnum):
    """Types of manual annotation actions on an outage."""

    ACKNOWLEDGED = "acknowledged"
    RESOLVED = "resolved"
    ANNOTATED = "annotated"
    OVERRIDE_CAUSE = "override_cause"
    OVERRIDE_SEVERITY = "override_severity"


# ═══════════════════════════════════════════════════════════════════════════════
# 1. nas_status_events — Immutable signal transition ledger
# ═══════════════════════════════════════════════════════════════════════════════


class NasStatusEvent(SQLModel, table=True):
    """Immutable record of every telemetry state transition per NAS per signal.

    Used as the canonical evidence base for outage detection and SLA calculation.
    Written by the background outage detector task that polls Redis channels.
    Each event is uniquely identified by event_fingerprint for deduplication.
    """

    __tablename__ = "nas_status_events"
    __table_args__ = {"comment": "Immutable signal transition ledger for NAS telemetry"}

    id: int | None = Field(
        default=None,
        sa_type=BigInteger,
        primary_key=True,
    )
    nas_id: int = Field(
        sa_type=Integer,
        foreign_key="nas.id",
        ondelete="CASCADE",
        index=True,
    )
    signal_source: str = Field(max_length=32)
    previous_state: str | None = Field(default=None, max_length=32)
    new_state: str = Field(max_length=32)
    observed_at: datetime = Field(sa_type=DateTime(timezone=True))
    ingested_at: datetime = Field(
        sa_type=DateTime(timezone=True),
        default_factory=utcnow,
        sa_column_kwargs={"server_default": None},  # set by DB now()
    )
    reason_code: str | None = Field(default=None, max_length=128)
    confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    evidence_json: dict[str, Any] = Field(
        default_factory=dict,
        sa_type=JSONB,
        sa_column_kwargs={"server_default": None},  # set by DB
    )
    event_fingerprint: str = Field(
        max_length=64,
        unique=True,
        description="SHA-256 dedup fingerprint",
    )


# ═══════════════════════════════════════════════════════════════════════════════
# 2. nas_outage_incidents — Outage lifecycle
# ═══════════════════════════════════════════════════════════════════════════════


class NasOutageIncident(SQLModel, table=True):
    """Tracks the lifecycle of a detected outage for a NAS device.

    An outage begins when a critical signal (default: ICMP) transitions
    to a non-healthy state and ends when all monitored signals recover.
    """

    __tablename__ = "nas_outage_incidents"
    __table_args__ = {"comment": "Outage lifecycle per NAS device"}

    id: int | None = Field(
        default=None,
        sa_type=BigInteger,
        primary_key=True,
    )
    nas_id: int = Field(
        sa_type=Integer,
        foreign_key="nas.id",
        ondelete="CASCADE",
        index=True,
    )
    opened_at: datetime = Field(sa_type=DateTime(timezone=True))
    closed_at: datetime | None = Field(default=None, sa_type=DateTime(timezone=True))
    duration_seconds: int | None = Field(default=None, sa_type=BigInteger)

    status: str = Field(
        max_length=20,
        default=OutageStatus.OPEN,
        sa_column_kwargs={"server_default": None},
    )
    severity: str = Field(
        max_length=20,
        default=OutageSeverity.MAJOR,
        sa_column_kwargs={"server_default": None},
    )
    primary_signal: str | None = Field(default=None, max_length=32)
    estimated_cause: str | None = Field(default=None, max_length=255)
    cause_confidence: float | None = Field(default=None, ge=0.0, le=1.0)

    evidence_json: dict[str, Any] = Field(
        default_factory=dict,
        sa_type=JSONB,
        sa_column_kwargs={"server_default": None},
    )
    correlation_id: str | None = Field(default=None, max_length=64)
    affected_sessions_count: int | None = Field(default=None, sa_type=Integer)
    sla_impact_seconds: int | None = Field(default=None, sa_type=BigInteger)
    maintenance_excluded_seconds: int = Field(
        default=0,
        sa_type=BigInteger,
        sa_column_kwargs={"server_default": None},
    )

    created_at: datetime = Field(
        sa_type=DateTime(timezone=True),
        default_factory=utcnow,
    )
    updated_at: datetime = Field(
        sa_type=DateTime(timezone=True),
        default_factory=utcnow,
        sa_column_kwargs={"onupdate": utcnow},
    )

    # Relationships
    annotations: list[NasOutageAnnotation] = Relationship(
        back_populates="outage",
        sa_relationship_kwargs={"lazy": "selectin"},
    )


# ═══════════════════════════════════════════════════════════════════════════════
# 3. service_catalog — Business services
# ═══════════════════════════════════════════════════════════════════════════════


class ServiceCatalog(SQLModel, table=True):
    """Defines business services that depend on NAS infrastructure.

    Each service has an SLA target (default: 99.9% international standard).
    Services are mapped to NAS devices via service_nas_dependencies.
    """

    __tablename__ = "service_catalog"
    __table_args__ = {"comment": "Business services depending on NAS infrastructure"}

    id: int | None = Field(default=None, primary_key=True)
    name: str = Field(max_length=128, unique=True)
    service_type: str = Field(
        max_length=32,
        default=ServiceType.OTHER,
        sa_column_kwargs={"server_default": None},
    )
    criticality: str = Field(
        max_length=16,
        default=ServiceCriticality.MEDIUM,
        sa_column_kwargs={"server_default": None},
    )
    sla_target_pct: float = Field(
        default=99.9,
        ge=0.0,
        le=100.0,
        sa_column_kwargs={"server_default": None},
        description="International standard SLA target (default 99.9%)",
    )
    description: str | None = Field(default=None, sa_type=Text)
    owner: str | None = Field(default=None, max_length=128)
    is_active: bool = Field(default=True)
    created_at: datetime = Field(
        sa_type=DateTime(timezone=True),
        default_factory=utcnow,
    )
    updated_at: datetime = Field(
        sa_type=DateTime(timezone=True),
        default_factory=utcnow,
        sa_column_kwargs={"onupdate": utcnow},
    )


# ═══════════════════════════════════════════════════════════════════════════════
# 4. service_nas_dependencies — Service-to-NAS mapping
# ═══════════════════════════════════════════════════════════════════════════════


class ServiceNasDependency(SQLModel, table=True):
    """Maps a business service to the NAS devices it depends on.

    A service may depend on multiple NAS devices with varying criticality.
    """

    __tablename__ = "service_nas_dependencies"
    __table_args__ = {"comment": "Service-to-NAS dependency mapping"}

    id: int | None = Field(default=None, primary_key=True)
    service_id: int = Field(
        sa_type=Integer,
        foreign_key="service_catalog.id",
        ondelete="CASCADE",
    )
    nas_id: int = Field(
        sa_type=Integer,
        foreign_key="nas.id",
        ondelete="CASCADE",
    )
    dependency_type: str = Field(
        max_length=20,
        default=DependencyType.REQUIRED,
        sa_column_kwargs={"server_default": None},
    )
    is_required: bool = Field(default=True)
    created_at: datetime = Field(
        sa_type=DateTime(timezone=True),
        default_factory=utcnow,
    )


# ═══════════════════════════════════════════════════════════════════════════════
# 5. nas_outage_service_impacts — Outage impact on services
# ═══════════════════════════════════════════════════════════════════════════════


class NasOutageServiceImpact(SQLModel, table=True):
    """Records which services were impacted by a specific outage.

    Created when an outage is detected and relevant service dependencies exist.
    """

    __tablename__ = "nas_outage_service_impacts"
    __table_args__ = {"comment": "Outage impact on business services"}

    id: int | None = Field(
        default=None,
        sa_type=BigInteger,
        primary_key=True,
    )
    outage_id: int = Field(
        sa_type=Integer,
        foreign_key="nas_outage_incidents.id",
        ondelete="CASCADE",
    )
    service_id: int = Field(
        sa_type=Integer,
        foreign_key="service_catalog.id",
        ondelete="CASCADE",
    )
    impact_level: str = Field(
        max_length=16,
        default=ImpactLevel.HIGH,
        sa_column_kwargs={"server_default": None},
    )
    started_at: datetime = Field(sa_type=DateTime(timezone=True))
    ended_at: datetime | None = Field(default=None, sa_type=DateTime(timezone=True))
    duration_seconds: int | None = Field(default=None, sa_type=BigInteger)


# ═══════════════════════════════════════════════════════════════════════════════
# 6. nas_outage_annotations — Audit trail for manual changes
# ═══════════════════════════════════════════════════════════════════════════════


class NasOutageAnnotation(SQLModel, table=True):
    # ============================================================
    # CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
    # ============================================================
    # [DATE: 2026-09-05] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE      : Align the annotation FK model with append-only audit storage.
    # REASON      : A cascading parent delete contradicts immutable audit evidence.
    # RISK        : Parent deletion with retained annotations will be rejected.
    # MITIGATION  : The migration uses a lock timeout and has an explicit downgrade.
    # TESTING     : Model contract and post-migration database verification.
    # APPROVAL    : Pending explicit migration-execution approval.
    # REF         : NAS-DETAIL-SLA-AUDIT-INTEGRITY-2026-09-05
    # ============================================================
    """Audit trail for every manual action on an outage incident.

    Every change (acknowledge, resolve, annotate, override) is recorded
    immutably with the previous and new values for full auditability.
    """

    __tablename__ = "nas_outage_annotations"
    __table_args__ = {"comment": "Audit trail for manual outage changes"}

    id: int | None = Field(
        default=None,
        sa_type=BigInteger,
        primary_key=True,
    )
    outage_id: int = Field(
        sa_type=Integer,
        foreign_key="nas_outage_incidents.id",
        ondelete="RESTRICT",
    )
    action: str = Field(max_length=32)
    annotation: str = Field(sa_type=Text)
    previous_value: str | None = Field(default=None, sa_type=Text)
    new_value: str | None = Field(default=None, sa_type=Text)
    created_by: str = Field(max_length=128)
    created_at: datetime = Field(
        sa_type=DateTime(timezone=True),
        default_factory=utcnow,
    )

    # Relationship back
    outage: NasOutageIncident = Relationship(back_populates="annotations")
