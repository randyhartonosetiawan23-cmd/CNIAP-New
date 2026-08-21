"""Durable accounting event inbox model (ADR-0004 Fase 4).

Backs the ``radius_accounting_event_inbox`` table created by migration
``2026_08_22_0100_adr0004_accounting_inbox_coa``. UNIQUE(event_id) turns broker
redelivery into a no-op so policy evaluation can switch from TTL-only dedup to
durable idempotency at the Fase 5 cutover without a schema change.

# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : New SQLModel RadiusAccountingEventInbox mirroring the expand-only
#               inbox table.
# REASON      : ADR-0004 requires durable event idempotency for the backend
#               accounting consumer.
# RISK        : Low. New table/model; nothing reads it until the Fase 5 switch.
# MITIGATION  : Disposable table; rebuildable by replaying events or pruning rows.
# TESTING     : Import + metadata assertions in backend gates; consumer integration
#               tests land with the Fase 5 durable-dedup switch.
# APPROVAL    : Randy Hartono Setiawan
# REF         : docs/adr/0004-radius-session-identity-accounting-v2.md
# ============================================================
"""

from datetime import datetime
from enum import StrEnum

from sqlalchemy import Column, DateTime, Index, Text, UniqueConstraint, text
from sqlmodel import Field, SQLModel

from app.domains.radius.models.radius_utils import utcnow


class InboxStatus(StrEnum):
    RECEIVED = "received"
    PROCESSED = "processed"


class RadiusAccountingEventInbox(SQLModel, table=True):
    """[ACCOUNTING] Durable dedup ledger for canonical accounting events."""

    __tablename__ = "radius_accounting_event_inbox"
    __table_args__ = (
        UniqueConstraint(
            "event_id",
            name="uq_radius_accounting_event_inbox_event_id",
        ),
        Index("ix_radius_accounting_event_inbox_received_at", "received_at"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # Deterministic ADR-0004 identity emitted by the Rust producer.
    event_id: str = Field(sa_column=Column(Text, nullable=False))

    source: str | None = Field(default=None, sa_column=Column(Text))
    routing_key: str | None = Field(default=None, sa_column=Column(Text))

    status: InboxStatus = Field(default=InboxStatus.RECEIVED, index=True)

    received_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )
    processed_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )


RadiusAccountingEventInbox.model_rebuild()
