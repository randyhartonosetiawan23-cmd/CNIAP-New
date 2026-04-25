"""add radacct continuous aggregates

Revision ID: 6f3a7e8b9c0d
Revises: c79e581aec68
Create Date: 2026-04-25 04:05:00.000000+00:00
"""
from __future__ import annotations

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '6f3a7e8b9c0d'
down_revision: Union[str, None] = 'c79e581aec68'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """
    Create Continuous Aggregates for RADIUS accounting.
    """
    # 1. Ensure TimescaleDB extension is present (should be)
    # op.execute("CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;")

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

    # 3. Add refresh policy (refresh every 1 hour, look back 2 hours)
    op.execute("""
    SELECT add_continuous_aggregate_policy('radacct_hourly_usage',
        start_offset => INTERVAL '2 hours',
        end_offset => INTERVAL '10 minutes',
        schedule_interval => INTERVAL '1 hour');
    """)

    # 4. Create the Daily Continuous Aggregate (based on Hourly for efficiency)
    op.execute("""
    CREATE MATERIALIZED VIEW IF NOT EXISTS radacct_daily_usage
    WITH (timescaledb.continuous) AS
    SELECT time_bucket('1 day', bucket) AS bucket,
           username,
           SUM(input_octets) as input_octets,
           SUM(output_octets) as output_octets,
           SUM(session_time) as session_time
    FROM radacct_hourly_usage
    GROUP BY bucket, username;
    """)

    # 5. Add refresh policy for daily
    op.execute("""
    SELECT add_continuous_aggregate_policy('radacct_daily_usage',
        start_offset => INTERVAL '2 days',
        end_offset => INTERVAL '1 hour',
        schedule_interval => INTERVAL '1 day');
    """)


def downgrade() -> None:
    """
    Remove Continuous Aggregates.
    """
    op.execute("DROP MATERIALIZED VIEW IF EXISTS radacct_daily_usage CASCADE;")
    op.execute("DROP MATERIALIZED VIEW IF EXISTS radacct_hourly_usage CASCADE;")
