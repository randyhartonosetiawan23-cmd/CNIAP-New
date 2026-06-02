"""TimescaleDB Optimization Engine
-------------------------------
Target: PostgreSQL 18 + TimescaleDB 2.24
Purpose: Enforce "HDD Turbo Mode" (Compression, Aggregation, Retention)
         on every application startup / migration.

Logic: Idempotent Checks (IF NOT EXISTS).
       Each section is isolated so one failure doesn't roll back others.
Target: 'radacct' (Hot/Warm/Cold Tiering).
"""

import re
from typing import TYPE_CHECKING

from sqlalchemy import text
from structlog import get_logger

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("app.db.timescale")

_IDENTIFIER_RE = re.compile(r"^[a-z_][a-z0-9_]*$")


def _safe_identifier(name: str) -> str:
    """Allowlist SQL identifier used for dynamic DDL fragments."""
    if not _IDENTIFIER_RE.fullmatch(name):
        msg = f"Unsafe SQL identifier: {name!r}"
        raise ValueError(msg)
    return name


async def _drop_analytics_relation(session: AsyncSession, name: str) -> None:
    """Drop an analytics relation regardless of its type (table, materialized view, etc.)."""
    safe_name = _safe_identifier(name)
    relkind_result = await session.execute(
        text("SELECT relkind FROM pg_class WHERE relname = :name"),
        {"name": safe_name},
    )
    relkind = relkind_result.scalar()
    if relkind is None:
        return  # Doesn't exist
    if relkind == "r":
        await session.execute(text(f"DROP TABLE IF EXISTS {safe_name} CASCADE"))
    elif relkind == "m":
        await session.execute(
            text(f"DROP MATERIALIZED VIEW IF EXISTS {safe_name} CASCADE"),
        )
    elif relkind == "v":
        await session.execute(text(f"DROP VIEW IF EXISTS {safe_name} CASCADE"))
    else:
        # Fallback: try table then view
        await session.execute(text(f"DROP TABLE IF EXISTS {safe_name} CASCADE"))


async def _ensure_hypertable_user_session_events(session: AsyncSession) -> None:
    """Convert user_session_events to hypertable with compression + retention."""
    result = await session.execute(
        text(
            "SELECT 1 FROM timescaledb_information.hypertables "
            "WHERE hypertable_name = 'user_session_events'",
        ),
    )
    if not result.scalar():
        # Check table exists first
        table_check = await session.execute(
            text("SELECT to_regclass('public.user_session_events')"),
        )
        if not table_check.scalar():
            logger.info(
                "timescaledb.user_session_events.skipped",
                reason="table not found",
            )
            return

        logger.info("timescaledb.user_session_events.converting")

        # Dynamically find the PK name to ensure we drop the right constraint
        pk_result = await session.execute(
            text(
                "SELECT conname FROM pg_constraint "
                "WHERE conrelid = 'user_session_events'::regclass AND contype = 'p'",
            ),
        )
        pk_name = pk_result.scalar()

        if pk_name:
            logger.info("timescaledb.user_session_events.pk_drop", pk=pk_name)
            await session.execute(
                text(
                    f"ALTER TABLE user_session_events DROP CONSTRAINT IF EXISTS {pk_name} CASCADE",
                ),
            )

        # Recreate PK (Composite: timestamp + id) for TimescaleDB partitioning
        await session.execute(
            text("ALTER TABLE user_session_events ADD PRIMARY KEY (timestamp, id)"),
        )

        await session.execute(
            text(
                "SELECT create_hypertable('user_session_events', 'timestamp', "
                "if_not_exists => TRUE, migrate_data => TRUE)",
            ),
        )
        logger.info("timescaledb.user_session_events.converted")

    # Compression
    result = await session.execute(
        text(
            "SELECT 1 FROM timescaledb_information.compression_settings "
            "WHERE hypertable_name = 'user_session_events'",
        ),
    )
    if not result.scalar():
        logger.info("timescaledb.user_session_events.compression.enabling")
        await session.execute(
            text("""
                ALTER TABLE user_session_events SET (
                    timescaledb.compress,
                    timescaledb.compress_segmentby = 'event_type, severity',
                    timescaledb.compress_orderby = 'timestamp DESC'
                );
            """),
        )
        job_check = await session.execute(
            text(
                "SELECT 1 FROM timescaledb_information.jobs "
                "WHERE application_name LIKE '%Compression Policy%' "
                "AND hypertable_name = 'user_session_events'",
            ),
        )
        if not job_check.scalar():
            await session.execute(
                text(
                    "SELECT add_compression_policy('user_session_events', INTERVAL '3 days')",
                ),
            )

    # Retention (90 days)
    policy_check = await session.execute(
        text(
            "SELECT 1 FROM timescaledb_information.jobs "
            "WHERE application_name LIKE '%Retention Policy%' "
            "AND hypertable_name = 'user_session_events'",
        ),
    )
    if not policy_check.scalar():
        await session.execute(
            text(
                "SELECT add_retention_policy('user_session_events', INTERVAL '90 days')",
            ),
        )


async def _ensure_hypertable_radacct(session: AsyncSession) -> None:
    """Convert radacct to hypertable with compression."""
    result = await session.execute(
        text(
            "SELECT 1 FROM timescaledb_information.hypertables "
            "WHERE hypertable_name = 'radacct'",
        ),
    )
    if not result.scalar():
        # Check table exists first
        table_check = await session.execute(
            text("SELECT to_regclass('public.radacct')"),
        )
        if not table_check.scalar():
            logger.info("timescaledb.radacct.skipped", reason="table not found")
            return

        logger.info("timescaledb.radacct.converting")
        # Drop constraints that conflict with partitioning
        await session.execute(
            text("ALTER TABLE radacct DROP CONSTRAINT IF EXISTS radacct_pkey CASCADE"),
        )
        await session.execute(
            text(
                "ALTER TABLE radacct DROP CONSTRAINT IF EXISTS radacct_acctuniqueid_key CASCADE",
            ),
        )
        await session.execute(
            text("DROP INDEX IF EXISTS ix_radacct_unique_session"),
        )

        # Enforce NOT NULL on partition column
        await session.execute(
            text("ALTER TABLE radacct ALTER COLUMN acctstarttime SET NOT NULL"),
        )

        # Recreate PK (Composite)
        await session.execute(
            text(
                "ALTER TABLE radacct ADD PRIMARY KEY (acctuniqueid, acctstarttime)",
            ),
        )

        await session.execute(
            text(
                "SELECT create_hypertable('radacct', 'acctstarttime', "
                "if_not_exists => TRUE, migrate_data => TRUE)",
            ),
        )
        logger.info("timescaledb.radacct.converted")
    else:
        logger.debug("timescaledb.radacct.exists")

    # Compression
    result = await session.execute(
        text(
            "SELECT 1 FROM timescaledb_information.compression_settings "
            "WHERE hypertable_name = 'radacct'",
        ),
    )
    if not result.scalar():
        logger.info("timescaledb.compression.enabling")
        await session.execute(
            text("""
                ALTER TABLE radacct SET (
                    timescaledb.compress,
                    timescaledb.compress_segmentby = 'nasipaddress, username',
                    timescaledb.compress_orderby = 'acctstarttime DESC'
                );
            """),
        )
        job_check = await session.execute(
            text(
                "SELECT 1 FROM timescaledb_information.jobs "
                "WHERE application_name LIKE '%Compression Policy%' "
                "AND hypertable_name = 'radacct'",
            ),
        )
        if not job_check.scalar():
            await session.execute(
                text("SELECT add_compression_policy('radacct', INTERVAL '1 day')"),
            )
        logger.info("timescaledb.compression.enabled")

    # Retention (7 days)
    policy_check = await session.execute(
        text(
            "SELECT 1 FROM timescaledb_information.jobs "
            "WHERE application_name LIKE '%Retention Policy%' "
            "AND hypertable_name = 'radacct'",
        ),
    )
    if not policy_check.scalar():
        await session.execute(
            text("SELECT add_retention_policy('radacct', INTERVAL '7 days')"),
        )


async def _ensure_continuous_aggregates(session: AsyncSession) -> None:
    """Create continuous aggregates on radacct (hourly + daily) with policies."""
    # Verify radacct is a hypertable (prerequisite)
    result = await session.execute(
        text(
            "SELECT 1 FROM timescaledb_information.hypertables "
            "WHERE hypertable_name = 'radacct'",
        ),
    )
    if not result.scalar():
        logger.warning(
            "timescaledb.aggregates.skipped",
            reason="radacct is not a hypertable yet",
        )
        return

    # --- HOURLY VIEW ---
    # Check for proper continuous aggregate (not just any relation)
    cagg_check = await session.execute(
        text(
            "SELECT 1 FROM timescaledb_information.continuous_aggregates "
            "WHERE view_name = 'analytics_hourly_usage'",
        ),
    )
    if not cagg_check.scalar():
        # Drop stale relation (could be a regular table from SQLModel or a non-continuous view)
        stale_check = await session.execute(
            text("SELECT to_regclass('public.analytics_hourly_usage')"),
        )
        if stale_check.scalar():
            # Determine relation type to use correct DROP command
            relkind_result = await session.execute(
                text(
                    "SELECT relkind FROM pg_class WHERE relname = 'analytics_hourly_usage'",
                ),
            )
            relkind = relkind_result.scalar()
            logger.warning(
                "timescaledb.view.hourly.stale",
                relkind=relkind,
                action="dropping stale relation to recreate as continuous aggregate",
            )
            # Drop daily first (may depend on hourly)
            await _drop_analytics_relation(session, "analytics_daily_usage")
            await _drop_analytics_relation(session, "analytics_hourly_usage")

        logger.info("timescaledb.view.hourly.creating")
        await session.execute(
            text("""
                CREATE MATERIALIZED VIEW analytics_hourly_usage
                WITH (timescaledb.continuous) AS
                SELECT
                    time_bucket('1 hour', acctstarttime) AS bucket,
                    username,
                    nasipaddress as nas_ip,
                    sum(acctinputoctets) as total_upload,
                    sum(acctoutputoctets) as total_download,
                    count(*) as session_count,
                    avg(acctsessiontime) as avg_duration
                FROM radacct
                GROUP BY bucket, username, nas_ip
                WITH NO DATA;
            """),
        )
    # Ensure real-time queries include the latest raw chunks that may not be materialized yet.
    await session.execute(
        text(
            "ALTER MATERIALIZED VIEW analytics_hourly_usage "
            "SET (timescaledb.materialized_only = false)",
        ),
    )
    await session.execute(
        text(
            "CREATE INDEX IF NOT EXISTS ix_analytics_hourly_usage_bucket_nas_user "
            "ON analytics_hourly_usage (bucket DESC, nas_ip, username)",
        ),
    )
    await session.execute(
        text(
            "CREATE INDEX IF NOT EXISTS ix_analytics_hourly_usage_nas_bucket "
            "ON analytics_hourly_usage (nas_ip, bucket DESC)",
        ),
    )
    await session.execute(
        text(
            "CREATE INDEX IF NOT EXISTS ix_analytics_hourly_usage_user_bucket "
            "ON analytics_hourly_usage (username, bucket DESC)",
        ),
    )
    await session.execute(
        text("""
            SELECT add_continuous_aggregate_policy('analytics_hourly_usage',
                start_offset => INTERVAL '3 days',
                end_offset => INTERVAL '2 minutes',
                schedule_interval => INTERVAL '5 minutes',
                if_not_exists => TRUE);
        """),
    )
    await session.execute(
        text(
            "ALTER MATERIALIZED VIEW analytics_hourly_usage "
            "SET (timescaledb.compress = true)",
        ),
    )
    await session.execute(
        text(
            "SELECT add_compression_policy('analytics_hourly_usage', INTERVAL '7 days', if_not_exists => TRUE)",
        ),
    )

    # --- DAILY VIEW ---
    cagg_check = await session.execute(
        text(
            "SELECT 1 FROM timescaledb_information.continuous_aggregates "
            "WHERE view_name = 'analytics_daily_usage'",
        ),
    )
    if not cagg_check.scalar():
        # Drop stale non-continuous relation if it exists
        stale_check = await session.execute(
            text("SELECT to_regclass('public.analytics_daily_usage')"),
        )
        if stale_check.scalar():
            logger.warning(
                "timescaledb.view.daily.stale",
                action="dropping stale relation to recreate as continuous aggregate",
            )
            await _drop_analytics_relation(session, "analytics_daily_usage")

        logger.info("timescaledb.view.daily.creating")
        await session.execute(
            text("""
                CREATE MATERIALIZED VIEW analytics_daily_usage
                WITH (timescaledb.continuous) AS
                SELECT
                    time_bucket('1 day', bucket) AS day_bucket,
                    username,
                    nas_ip,
                    sum(total_upload) as total_upload,
                    sum(total_download) as total_download,
                    sum(session_count) as total_sessions,
                    avg(avg_duration) as avg_duration
                FROM analytics_hourly_usage
                GROUP BY day_bucket, username, nas_ip
                WITH NO DATA;
            """),
        )
    await session.execute(
        text(
            "ALTER MATERIALIZED VIEW analytics_daily_usage "
            "SET (timescaledb.materialized_only = false)",
        ),
    )
    await session.execute(
        text(
            "CREATE INDEX IF NOT EXISTS ix_analytics_daily_usage_day_nas_user "
            "ON analytics_daily_usage (day_bucket DESC, nas_ip, username)",
        ),
    )
    await session.execute(
        text(
            "CREATE INDEX IF NOT EXISTS ix_analytics_daily_usage_nas_day "
            "ON analytics_daily_usage (nas_ip, day_bucket DESC)",
        ),
    )
    await session.execute(
        text(
            "CREATE INDEX IF NOT EXISTS ix_analytics_daily_usage_user_day "
            "ON analytics_daily_usage (username, day_bucket DESC)",
        ),
    )
    await session.execute(
        text("""
            SELECT add_continuous_aggregate_policy('analytics_daily_usage',
                start_offset => INTERVAL '1 month',
                end_offset => INTERVAL '1 hour',
                schedule_interval => INTERVAL '1 hour',
                if_not_exists => TRUE);
        """),
    )
    await session.execute(
        text(
            "ALTER MATERIALIZED VIEW analytics_daily_usage "
            "SET (timescaledb.compress = true)",
        ),
    )
    await session.execute(
        text(
            "SELECT add_compression_policy('analytics_daily_usage', INTERVAL '1 month', if_not_exists => TRUE)",
        ),
    )

    # Retention policies for continuous aggregates
    for view_name, interval in [
        ("analytics_hourly_usage", "6 months"),
        ("analytics_daily_usage", "5 years"),
    ]:
        policy_check = await session.execute(
            text(
                "SELECT 1 FROM timescaledb_information.jobs "
                "WHERE application_name LIKE '%Retention Policy%' "
                "AND hypertable_name = :view_name",
            ),
            {"view_name": view_name},
        )
        if not policy_check.scalar():
            await session.execute(
                text(
                    f"SELECT add_retention_policy('{view_name}', INTERVAL '{interval}')",
                ),
            )


async def _ensure_nas_interface_daily_stats(session: AsyncSession) -> None:
    """Create nas_interface_daily_stats continuous aggregate for long-range NAS interface ledger."""
    source_table = await session.execute(
        text(
            "SELECT to_regclass('public.nas_interface_telemetry')",
        ),
    )
    if not source_table.scalar():
        logger.info(
            "timescaledb.nas_interface_daily_stats.skipped",
            reason="nas_interface_telemetry table not found",
        )
        return

    hypertable_check = await session.execute(
        text(
            "SELECT 1 FROM timescaledb_information.hypertables "
            "WHERE hypertable_name = 'nas_interface_telemetry'",
        ),
    )
    if not hypertable_check.scalar():
        logger.warning(
            "timescaledb.nas_interface_daily_stats.skipped",
            reason="nas_interface_telemetry is not a hypertable yet",
        )
        return

    cagg_check = await session.execute(
        text(
            "SELECT 1 FROM timescaledb_information.continuous_aggregates "
            "WHERE view_name = 'nas_interface_daily_stats'",
        ),
    )
    if not cagg_check.scalar():
        stale_check = await session.execute(
            text("SELECT to_regclass('public.nas_interface_daily_stats')"),
        )
        if stale_check.scalar():
            logger.warning(
                "timescaledb.nas_interface_daily_stats.stale",
                action="dropping stale relation to recreate as continuous aggregate",
            )
            await _drop_analytics_relation(session, "nas_interface_daily_stats")

        logger.info("timescaledb.nas_interface_daily_stats.creating")
        await session.execute(
            text(
                """
                CREATE MATERIALIZED VIEW nas_interface_daily_stats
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
            ),
        )

    await session.execute(
        text(
            "ALTER MATERIALIZED VIEW nas_interface_daily_stats "
            "SET (timescaledb.materialized_only = false)",
        ),
    )
    await session.execute(
        text(
            "CREATE INDEX IF NOT EXISTS ix_nas_interface_daily_stats_day_nas_iface "
            "ON nas_interface_daily_stats (day_bucket DESC, nas_id, interface_index)",
        ),
    )
    await session.execute(
        text(
            "CREATE INDEX IF NOT EXISTS ix_nas_interface_daily_stats_nas_day "
            "ON nas_interface_daily_stats (nas_id, day_bucket DESC)",
        ),
    )
    await session.execute(
        text(
            "CREATE INDEX IF NOT EXISTS ix_nas_interface_daily_stats_iface_day "
            "ON nas_interface_daily_stats (nas_id, interface_index, day_bucket DESC)",
        ),
    )
    await session.execute(
        text(
            """
            SELECT add_continuous_aggregate_policy('nas_interface_daily_stats',
                start_offset => INTERVAL '30 days',
                end_offset => INTERVAL '1 hour',
                schedule_interval => INTERVAL '1 hour',
                if_not_exists => TRUE);
            """,
        ),
    )
    await session.execute(
        text(
            "ALTER MATERIALIZED VIEW nas_interface_daily_stats "
            "SET (timescaledb.compress = true)",
        ),
    )
    await session.execute(
        text(
            "SELECT add_compression_policy('nas_interface_daily_stats', INTERVAL '90 days', if_not_exists => TRUE)",
        ),
    )
    retention_policy_check = await session.execute(
        text(
            "SELECT 1 FROM timescaledb_information.jobs "
            "WHERE application_name LIKE '%Retention Policy%' "
            "AND hypertable_name = 'nas_interface_daily_stats'",
        ),
    )
    if not retention_policy_check.scalar():
        await session.execute(
            text(
                "SELECT add_retention_policy('nas_interface_daily_stats', INTERVAL '5 years')",
            ),
        )



async def _ensure_flow_stats_tables(session: AsyncSession) -> None:
    """Create flow_stats_1min and flow_stats_5min hypertables for Rust engine.

    These tables are consumed by the Rust NetFlow/sFlow engine and are not
    managed by SQLModel/Alembic (the Rust engine writes directly).
    """
    for table_name, interval, retention in [
        ("flow_stats_1min", "1 minute", "7 days"),
        ("flow_stats_5min", "5 minutes", "30 days"),
    ]:
        safe_table = _safe_identifier(table_name)
        # Check if table already exists
        table_check = await session.execute(
            text(f"SELECT to_regclass('public.{safe_table}')"),
        )
        if table_check.scalar():
            logger.debug("timescaledb.%s.exists", table_name)
            continue

        logger.info("timescaledb.%s.creating", table_name)
        await session.execute(
            text(f"""
                CREATE TABLE {safe_table} (
                    time        TIMESTAMPTZ NOT NULL,
                    src_ip      INET NOT NULL,
                    dst_ip      INET NOT NULL,
                    src_port    INTEGER,
                    dst_port    INTEGER,
                    protocol    SMALLINT,
                    bytes       BIGINT DEFAULT 0,
                    packets     BIGINT DEFAULT 0,
                    client_ip   INET,
                    device_id   INTEGER
                );
            """),
        )
        await session.execute(
            text(
                f"SELECT create_hypertable('{safe_table}', 'time', "
                f"chunk_time_interval => INTERVAL '{interval}')",
            ),
        )
        # Retention policy
        await session.execute(
            text(
                f"SELECT add_retention_policy('{safe_table}', INTERVAL '{retention}')",
            ),
        )
        logger.info("timescaledb.%s.created", table_name)


async def _ensure_netflow_continuous_aggregate(session: AsyncSession) -> None:
    """Create netflow_hourly_stats continuous aggregate for maintenance tasks."""
    source_table = await session.execute(
        text("SELECT to_regclass('public.traffic_netflow_logs')"),
    )
    if not source_table.scalar():
        logger.info(
            "timescaledb.netflow_hourly_stats.skipped",
            reason="traffic_netflow_logs table not found",
        )
        return

    hypertable_check = await session.execute(
        text(
            "SELECT 1 FROM timescaledb_information.hypertables "
            "WHERE hypertable_name = 'traffic_netflow_logs'",
        ),
    )
    if not hypertable_check.scalar():
        logger.warning(
            "timescaledb.netflow_hourly_stats.skipped",
            reason="traffic_netflow_logs is not a hypertable",
        )
        return

    cagg_check = await session.execute(
        text(
            "SELECT 1 FROM timescaledb_information.continuous_aggregates "
            "WHERE view_name = 'netflow_hourly_stats'",
        ),
    )
    if not cagg_check.scalar():
        stale_check = await session.execute(
            text("SELECT to_regclass('public.netflow_hourly_stats')"),
        )
        if stale_check.scalar():
            logger.warning(
                "timescaledb.netflow_hourly_stats.stale",
                action="dropping stale relation to recreate as continuous aggregate",
            )
            await _drop_analytics_relation(session, "netflow_hourly_stats")

        logger.info("timescaledb.netflow_hourly_stats.creating")
        await session.execute(
            text("""
                CREATE MATERIALIZED VIEW netflow_hourly_stats
                WITH (timescaledb.continuous) AS
                SELECT
                    time_bucket('1 hour', timestamp) AS hour,
                    src_ip,
                    dst_ip,
                    protocol,
                    count(*)::BIGINT AS flow_count,
                    COALESCE(sum(packet_count), 0)::BIGINT AS packet_count,
                    COALESCE(sum(byte_count), 0)::BIGINT AS byte_count
                FROM traffic_netflow_logs
                GROUP BY hour, src_ip, dst_ip, protocol
                WITH NO DATA;
            """),
        )
        await session.execute(
            text("""
                SELECT add_continuous_aggregate_policy('netflow_hourly_stats',
                    start_offset => INTERVAL '7 days',
                    end_offset => INTERVAL '1 hour',
                    schedule_interval => INTERVAL '30 minutes');
            """),
        )

    compression_check = await session.execute(
        text(
            "SELECT 1 FROM timescaledb_information.compression_settings "
            "WHERE hypertable_name = 'netflow_hourly_stats'",
        ),
    )
    if not compression_check.scalar():
        await session.execute(
            text(
                "ALTER MATERIALIZED VIEW netflow_hourly_stats "
                "SET (timescaledb.compress = true)",
            ),
        )
        compression_policy_check = await session.execute(
            text(
                "SELECT 1 FROM timescaledb_information.jobs "
                "WHERE (application_name LIKE '%Compression Policy%' "
                "OR application_name LIKE '%Columnstore Policy%') "
                "AND hypertable_name = 'netflow_hourly_stats'",
            ),
        )
        if not compression_policy_check.scalar():
            await session.execute(
                text(
                    "SELECT add_compression_policy('netflow_hourly_stats', INTERVAL '14 days', if_not_exists => TRUE)",
                ),
            )

    retention_policy_check = await session.execute(
        text(
            "SELECT 1 FROM timescaledb_information.jobs "
            "WHERE application_name LIKE '%Retention Policy%' "
            "AND hypertable_name = 'netflow_hourly_stats'",
        ),
    )
    if not retention_policy_check.scalar():
        await session.execute(
            text(
                "SELECT add_retention_policy('netflow_hourly_stats', INTERVAL '90 days')",
            ),
        )


async def ensure_optimization(session: AsyncSession) -> None:
    """[CRITICAL] Enforce TimescaleDB optimizations.
    Called by safe_migrate.py after schema creation.

    Each section is isolated in its own try/except so one failure
    doesn't roll back or block the others.
    """
    logger.info("timescaledb.optimization.start")
    errors: list[str] = []

    # 0. FLOW STATS TABLES (Rust engine dependency)
    try:
        await _ensure_flow_stats_tables(session)
        await session.commit()
    except Exception as e:
        await session.rollback()
        errors.append(f"flow_stats: {e}")
        logger.exception("timescaledb.flow_stats.error", error=str(e))

    # 0b. NETFLOW HOURLY CONTINUOUS AGGREGATE
    try:
        await _ensure_netflow_continuous_aggregate(session)
        await session.commit()
    except Exception as e:
        await session.rollback()
        errors.append(f"netflow_hourly_stats: {e}")
        logger.exception("timescaledb.netflow_hourly_stats.error", error=str(e))

    # 0c. NAS INTERFACE DAILY CONTINUOUS AGGREGATE
    try:
        await _ensure_nas_interface_daily_stats(session)
        await session.commit()
    except Exception as e:
        await session.rollback()
        errors.append(f"nas_interface_daily_stats: {e}")
        logger.exception("timescaledb.nas_interface_daily_stats.error", error=str(e))

    # 1. HYPERTABLE: user_session_events
    try:
        await _ensure_hypertable_user_session_events(session)
        await session.commit()
    except Exception as e:
        await session.rollback()
        errors.append(f"user_session_events: {e}")
        logger.exception("timescaledb.user_session_events.error", error=str(e))

    # 2. HYPERTABLE: radacct
    try:
        await _ensure_hypertable_radacct(session)
        await session.commit()
    except Exception as e:
        await session.rollback()
        errors.append(f"radacct: {e}")
        logger.exception("timescaledb.radacct.error", error=str(e))

    # 3. CONTINUOUS AGGREGATES (depends on radacct hypertable)
    try:
        await _ensure_continuous_aggregates(session)
        await session.commit()
    except Exception as e:
        await session.rollback()
        errors.append(f"continuous_aggregates: {e}")
        logger.exception("timescaledb.aggregates.error", error=str(e))

    if errors:
        logger.error(
            "timescaledb.optimization.partial",
            errors=errors,
            msg="Some optimizations failed; see individual errors above",
        )
    else:
        logger.info("timescaledb.optimization.complete")
