"""[2026-07-07] randyhartonosetiawan23@mhs.politala.ac.id
CHANGE  : Add nas_interface_monthly_stats table for persisted monthly interface aggregates.
REASON  : Monthly analytics was computed on-the-fly from raw telemetry each request; this persists it.
IMPACT  : NAS interface monthly ledger, backend analytics performance, data durability.
REF     : NAS-INTERFACE-MONTHLY-STATS-2026-07-07
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "2026_07_07_0100_nas_interface_monthly_stats"
down_revision: Union[str, None] = "2026_07_03_add_nas_outage_audit"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # [2026-07-07] randyhartonosetiawan23@mhs.politala.ac.id
    # CHANGE  : Create nas_interface_monthly_stats table for persisted monthly aggregates.
    # REASON  : Monthly analytics was recomputed from raw telemetry each request, wasting CPU and risking data loss.
    # IMPACT  : NAS interface monthly ledger, backend analytics, CSV export.
    # REF     : NAS-INTERFACE-MONTHLY-STATS-2026-07-07
    op.execute("""
        CREATE TABLE IF NOT EXISTS nas_interface_monthly_stats (
            id SERIAL PRIMARY KEY,
            nas_id INTEGER NOT NULL REFERENCES nas(id) ON DELETE CASCADE,
            interface_index INTEGER NOT NULL,
            interface_name VARCHAR(64),
            year INTEGER NOT NULL,
            month INTEGER NOT NULL,
            total_bytes_in BIGINT NOT NULL DEFAULT 0,
            total_bytes_out BIGINT NOT NULL DEFAULT 0,
            avg_throughput_in_mbps DOUBLE PRECISION NOT NULL DEFAULT 0,
            avg_throughput_out_mbps DOUBLE PRECISION NOT NULL DEFAULT 0,
            peak_throughput_in_mbps DOUBLE PRECISION NOT NULL DEFAULT 0,
            peak_throughput_out_mbps DOUBLE PRECISION NOT NULL DEFAULT 0,
            avg_utilization_pct DOUBLE PRECISION NOT NULL DEFAULT 0,
            peak_utilization_pct DOUBLE PRECISION NOT NULL DEFAULT 0,
            sample_count INTEGER NOT NULL DEFAULT 0,
            first_sample_at TIMESTAMPTZ,
            last_sample_at TIMESTAMPTZ,
            source VARCHAR(32) NOT NULL DEFAULT 'counter_delta',
            computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    """)

    # Unique constraint for upsert behavior
    op.execute("""
        ALTER TABLE nas_interface_monthly_stats
        ADD CONSTRAINT uq_nas_interface_monthly
        UNIQUE (nas_id, interface_index, year, month)
    """)

    # Indexes for fast queries
    op.execute("""
        CREATE INDEX idx_nas_interface_monthly_nas_year
        ON nas_interface_monthly_stats (nas_id, year DESC, month DESC)
    """)
    op.execute("""
        CREATE INDEX idx_nas_interface_monthly_iface_year
        ON nas_interface_monthly_stats (nas_id, interface_index, year DESC, month DESC)
    """)
    op.execute("""
        CREATE INDEX idx_nas_interface_monthly_computed
        ON nas_interface_monthly_stats (computed_at DESC)
    """)


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS nas_interface_monthly_stats CASCADE")
