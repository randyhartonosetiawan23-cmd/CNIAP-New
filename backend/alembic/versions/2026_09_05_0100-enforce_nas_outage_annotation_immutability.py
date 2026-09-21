# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-05] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Make the NAS outage annotation ledger append-only and prevent
#               parent deletion from erasing audit evidence.
# REASON      : The model promised immutable annotations while its foreign key
#               cascaded deletion and the database had no write-protection trigger.
# RISK        : The FK replacement briefly locks the small audit table; deletion
#               of an incident with annotations will be rejected after upgrade.
# MITIGATION  : Five-second lock timeout, transactional DDL, source backup, and
#               explicit migration-execution approval before any restart.
# TESTING     : Model contract regression, rerunnable DDL contract, Alembic
#               upgrade, and post-upgrade database trigger verification.
# APPROVAL    : User approved migration execution on 2026-09-21.
# REF         : NAS-DETAIL-SLA-AUDIT-INTEGRITY-2026-09-05
# ============================================================

"""Enforce append-only storage for NAS outage audit annotations."""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op

revision: str = "2026_09_05_outage_annotation_immutable"
down_revision: str | None = "2026_09_04_device_status_traffic_bigint"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_FK_NAME = "nas_outage_annotations_outage_id_fkey"
_TRIGGER_NAME = "trg_nas_outage_annotations_append_only"
_FUNCTION_NAME = "prevent_nas_outage_annotation_mutation"


def upgrade() -> None:
    """Reject annotation mutation and preserve audit records with their parent."""
    op.execute("SET LOCAL lock_timeout = '5s'")
    op.execute("SET LOCAL statement_timeout = '30s'")
    op.drop_constraint(_FK_NAME, "nas_outage_annotations", type_="foreignkey")
    op.create_foreign_key(
        _FK_NAME,
        "nas_outage_annotations",
        "nas_outage_incidents",
        ["outage_id"],
        ["id"],
        ondelete="RESTRICT",
    )
    op.execute(
        f"""
        CREATE OR REPLACE FUNCTION {_FUNCTION_NAME}()
        RETURNS trigger
        LANGUAGE plpgsql
        AS $$
        BEGIN
            RAISE EXCEPTION 'nas_outage_annotations is append-only'
                USING ERRCODE = '55000';
        END;
        $$
        """,
    )

    # Existing deployments may have the target DDL without the Alembic stamp.
    op.execute(
        f"DROP TRIGGER IF EXISTS {_TRIGGER_NAME} ON nas_outage_annotations",
    )
    op.execute(
        f"""
        CREATE TRIGGER {_TRIGGER_NAME}
        BEFORE UPDATE OR DELETE ON nas_outage_annotations
        FOR EACH ROW
        EXECUTE FUNCTION {_FUNCTION_NAME}()
        """,
    )


def downgrade() -> None:
    """Remove append-only enforcement and restore the legacy FK action."""
    op.execute(f"DROP TRIGGER {_TRIGGER_NAME} ON nas_outage_annotations")
    op.execute(f"DROP FUNCTION {_FUNCTION_NAME}()")
    op.drop_constraint(_FK_NAME, "nas_outage_annotations", type_="foreignkey")
    op.create_foreign_key(
        _FK_NAME,
        "nas_outage_annotations",
        "nas_outage_incidents",
        ["outage_id"],
        ["id"],
        ondelete="CASCADE",
    )
