"""[2026-07-17] CNIAP-NAS-DAILY-LEDGER-V2
CHANGE  : Add durable daily byte ledger for NAS interface traffic.
REASON  : Monthly totals currently recompute from raw telemetry which breaks after 30-day retention.
          A finalized daily ledger ensures monthly = SUM(daily) survives raw deletion.
IMPACT  : nas_interface_daily_usage_v2 table, monthly aggregation, CSV export, SLA calculation.
REF     : ADR-001-nas-read-model-v2-daily-ledger
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "2026_07_17_0100_nas_daily_usage_ledger_v2"
down_revision: Union[str, None] = "2026_07_16_0100_nas_interface_audit_retention"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ============================================================
    # [2026-07-17] CNIAP-NAS-DAILY-LEDGER-V2
    # CHANGE      : Create nas_interface_daily_usage_v2 table.
    # REASON      : Durable daily byte ledger; monthly = SUM(daily) after finalization.
    # RISK        : Low — additive table, no existing data modified.
    # MITIGATION  : Old nas_interface_daily_stats kept during transition.
    # REF         : ADR-001-nas-read-model-v2-daily-ledger
    # ============================================================
    op.execute("""
        CREATE TABLE IF NOT EXISTS nas_interface_daily_usage_v2 (
            nas_id          INTEGER NOT NULL REFERENCES nas(id) ON DELETE CASCADE,
            interface_index INTEGER NOT NULL,
            day_bucket      TIMESTAMPTZ NOT NULL,

            -- Byte counters (durable, finalized)
            total_bytes_in  BIGINT NOT NULL DEFAULT 0,
            total_bytes_out BIGINT NOT NULL DEFAULT 0,

            -- Throughput (bps)
            avg_throughput_in_bps  DOUBLE PRECISION NOT NULL DEFAULT 0,
            avg_throughput_out_bps DOUBLE PRECISION NOT NULL DEFAULT 0,
            peak_throughput_in_bps DOUBLE PRECISION NOT NULL DEFAULT 0,
            peak_throughput_out_bps DOUBLE PRECISION NOT NULL DEFAULT 0,
            avg_utilization_pct    DOUBLE PRECISION NOT NULL DEFAULT 0,
            peak_utilization_pct   DOUBLE PRECISION NOT NULL DEFAULT 0,

            -- Sample metadata
            sample_count     INTEGER NOT NULL DEFAULT 0,
            expected_samples INTEGER NOT NULL DEFAULT 288,
            coverage_seconds INTEGER NOT NULL DEFAULT 0,
            first_sample_at  TIMESTAMPTZ,
            last_sample_at   TIMESTAMPTZ,

            -- Counter anomaly detection
            reset_count  INTEGER NOT NULL DEFAULT 0,
            wrap_count   INTEGER NOT NULL DEFAULT 0,

            -- Quality and provenance
            quality_state       VARCHAR(20) NOT NULL DEFAULT 'partial',
            calculation_version VARCHAR(10) NOT NULL DEFAULT 'v1',
            source              VARCHAR(30) NOT NULL DEFAULT 'raw_telemetry',

            -- Finalization
            finalized_at TIMESTAMPTZ,

            PRIMARY KEY (nas_id, interface_index, day_bucket)
        )
    """)

    # Indexes for aggregation queries
    op.execute("""
        CREATE INDEX idx_daily_usage_v2_day_bucket
        ON nas_interface_daily_usage_v2 (day_bucket DESC)
    """)
    op.execute("""
        CREATE INDEX idx_daily_usage_v2_nas_day
        ON nas_interface_daily_usage_v2 (nas_id, day_bucket DESC)
    """)
    op.execute("""
        CREATE INDEX idx_daily_usage_v2_unfinalized
        ON nas_interface_daily_usage_v2 (day_bucket)
        WHERE finalized_at IS NULL
    """)

    # Add comment for clarity
    op.execute("""
        COMMENT ON TABLE nas_interface_daily_usage_v2 IS
        'Durable daily byte ledger. finalized_at IS NULL = current day (mutable). '
        'Monthly stats should SUM this table, never recompute from raw telemetry.'
    """)


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS nas_interface_daily_usage_v2 CASCADE")
