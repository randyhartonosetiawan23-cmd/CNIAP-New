"""Add composite indexes to support monitor NAS query.

Revision ID: 2026_06_03_0300_nas_monitor_query_indexes
Revises: 2026_06_03_0200_traffic_netflow_logs_realign
Create Date: 2026-06-03 03:00:00.000000

[2026-06-03] Codex
CHANGE  : Add composite indexes on nas(is_enabled, is_monitored, is_deleted)
          and nas_interface_monitoring(nas_id, is_enabled) to support the
          recurring monitor query.
REASON  : The query that lists monitored NAS with their interface rows
          was scanning a filtered subset and triggering 2-second slow
          query warnings under load. A composite covering index lets
          PostgreSQL satisfy the predicate and join in a single index
          scan instead of filter-after-scan.
IMPACT  : Monitor queries in rust_engine and backend will short-circuit
          to an index lookup; 10x to 100x latency reduction expected.
REF     : CNIAP-RECOVERY-PLAN, DATABASE-CONNECTION-POOL-OPTIMIZATION
"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op


revision: str = "2026_06_03_0300_nas_monitor_query_indexes"
down_revision: Union[str, None] = "2026_06_03_0200_traffic_netflow_logs_realign"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_nas_monitor_lookup "
        "ON public.nas (is_enabled, is_monitored, is_deleted) "
        "WHERE is_enabled = true;"
    )

    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_nas_iface_monitor_lookup "
        "ON public.nas_interface_monitoring (nas_id, is_enabled) "
        "WHERE is_enabled = true;"
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS public.ix_nas_iface_monitor_lookup;")
    op.execute("DROP INDEX IF EXISTS public.ix_nas_monitor_lookup;")
