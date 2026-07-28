# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-07-28] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Repair missing additive device_status telemetry columns in migration history.
# REASON      : Runtime models and Rust SQL referenced columns absent on fresh Alembic reconstruction.
# RISK        : Brief catalog locks while PostgreSQL adds nullable columns.
# MITIGATION  : Uses ADD COLUMN IF NOT EXISTS; existing data and writers remain compatible.
# TESTING     : Alembic graph/SQL compile, schema inspection, and runtime health checks required.
# APPROVAL    : Pending repository review.
# REF         : CNIAP-0155
# ============================================================

from collections.abc import Sequence

from alembic import op

revision: str = "2026_07_28_0100_repair_device_status_telemetry"
down_revision: str | None = "2026_07_22_0100_add_nas_guest_profile_fk"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        ALTER TABLE device_status
            ADD COLUMN IF NOT EXISTS latency_ms DOUBLE PRECISION,
            ADD COLUMN IF NOT EXISTS packet_loss DOUBLE PRECISION,
            ADD COLUMN IF NOT EXISTS availability_pct DOUBLE PRECISION,
            ADD COLUMN IF NOT EXISTS traffic_in_bps BIGINT,
            ADD COLUMN IF NOT EXISTS traffic_out_bps BIGINT;
        """,
    )


def downgrade() -> None:
    # Non-destructive by design: these columns may predate this repair on drifted
    # production databases, so an automated downgrade must not remove live data.
    pass
