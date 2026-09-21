# ============================================================
# CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Add a per-NAS hourly continuous aggregate for flow trend reads.
# REASON      : The selected-NAS trend endpoint was scanning the raw
#               flow_stats_5min hypertable and timing out under production volume.
# RISK        : Aggregate creation and the scheduled backfill add TimescaleDB
#               work; direction semantics must remain compatible with Rust telemetry.
# MITIGATION  : Add a new relation only, keep the existing global aggregate
#               untouched, keep reads materialized-only to avoid raw-table scans,
#               use Timescale-compatible index DDL, and retain the accounting
#               fallback.
# TESTING     : Alembic graph/head validation, offline SQL rendering, migration
#               import, focused trend tests, and live projection metadata checks.
# APPROVAL    : Pending repository review.
# REF         : NAS-FLOW-TREND-SOURCE-2026-08-29
# ============================================================
# [DATE: 2026-08-30] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Keep the projection on the canonical 2026_08_22 migration chain.
# REASON      : DEV has a stale ancestor version row that must be repaired as
#               environment metadata instead of encoding drift into the graph.
# IMPACT      : Migration graph remains linear; DEV metadata repair is handled
#               separately before applying this additive migration.
# REF         : CNIAP-DEV-ALEMBIC-HEAD-REPAIR-2026-08-30
# ============================================================
# [DATE: 2026-08-30] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Use ordinary index DDL for the Timescale continuous aggregate.
# REASON      : TimescaleDB rejects CREATE INDEX CONCURRENTLY on hypertables;
#               the first DEV attempt persisted the aggregate before rejecting
#               the concurrent index inside the autocommit block.
# RISK        : Ordinary index creation takes a short relation lock; the new
#               projection is created WITH NO DATA, so the DEV operation is bounded.
# MITIGATION  : Keep IF NOT EXISTS idempotency and use the same non-concurrent
#               form for downgrade, allowing a safe rerun after partial progress.
# TESTING     : First DEV attempt reproduced the TimescaleDB limitation; rerun
#               and projection metadata verification remain required.
# APPROVAL    : Pending repository review.
# REF         : CNIAP-DEV-TIMESCALE-CAGG-INDEX-2026-08-30
# ============================================================

"""Add a per-NAS hourly flow continuous aggregate for dashboard trends."""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op

revision: str = "2026_08_29_nas_flow_hourly"
down_revision: str | None = "2026_08_22_0100_adr0004_accounting_inbox_coa"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create the additive, indexed flow projection used by NAS trends."""
    with op.get_context().autocommit_block():
        op.execute(
            """
            CREATE MATERIALIZED VIEW IF NOT EXISTS flow_stats_nas_hourly
            WITH (timescaledb.continuous) AS
            SELECT
                time_bucket('1 hour', time) AS hour_bucket,
                device_id,
                COALESCE(
                    SUM(
                        CASE
                            WHEN (
                                src_ip <<= '10.0.0.0/8'::inet
                                OR src_ip <<= '172.16.0.0/12'::inet
                                OR src_ip <<= '192.168.0.0/16'::inet
                            )
                            AND NOT (
                                dst_ip <<= '10.0.0.0/8'::inet
                                OR dst_ip <<= '172.16.0.0/12'::inet
                                OR dst_ip <<= '192.168.0.0/16'::inet
                            )
                            THEN bytes
                            WHEN (
                                NOT (
                                    src_ip <<= '10.0.0.0/8'::inet
                                    OR src_ip <<= '172.16.0.0/12'::inet
                                    OR src_ip <<= '192.168.0.0/16'::inet
                                )
                                AND (
                                    dst_ip <<= '10.0.0.0/8'::inet
                                    OR dst_ip <<= '172.16.0.0/12'::inet
                                    OR dst_ip <<= '192.168.0.0/16'::inet
                                )
                            )
                            THEN 0
                            ELSE bytes
                        END
                    ),
                    0
                )::BIGINT AS upload_bytes,
                COALESCE(
                    SUM(
                        CASE
                            WHEN (
                                NOT (
                                    src_ip <<= '10.0.0.0/8'::inet
                                    OR src_ip <<= '172.16.0.0/12'::inet
                                    OR src_ip <<= '192.168.0.0/16'::inet
                                )
                                AND (
                                    dst_ip <<= '10.0.0.0/8'::inet
                                    OR dst_ip <<= '172.16.0.0/12'::inet
                                    OR dst_ip <<= '192.168.0.0/16'::inet
                                )
                            )
                            THEN bytes
                            ELSE 0
                        END
                    ),
                    0
                )::BIGINT AS download_bytes,
                COALESCE(SUM(bytes), 0)::BIGINT AS total_bytes,
                COALESCE(SUM(packets), 0)::BIGINT AS total_packets,
                COALESCE(SUM(flow_count), 0)::BIGINT AS total_flows
            FROM flow_stats_5min
            WHERE device_id > 0
            GROUP BY time_bucket('1 hour', time), device_id
            WITH NO DATA;
            """,
        )
        op.execute(
            """
            ALTER MATERIALIZED VIEW flow_stats_nas_hourly
            SET (timescaledb.materialized_only = true)
            """,
        )
        op.execute(
            """
            CREATE INDEX IF NOT EXISTS
                ix_flow_stats_nas_hourly_device_time
            ON flow_stats_nas_hourly (device_id, hour_bucket DESC)
            """,
        )
        op.execute(
            """
            SELECT add_continuous_aggregate_policy(
                'flow_stats_nas_hourly',
                start_offset => INTERVAL '30 days',
                end_offset => INTERVAL '5 minutes',
                schedule_interval => INTERVAL '5 minutes',
                if_not_exists => TRUE
            );
            """,
        )
        op.execute(
            """
            SELECT add_retention_policy(
                'flow_stats_nas_hourly',
                INTERVAL '31 days',
                if_not_exists => TRUE
            );
            """,
        )


def downgrade() -> None:
    """Remove only the additive projection and its refresh policy."""
    with op.get_context().autocommit_block():
        op.execute(
            """
            SELECT remove_continuous_aggregate_policy(
                'flow_stats_nas_hourly',
                if_exists => TRUE
            );
            """,
        )
        op.execute(
            """
            SELECT remove_retention_policy(
                'flow_stats_nas_hourly',
                if_exists => TRUE
            );
            """,
        )
        op.execute(
            "DROP INDEX IF EXISTS ix_flow_stats_nas_hourly_device_time",
        )
        op.execute("DROP MATERIALIZED VIEW IF EXISTS flow_stats_nas_hourly")
