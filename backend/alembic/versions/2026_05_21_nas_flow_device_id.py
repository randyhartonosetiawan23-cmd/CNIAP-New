"""Add NAS device attribution to Rust flow aggregates.

Revision ID: 2026_05_21_nas_flow_device_id
Revises: 2026_05_19_radius_status
Create Date: 2026-05-21 00:00:00.000000
"""
from __future__ import annotations

from alembic import op

# revision identifiers, used by Alembic.
revision = "2026_05_21_nas_flow_device_id"
down_revision = "2026_05_19_radius_status"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # [2026-05-21] Codex
    # CHANGE  : Add device_id attribution columns and NAS read indexes to flow aggregates.
    # REASON  : Rust flow summaries and NAS channel health must query one normalized
    #           aggregate path without scanning unrelated exporter traffic.
    # IMPACT  : flow_stats_1min, flow_stats_5min, NAS flow summary API.
    # REF     : NAS-RUST-FLOW-ATTRIBUTION
    op.execute(
        "ALTER TABLE flow_stats_1min ADD COLUMN IF NOT EXISTS device_id INTEGER NOT NULL DEFAULT 0"
    )
    op.execute(
        "ALTER TABLE flow_stats_5min ADD COLUMN IF NOT EXISTS device_id INTEGER NOT NULL DEFAULT 0"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS idx_flow_stats_1min_device_time "
        "ON flow_stats_1min (device_id, time DESC)"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS idx_flow_stats_5min_device_time "
        "ON flow_stats_5min (device_id, time DESC)"
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS idx_flow_stats_5min_device_time")
    op.execute("DROP INDEX IF EXISTS idx_flow_stats_1min_device_time")
    op.execute("ALTER TABLE flow_stats_5min DROP COLUMN IF EXISTS device_id")
    op.execute("ALTER TABLE flow_stats_1min DROP COLUMN IF EXISTS device_id")
