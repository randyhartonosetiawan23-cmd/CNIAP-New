"""ensure NAS interface raw telemetry retention.

[DATE: 2026-07-16] [randyhartonosetiawan23@mhs.politala.ac.id]
CHANGE  : Restore the 30-day retention policy for raw NAS interface telemetry.
REASON  : Runtime inspection found no active policy even though durable daily/monthly audit aggregates depend on bounded raw storage.
IMPACT  : TimescaleDB raw telemetry retention; five-year daily aggregate and monthly audit ledger are preserved.
REF     : NAS-INTERFACE-AUDIT-PERSISTENCE-2026-07-16
"""

from collections.abc import Sequence

from alembic import op

revision: str = "2026_07_16_0100_nas_interface_audit_retention"
down_revision: str | None = "2026_07_07_0100_nas_interface_monthly_stats"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # ============================================================
    # 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    # ============================================================
    # [DATE: 2026-07-16] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE      : Add the missing 30-day Timescale retention policy for raw NAS interface telemetry.
    # REASON      : Unbounded raw telemetry growth risks disk exhaustion; long-term audit is retained in daily/monthly aggregates.
    # RISK        : Samples older than 30 days are deleted after the policy runs.
    # MITIGATION  : Daily aggregate has five-year retention and monthly audit buckets are persisted before expiration.
    # TESTING     : Migration policy inspection and monthly audit backfill required before deployment completion.
    # APPROVAL    : pending reviewer
    # REF         : NAS-INTERFACE-AUDIT-PERSISTENCE-2026-07-16
    # ============================================================
    op.execute(
        "SELECT add_retention_policy('nas_interface_telemetry', INTERVAL '30 days', if_not_exists => TRUE)",
    )


def downgrade() -> None:
    op.execute(
        "SELECT remove_retention_policy('nas_interface_telemetry', if_exists => TRUE)",
    )
