"""Tune flow_stats_hourly continuous aggregate refresh policy.

Revision ID: 2026_06_14_tune_flow_stats_hourly_refresh
Revises: 2026_06_10_add_anomaly_fp_fingerprint
Create Date: 2026-06-14 19:45:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op

revision: str = "2026_06_14_tune_flow_stats_hourly_refresh"
down_revision: str | None = "2026_06_10_add_anomaly_fp_fingerprint"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # [2026-06-14] OpenCode
    # CHANGE  : Refresh flow_stats_hourly every 5 minutes with a 5-minute end offset.
    # REASON  : Larger offsets left a real-time raw tail for Rust prediction reads near hour boundaries.
    # IMPACT  : Timescale refresh job cadence and /api/v1/predictions query latency.
    with op.get_context().autocommit_block():
        op.execute(
            """
            SELECT remove_continuous_aggregate_policy('flow_stats_hourly', if_exists => TRUE);
            """,
        )
        op.execute(
            """
            SELECT add_continuous_aggregate_policy('flow_stats_hourly',
                start_offset => INTERVAL '7 days',
                end_offset => INTERVAL '5 minutes',
                schedule_interval => INTERVAL '5 minutes',
                if_not_exists => TRUE);
            """,
        )
        op.execute(
            """
            CALL refresh_continuous_aggregate(
                'flow_stats_hourly',
                now() - INTERVAL '2 days',
                now()
            );
            """,
        )


def downgrade() -> None:
    # [2026-06-14] OpenCode
    # CHANGE  : Restore the previous 1-hour continuous aggregate policy.
    # REASON  : Keep rollback behavior aligned with the original aggregate migration.
    # IMPACT  : Timescale refresh job cadence and Rust prediction read latency.
    with op.get_context().autocommit_block():
        op.execute(
            """
            SELECT remove_continuous_aggregate_policy('flow_stats_hourly', if_exists => TRUE);
            """,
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
