"""add nas_interface_daily_stats continuous aggregate

Revision ID: 2026_06_01_nas_interface_daily_stats
Revises: 2026_05_21_nas_flow_device_id
Create Date: 2026-06-01 09:00:00.000000

[DATA INTEGRITY] Alembic Migration - Auto-generated Template
* Review ALL changes before applying to production
* Ensure proper backup before execution
* Test migration on staging environment first
* Monitor execution time for large tables
"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
import sqlmodel

# revision identifiers, used by Alembic.
revision: str = '2026_06_01_nas_interface_daily_stats'
down_revision: Union[str, None] = '2026_05_21_nas_flow_device_id'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # [2026-06-01] Codex
    # CHANGE  : Add a long-range daily continuous aggregate for NAS interface telemetry.
    # REASON  : The raw nas_interface_telemetry hypertable retains only 30 days, but the NAS ledger UI needs 365-day history.
    # IMPACT  : nas_interface_daily_stats, NAS port analytics endpoint, maintenance refresh jobs.
    # REF     : docs/architecture/inter_service_contracts.md
    with op.get_context().autocommit_block():
        op.execute(
            """
            CREATE MATERIALIZED VIEW IF NOT EXISTS nas_interface_daily_stats
            WITH (timescaledb.continuous) AS
            SELECT
                time_bucket('1 day', timestamp) AS day_bucket,
                nas_id,
                interface_index,
                AVG(throughput_in_bps) AS avg_in_bps,
                AVG(throughput_out_bps) AS avg_out_bps,
                MAX(bandwidth_utilization_pct) AS peak_utilization_pct
            FROM nas_interface_telemetry
            GROUP BY day_bucket, nas_id, interface_index
            WITH NO DATA;
            """,
        )
        op.execute(
            "ALTER MATERIALIZED VIEW nas_interface_daily_stats SET (timescaledb.materialized_only = false)"
        )
        op.execute(
            "CREATE INDEX IF NOT EXISTS ix_nas_interface_daily_stats_day_nas_iface "
            "ON nas_interface_daily_stats (day_bucket DESC, nas_id, interface_index)"
        )
        op.execute(
            "CREATE INDEX IF NOT EXISTS ix_nas_interface_daily_stats_nas_day "
            "ON nas_interface_daily_stats (nas_id, day_bucket DESC)"
        )
        op.execute(
            "CREATE INDEX IF NOT EXISTS ix_nas_interface_daily_stats_iface_day "
            "ON nas_interface_daily_stats (nas_id, interface_index, day_bucket DESC)"
        )
        op.execute(
            """
            SELECT add_continuous_aggregate_policy('nas_interface_daily_stats',
                start_offset => INTERVAL '30 days',
                end_offset => INTERVAL '1 hour',
                schedule_interval => INTERVAL '1 hour',
                if_not_exists => TRUE);
            """,
        )
        op.execute(
            "ALTER MATERIALIZED VIEW nas_interface_daily_stats SET (timescaledb.compress = true)"
        )
        op.execute(
            "SELECT add_compression_policy('nas_interface_daily_stats', INTERVAL '90 days', if_not_exists => TRUE)"
        )
        op.execute(
            "SELECT add_retention_policy('nas_interface_daily_stats', INTERVAL '5 years', if_not_exists => TRUE)"
        )
        op.execute(
            "CALL refresh_continuous_aggregate('nas_interface_daily_stats', now() - INTERVAL '30 days', now())"
        )


def downgrade() -> None:
    # [2026-06-01] Codex
    # CHANGE  : Remove the NAS interface daily continuous aggregate.
    # REASON  : Roll back the long-range ledger layer if staging validation fails.
    # IMPACT  : nas_interface_daily_stats and NAS port analytics long-range reads.
    # REF     : docs/architecture/inter_service_contracts.md
    with op.get_context().autocommit_block():
        op.execute("DROP MATERIALIZED VIEW IF EXISTS nas_interface_daily_stats CASCADE")
