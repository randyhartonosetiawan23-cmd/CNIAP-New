"""Realign traffic_netflow_logs to canonical TimescaleDB hypertable.

Revision ID: 2026_06_03_0200_traffic_netflow_logs_realign
Revises: 2026_06_03_canonical_flow_stats_compression
Create Date: 2026-06-03 02:00:00.000000

[2026-06-03] Codex
CHANGE  : Recreate traffic_netflow_logs with INET columns and convert to a
          1-day chunk TimescaleDB hypertable with compression and 3-day
          retention.
REASON  : The original Alembic spec declared INET columns but a drifted
          physical table was created with VARCHAR(45) plus an INTEGER id
          primary key. create_hypertable() therefore failed silently because
          the partitioning column was excluded from the unique constraint.
          Row count is 0 in DEV, so a realign is safe and does not destroy
          production data.
IMPACT  : Rust flow writer self-heal and TimescaleDB compression policies
          will operate on a properly-typed hypertable that mirrors
          flow_stats_* canonical layout.
REF     : CNIAP-RECOVERY-PLAN, DATABASE-CONNECTION-POOL-OPTIMIZATION
"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op


revision: str = "2026_06_03_0200_traffic_netflow_logs_realign"
down_revision: Union[str, None] = "2026_06_03_canonical_flow_stats_compression"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _table_row_count(conn, table_name: str) -> int:
    return conn.exec_driver_sql(
        f"SELECT count(*) FROM public.{table_name};"
    ).scalar() or 0


def upgrade() -> None:
    bind = op.get_bind()
    row_count = _table_row_count(bind, "traffic_netflow_logs")

    if row_count > 0:
        raise RuntimeError(
            f"traffic_netflow_logs holds {row_count} rows; refusing to drop. "
            "Promote this check to a data preservation flow before running "
            "the migration on a non-empty environment."
        )

    op.execute("DROP TABLE IF EXISTS traffic_netflow_logs CASCADE;")

    op.execute(
        """
        CREATE TABLE traffic_netflow_logs (
            timestamp TIMESTAMPTZ NOT NULL,
            src_ip INET NOT NULL,
            dst_ip INET NOT NULL,
            src_port INTEGER NOT NULL,
            dst_port INTEGER NOT NULL,
            protocol SMALLINT NOT NULL,
            tcp_flags SMALLINT NOT NULL DEFAULT 0,
            packet_count BIGINT NOT NULL DEFAULT 0,
            byte_count BIGINT NOT NULL DEFAULT 0,
            flow_version SMALLINT NOT NULL DEFAULT 5
        );
        """
    )

    op.execute(
        """
        SELECT create_hypertable(
            'traffic_netflow_logs',
            'timestamp',
            chunk_time_interval => INTERVAL '1 day',
            if_not_exists => TRUE
        );
        """
    )

    op.execute(
        """
        ALTER TABLE traffic_netflow_logs SET (
            timescaledb.compress,
            timescaledb.compress_segmentby = 'src_ip',
            timescaledb.compress_orderby = 'timestamp DESC'
        );
        """
    )

    op.execute(
        """
        SELECT add_compression_policy(
            'traffic_netflow_logs',
            INTERVAL '1 day',
            if_not_exists => TRUE
        );
        """
    )

    op.execute(
        """
        SELECT add_retention_policy(
            'traffic_netflow_logs',
            INTERVAL '3 days',
            if_not_exists => TRUE
        );
        """
    )

    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_traffic_netflow_logs_timestamp "
        "ON traffic_netflow_logs (timestamp DESC);"
    )


def downgrade() -> None:
    op.execute(
        "SELECT remove_retention_policy('traffic_netflow_logs', if_exists => TRUE);"
    )
    op.execute(
        "SELECT remove_compression_policy('traffic_netflow_logs', if_exists => TRUE);"
    )
    op.execute("ALTER TABLE traffic_netflow_logs SET (timescaledb.compress = OFF);")
    op.execute("DROP TABLE IF EXISTS traffic_netflow_logs CASCADE;")
