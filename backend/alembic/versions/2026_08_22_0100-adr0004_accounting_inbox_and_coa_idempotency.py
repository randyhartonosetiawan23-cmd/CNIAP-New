# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Expand-only schema for ADR-0004 Fase 4: durable accounting
#               event inbox table and CoA audit idempotency columns.
# REASON      : Policy dedup currently relies on a 10s Redis TTL that collapses
#               concurrent sessions and cannot survive redelivery windows;
#               CoA dispatch lacks a caller-supplied idempotency key, bounded
#               retry bookkeeping, and an explicit dispatch timestamp for
#               audit-before-dispatch ordering.
# RISK        : Low. New table plus nullable/defaulted additive columns only;
#               no existing column, writer, or reader is modified. Catalog
#               locks are brief (single ALTER TABLE statement).
# MITIGATION  : All statements are IF NOT EXISTS idempotent; downgrade is
#               non-destructive by design (matches repo convention for drifted
#               production databases).
# TESTING     : Alembic heads/graph check, offline SQL render, ORM import and
#               metadata assertions, ruff/mypy gates.
# APPROVAL    : Randy Hartono Setiawan
# REF         : docs/adr/0004-radius-session-identity-accounting-v2.md
# ============================================================

from collections.abc import Sequence

from alembic import op

revision: str = "2026_08_22_0100_adr0004_accounting_inbox_coa"
down_revision: str | None = "2026_07_28_0100_repair_device_status_telemetry"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # 1. Durable accounting event inbox: replaces TTL-only policy dedup at the
    #    Fase 5 switch; UNIQUE(event_id) makes broker redelivery a no-op.
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS radius_accounting_event_inbox (
            id BIGSERIAL PRIMARY KEY,
            event_id TEXT NOT NULL,
            source TEXT,
            routing_key TEXT,
            status TEXT NOT NULL DEFAULT 'received',
            received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            processed_at TIMESTAMPTZ
        );
        """,
    )
    op.execute(
        """
        CREATE UNIQUE INDEX IF NOT EXISTS
            uq_radius_accounting_event_inbox_event_id
            ON radius_accounting_event_inbox (event_id);
        """,
    )
    op.execute(
        """
        CREATE INDEX IF NOT EXISTS
            ix_radius_accounting_event_inbox_received_at
            ON radius_accounting_event_inbox (received_at);
        """,
    )

    # 2. CoA audit idempotency + dispatch ordering support.
    op.execute(
        """
        ALTER TABLE coa_audit
            ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
            ADD COLUMN IF NOT EXISTS retry_count INTEGER NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS dispatched_at TIMESTAMPTZ;
        """,
    )
    op.execute(
        """
        CREATE UNIQUE INDEX IF NOT EXISTS
            uq_coa_audit_idempotency_key
            ON coa_audit (idempotency_key)
            WHERE idempotency_key IS NOT NULL;
        """,
    )


def downgrade() -> None:
    # Non-destructive by design: these objects may already carry production
    # data on drifted databases, so an automated downgrade must not remove them.
    pass
