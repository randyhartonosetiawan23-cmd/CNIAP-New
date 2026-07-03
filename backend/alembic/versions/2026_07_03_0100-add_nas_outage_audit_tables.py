"""add_nas_outage_audit_tables

Nas Outage Audit & SLA Phase 1 — Canonical outage ledger, service catalog,
service dependency mapping, outage-service impact, and annotation audit trail.

Revision ID: 2026_07_03_add_nas_outage_audit
Revises:     2026_06_14_tune_flow_stats_hourly_refresh
Create Date: 2026-07-03 01:00:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "2026_07_03_add_nas_outage_audit"
down_revision: Union[str, None] = "2026_06_14_tune_flow_stats_hourly_refresh"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ------------------------------------------------------------------
    # 1. nas_status_events — Immutable signal transition ledger
    #    Records every state transition per NAS per signal source.
    #    Used as the canonical evidence base for outage detection.
    # ------------------------------------------------------------------
    op.create_table(
        "nas_status_events",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column(
            "nas_id",
            sa.Integer(),
            sa.ForeignKey("nas.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column("signal_source", sa.String(32), nullable=False),
        # state: healthy|degraded|stale|inactive|unknown
        sa.Column("previous_state", sa.String(32), nullable=True),
        sa.Column("new_state", sa.String(32), nullable=False),
        sa.Column("observed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "ingested_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column("reason_code", sa.String(128), nullable=True),
        sa.Column("confidence", sa.Float(), nullable=True),  # 0.0–1.0
        sa.Column(
            "evidence_json",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        # Fingerprint for dedup: sha256(nas_id|signal_source|prev_state|new_state|observed_at)
        sa.Column("event_fingerprint", sa.String(64), nullable=False, unique=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_nas_status_events_nas_signal_observed",
        "nas_status_events",
        ["nas_id", "signal_source", sa.text("observed_at DESC")],
        postgresql_using="btree",
    )

    # ------------------------------------------------------------------
    # 2. nas_outage_incidents — Outage lifecycle
    #    Tracks open/closed/acknowledged/maintenance status per NAS.
    # ------------------------------------------------------------------
    op.create_table(
        "nas_outage_incidents",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column(
            "nas_id",
            sa.Integer(),
            sa.ForeignKey("nas.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column("opened_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("duration_seconds", sa.BigInteger(), nullable=True),
        # status: open|closed|acknowledged|maintenance
        sa.Column(
            "status", sa.String(20), nullable=False, server_default=sa.text("'open'")
        ),
        # severity: critical|major|minor|warning
        sa.Column(
            "severity", sa.String(20), nullable=False, server_default=sa.text("'major'")
        ),
        # primary_signal: icmp|snmp|radius|flow|dns|zabbix
        sa.Column("primary_signal", sa.String(32), nullable=True),
        sa.Column("estimated_cause", sa.String(255), nullable=True),
        sa.Column("cause_confidence", sa.Float(), nullable=True),
        sa.Column(
            "evidence_json",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column("correlation_id", sa.String(64), nullable=True),
        sa.Column("affected_sessions_count", sa.Integer(), nullable=True),
        # SLA impact in seconds (maintenance always counted per policy)
        sa.Column("sla_impact_seconds", sa.BigInteger(), nullable=True),
        sa.Column(
            "maintenance_excluded_seconds",
            sa.BigInteger(),
            nullable=False,
            server_default=sa.text("0"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_nas_outage_incidents_nas_opened",
        "nas_outage_incidents",
        ["nas_id", sa.text("opened_at DESC")],
        postgresql_using="btree",
    )
    op.create_index(
        "ix_nas_outage_incidents_status_opened",
        "nas_outage_incidents",
        ["status", sa.text("opened_at DESC")],
        postgresql_using="btree",
    )

    # ------------------------------------------------------------------
    # 3. service_catalog — Business services
    #    Defines services that depend on NAS infrastructure.
    #    Each service has an SLA target (default 99.9% international standard).
    # ------------------------------------------------------------------
    op.create_table(
        "service_catalog",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("name", sa.String(128), nullable=False, unique=True),
        # service_type: internet|hotspot|radius_auth|monitoring|vpn|other
        sa.Column(
            "service_type",
            sa.String(32),
            nullable=False,
            server_default=sa.text("'other'"),
        ),
        # criticality: critical|high|medium|low
        sa.Column(
            "criticality",
            sa.String(16),
            nullable=False,
            server_default=sa.text("'medium'"),
        ),
        # International standard SLA: 99.9% (three nines)
        sa.Column(
            "sla_target_pct", sa.Float(), nullable=False, server_default=sa.text("99.9")
        ),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("owner", sa.String(128), nullable=True),
        sa.Column(
            "is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.PrimaryKeyConstraint("id"),
    )

    # ------------------------------------------------------------------
    # 4. service_nas_dependencies — Service-to-NAS mapping
    # ------------------------------------------------------------------
    op.create_table(
        "service_nas_dependencies",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column(
            "service_id",
            sa.Integer(),
            sa.ForeignKey("service_catalog.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "nas_id",
            sa.Integer(),
            sa.ForeignKey("nas.id", ondelete="CASCADE"),
            nullable=False,
        ),
        # dependency_type: required|supporting
        sa.Column(
            "dependency_type",
            sa.String(20),
            nullable=False,
            server_default=sa.text("'required'"),
        ),
        sa.Column(
            "is_required", sa.Boolean(), nullable=False, server_default=sa.text("true")
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("service_id", "nas_id", name="uq_service_nas_dep"),
    )
    op.create_index(
        "ix_service_nas_dependencies_nas_id", "service_nas_dependencies", ["nas_id"]
    )
    op.create_index(
        "ix_service_nas_dependencies_service_id",
        "service_nas_dependencies",
        ["service_id"],
    )

    # ------------------------------------------------------------------
    # 5. nas_outage_service_impacts — Outage impact on services
    # ------------------------------------------------------------------
    op.create_table(
        "nas_outage_service_impacts",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column(
            "outage_id",
            sa.BigInteger(),
            sa.ForeignKey("nas_outage_incidents.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "service_id",
            sa.Integer(),
            sa.ForeignKey("service_catalog.id", ondelete="CASCADE"),
            nullable=False,
        ),
        # impact_level: critical|high|medium|low|none
        sa.Column(
            "impact_level",
            sa.String(16),
            nullable=False,
            server_default=sa.text("'high'"),
        ),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("duration_seconds", sa.BigInteger(), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_outage_service_impacts_outage_id",
        "nas_outage_service_impacts",
        ["outage_id"],
    )
    op.create_index(
        "ix_outage_service_impacts_service_id",
        "nas_outage_service_impacts",
        ["service_id"],
    )

    # ------------------------------------------------------------------
    # 6. nas_outage_annotations — Audit trail for manual changes
    #    Every manual action (acknowledge, resolve, annotate, override)
    #    is recorded immutably with before/after values.
    # ------------------------------------------------------------------
    op.create_table(
        "nas_outage_annotations",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column(
            "outage_id",
            sa.BigInteger(),
            sa.ForeignKey("nas_outage_incidents.id", ondelete="CASCADE"),
            nullable=False,
        ),
        # action: acknowledged|resolved|annotated|override_cause|override_severity
        sa.Column("action", sa.String(32), nullable=False),
        sa.Column("annotation", sa.Text(), nullable=False),
        sa.Column("previous_value", sa.Text(), nullable=True),
        sa.Column("new_value", sa.Text(), nullable=True),
        sa.Column("created_by", sa.String(128), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_nas_outage_annotations_outage_id",
        "nas_outage_annotations",
        ["outage_id", sa.text("created_at DESC")],
        postgresql_using="btree",
    )


def downgrade() -> None:
    op.drop_table("nas_outage_annotations")
    op.drop_table("nas_outage_service_impacts")
    op.drop_table("service_nas_dependencies")
    op.drop_table("service_catalog")
    op.drop_table("nas_outage_incidents")
    op.drop_table("nas_status_events")
