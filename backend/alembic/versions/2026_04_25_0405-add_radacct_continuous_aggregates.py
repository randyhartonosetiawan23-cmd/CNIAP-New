"""add radacct continuous aggregates

Revision ID: 6f3a7e8b9c0d
Revises: c79e581aec68
Create Date: 2026-04-25 04:05:00.000000+00:00
"""
from __future__ import annotations

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = '6f3a7e8b9c0d'
down_revision: str | None = 'c79e581aec68'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """
    Create Continuous Aggregates for RADIUS accounting.
    """
    # 1. Ensure TimescaleDB extension is present (should be)
    # op.execute("CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;")

    # Timescale continuous aggregate DDL must run outside transaction blocks.
    with op.get_context().autocommit_block():
        # 2. Create the Hourly Continuous Aggregate
        op.execute("""
        CREATE MATERIALIZED VIEW IF NOT EXISTS radacct_hourly_usage
        WITH (timescaledb.continuous) AS
        SELECT time_bucket('1 hour', acctstarttime) AS bucket,
               username,
               SUM(COALESCE(acctinputoctets, 0)) as input_octets,
               SUM(COALESCE(acctoutputoctets, 0)) as output_octets,
               SUM(COALESCE(acctsessiontime, 0)) as session_time
        FROM radacct
        GROUP BY bucket, username;
        """)

        # 3. Add refresh policy (idempotent + valid 2-bucket window)
        op.execute("""
        SELECT remove_continuous_aggregate_policy(
            'radacct_hourly_usage',
            if_exists => TRUE
        );
        """)
        op.execute("""
        SELECT add_continuous_aggregate_policy('radacct_hourly_usage',
            start_offset => INTERVAL '3 hours',
            end_offset => INTERVAL '1 hour',
            schedule_interval => INTERVAL '1 hour');
        """)

        # 4. Create the Daily Materialized View (portable, no Timescale cagg constraints)
        op.execute("""
        CREATE MATERIALIZED VIEW IF NOT EXISTS radacct_daily_usage
        AS
        SELECT time_bucket('1 day', acctstarttime) AS bucket,
               username,
               SUM(COALESCE(acctinputoctets, 0)) as input_octets,
               SUM(COALESCE(acctoutputoctets, 0)) as output_octets,
               SUM(COALESCE(acctsessiontime, 0)) as session_time
        FROM radacct
        GROUP BY bucket, username;
        """)


def downgrade() -> None:
    """
    Remove Continuous Aggregates.
    """
    op.execute("DROP MATERIALIZED VIEW IF EXISTS radacct_daily_usage CASCADE;")
    op.execute("DROP MATERIALIZED VIEW IF EXISTS radacct_hourly_usage CASCADE;")
