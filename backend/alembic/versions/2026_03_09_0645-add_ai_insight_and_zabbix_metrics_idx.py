"""Add ai_insight column to monitoring_alerts and add DeviceMetrics source tag index.

This migration adds two changes:
1. `ai_insight` TEXT column to `monitoring_alerts` — stores ML/AI-generated analysis
   (can be populated by any non-LLM algorithm, anomaly detector, or rule engine).
2. Part-index on `device_metrics.extra` JSONB column to accelerate queries
   that filter by `extra->>'source' = 'zabbix_sync'` from the new ML pipeline task.

Revision ID: add_ai_insight_and_zabbix_metrics_idx
Revises: add_missing_automation_topology
Create Date: 2026-03-09 06:45:00.000000
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers
revision: str = "add_ai_insight_zbx_idx"
down_revision: Union[str, None] = "add_missing_automation_topology"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # =========================================================================
    # 1. Add ai_insight column to monitoring_alerts
    #
    #    Nullable TEXT — populated asynchronously by background workers.
    #    Intentionally has no max_length constraint so any analysis format fits.
    # =========================================================================
    op.execute("""
        ALTER TABLE monitoring_alerts
        ADD COLUMN IF NOT EXISTS ai_insight TEXT;
    """)

    op.execute("""
        COMMENT ON COLUMN monitoring_alerts.ai_insight IS
            'AI/ML-generated Root Cause Analysis or anomaly insight text, '
            'populated by background workers (non-LLM). NULL = not yet analyzed.';
    """)

    # =========================================================================
    # 2. Partial GIN index on device_metrics.extra for fast Zabbix source lookups
    #
    #    The sync_zabbix_metrics_task stamps records with extra->>'source' = 'zabbix_sync'.
    #    This index allows fast queries like:
    #      WHERE extra->>'source' = 'zabbix_sync' AND time >= :cutoff
    # =========================================================================
    op.execute("""
        CREATE INDEX IF NOT EXISTS idx_device_metrics_zabbix_source
        ON device_metrics USING gin (extra)
        WHERE extra->>'source' = 'zabbix_sync';
    """)


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS idx_device_metrics_zabbix_source;")
    op.execute("ALTER TABLE monitoring_alerts DROP COLUMN IF EXISTS ai_insight;")
