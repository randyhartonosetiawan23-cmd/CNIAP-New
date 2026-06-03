"""Canonical flow_stats compression policy.

Revision ID: 2026_06_03_canonical_flow_stats_compression
Revises: 2026_06_01_nas_interface_daily_stats
Create Date: 2026-06-03 01:00:00.000000
"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op


revision: str = "2026_06_03_canonical_flow_stats_compression"
down_revision: Union[str, None] = "2026_06_01_nas_interface_daily_stats"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # [2026-06-03] Codex
    # CHANGE  : Set flow_stats compression interval to 1 day on both flow_stats_1min
    #           and flow_stats_5min and ensure device_id segmentby is canonical.
    # REASON  : Production compress_after drifted to 7 days on both tables and the
    #           Rust startup fallback was emitting 2h/4h windows that conflicted with
    #           the canonical policy. Aligning to 1 day matches the retention cadence
    #           and recovers ~3x more compression savings on hot chunks.
    # IMPACT  : TimescaleDB Columnstore Policy jobs 1021 and 1022, Rust engine writer
    #           bootstrap fallback (writer.rs).
    # REF     : CNIAP-RECOVERY-PLAN, DATABASE-CONNECTION-POOL-OPTIMIZATION

    op.execute(
        "SELECT remove_compression_policy('flow_stats_1min', if_exists => TRUE);"
    )
    op.execute(
        "SELECT remove_compression_policy('flow_stats_5min', if_exists => TRUE);"
    )

    op.execute("""
        ALTER TABLE flow_stats_1min SET (
            timescaledb.compress,
            timescaledb.compress_segmentby = 'device_id',
            timescaledb.compress_orderby = 'time DESC'
        );
    """)
    op.execute("""
        ALTER TABLE flow_stats_5min SET (
            timescaledb.compress,
            timescaledb.compress_segmentby = 'device_id',
            timescaledb.compress_orderby = 'time DESC'
        );
    """)

    op.execute(
        "SELECT add_compression_policy('flow_stats_1min', INTERVAL '1 day');"
    )
    op.execute(
        "SELECT add_compression_policy('flow_stats_5min', INTERVAL '1 day');"
    )


def downgrade() -> None:
    # [2026-06-03] Codex
    # CHANGE  : Revert flow_stats compression interval to 7 days.
    # REASON  : Downgrade path used to roll back the canonical compression
    #           cadence; safe to rerun because all operations are idempotent.
    # IMPACT  : TimescaleDB Columnstore Policy jobs 1021 and 1022 revert to
    #           7 days; segmentby stays on whatever the cluster currently holds.
    # REF     : CNIAP-RECOVERY-PLAN

    op.execute(
        "SELECT remove_compression_policy('flow_stats_1min', if_exists => TRUE);"
    )
    op.execute(
        "SELECT remove_compression_policy('flow_stats_5min', if_exists => TRUE);"
    )

    op.execute("""
        ALTER TABLE flow_stats_1min SET (
            timescaledb.compress,
            timescaledb.compress_orderby = 'time DESC'
        );
    """)
    op.execute("""
        ALTER TABLE flow_stats_5min SET (
            timescaledb.compress,
            timescaledb.compress_orderby = 'time DESC'
        );
    """)

    op.execute(
        "SELECT add_compression_policy('flow_stats_1min', INTERVAL '7 days');"
    )
    op.execute(
        "SELECT add_compression_policy('flow_stats_5min', INTERVAL '7 days');"
    )