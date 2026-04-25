# NOTE: strictly no '' for SQLModel compatibility
"""
Alert Escalation Rules Model.

Defines escalation tiers for monitoring alerts.
When alert remains unacknowledged, escalate to next tier.
"""

from datetime import UTC, datetime
from enum import StrEnum

from sqlalchemy import Column, DateTime, text
from sqlalchemy import String as SaString
from sqlalchemy.dialects.postgresql import ARRAY
from sqlmodel import Field, SQLModel

from app.core.models.base import VersionedModelMixin


def utcnow() -> datetime:
    return datetime.now(UTC)


class EscalationLevel(StrEnum):
    """Escalation priority levels."""

    L1 = "l1"  # First response - e.g., NOC team
    L2 = "l2"  # Second tier - e.g., Senior engineer
    L3 = "l3"  # Third tier - e.g., Manager
    L4 = "l4"  # Critical - e.g., CTO/Director


class EscalationRule(SQLModel, VersionedModelMixin, table=True):
    """
    Alert Escalation Rule Configuration.

    Defines who to notify and when for each severity level.
    """

    __tablename__ = "escalation_rules"

    id: int | None = Field(default=None, primary_key=True)

    name: str = Field(
        max_length=100,
        unique=True,
        index=True,
        description="Rule name, e.g., 'Critical Device Down'",
    )

    description: str | None = Field(default=None, max_length=500)

    # Trigger conditions
    severity_filter: list[str] = Field(
        default_factory=list,
        sa_column=Column(ARRAY(SaString), server_default=text("'{}'::text[]")),
        description="Alert severities that trigger this rule",
    )

    source_filter: list[str] = Field(
        default_factory=list,
        sa_column=Column(ARRAY(SaString), server_default=text("'{}'::text[]")),
        description="Alert sources (zabbix, internal, etc.)",
    )

    # Escalation timing (in minutes)
    l1_delay_minutes: int = Field(
        default=0,
        ge=0,
        description="Minutes before L1 notification (0 = immediate)",
    )
    l2_delay_minutes: int = Field(
        default=15,
        ge=0,
        description="Minutes before L2 escalation",
    )
    l3_delay_minutes: int = Field(
        default=60,
        ge=0,
        description="Minutes before L3 escalation",
    )
    l4_delay_minutes: int = Field(
        default=240,
        ge=0,
        description="Minutes before L4 escalation (critical)",
    )

    # Notification targets (email addresses or user IDs)
    l1_contacts: list[str] = Field(
        default_factory=list,
        sa_column=Column(ARRAY(SaString), server_default=text("'{}'::text[]")),
    )
    l2_contacts: list[str] = Field(
        default_factory=list,
        sa_column=Column(ARRAY(SaString), server_default=text("'{}'::text[]")),
    )
    l3_contacts: list[str] = Field(
        default_factory=list,
        sa_column=Column(ARRAY(SaString), server_default=text("'{}'::text[]")),
    )
    l4_contacts: list[str] = Field(
        default_factory=list,
        sa_column=Column(ARRAY(SaString), server_default=text("'{}'::text[]")),
    )

    # Status
    is_active: bool = Field(default=True, index=True)

    # Audit
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )
    created_by: str | None = Field(default=None, max_length=64)


class AlertEscalation(SQLModel, VersionedModelMixin, table=True):
    """
    Tracks escalation state for individual alerts.
    """

    __tablename__ = "alert_escalations"

    id: int | None = Field(default=None, primary_key=True)

    alert_id: int = Field(index=True, description="FK to monitoring_alerts")
    rule_id: int = Field(index=True, description="FK to escalation_rules")

    current_level: EscalationLevel = Field(
        default=EscalationLevel.L1,
        description="Current escalation level",
    )

    # Timestamps for each escalation
    l1_notified_at: datetime | None = Field(default=None)
    l2_notified_at: datetime | None = Field(default=None)
    l3_notified_at: datetime | None = Field(default=None)
    l4_notified_at: datetime | None = Field(default=None)

    # Tracking
    is_resolved: bool = Field(default=False, index=True)
    resolved_at: datetime | None = Field(default=None)

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )
