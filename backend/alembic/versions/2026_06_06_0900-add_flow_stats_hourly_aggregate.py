"""add flow_stats_hourly continuous aggregate for prediction reads

Revision ID: 2026_06_06_flow_stats_hourly_aggregate
Revises: 2026_06_03_0400_flow_stats_interval_and_radius_sanitize
Create Date: 2026-06-06 09:00:00.000000
"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op

revision: str = "2026_06_06_flow_stats_hourly_aggregate"
down_revision: Union[str, None] = "2026_06_03_0400_flow_stats_interval_and_radius_sanitize"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # [2026-06-06] Codex
    # CHANGE  : Add a DEV prediction-read continuous aggregate for hourly flow bytes.
    # REASON  : /api/v1/predictions was still scanning flow_stats_5min directly for 24h history, which is far more expensive than reading a pre-aggregated hourly series.
    # IMPACT  : flow_stats_hourly internal view, Rust prediction history, Timescale refresh jobs.
    # REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
    with op.get_context().autocommit_block():
        op.execute(
            """
            CREATE MATERIALIZED VIEW IF NOT EXISTS flow_stats_hourly
            WITH (timescaledb.continuous) AS
            SELECT
                time_bucket('1 hour', time) AS hour_bucket,
                COALESCE(SUM(bytes), 0)::BIGINT AS total_bytes
            FROM flow_stats_5min
            GROUP BY hour_bucket
            WITH NO DATA;
            """,
        )
        op.execute(
            "ALTER MATERIALIZED VIEW flow_stats_hourly SET (timescaledb.materialized_only = false)"
        )
        op.execute(
            "CREATE INDEX IF NOT EXISTS ix_flow_stats_hourly_hour_bucket ON flow_stats_hourly (hour_bucket DESC)"
        )
        op.execute(
            """
            SELECT add_continuous_aggregate_policy('flow_stats_hourly',
                start_offset => INTERVAL '7 days',
                end_offset => INTERVAL '1 hour',
                schedule_interval => INTERVAL '1 hour',
                if_not_exists => TRUE);
            """,
        )
        op.execute(
            "CALL refresh_continuous_aggregate('flow_stats_hourly', now() - INTERVAL '2 days', now())"
        )


def downgrade() -> None:
    # [2026-06-06] Codex
    # CHANGE  : Drop the hourly prediction aggregate during rollback.
    # REASON  : Keep the migration reversible for DEV validation and staging drills.
    # IMPACT  : flow_stats_hourly internal view and related refresh policy jobs.
    # REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
    with op.get_context().autocommit_block():
        op.execute("DROP MATERIALIZED VIEW IF EXISTS flow_stats_hourly CASCADE")
