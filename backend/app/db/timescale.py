"""
TimescaleDB Optimization Engine
-------------------------------
Target: PostgreSQL 18 + TimescaleDB 2.23
Purpose: Enforce "HDD Turbo Mode" (Compression, Aggregation, Retention)
         on every application startup / migration.

Logic: Idempotent Checks (IF NOT EXISTS).
Target: 'radacct' (Hot/Warm/Cold Tiering).
"""

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession
from structlog import get_logger

logger = get_logger("app.db.timescale")


async def ensure_optimization(session: AsyncSession) -> None:
    """
    [CRITICAL] Enforce TimescaleDB optimizations.
    Called by safe_migrate.py after schema creation.
    """
    logger.info("timescaledb.optimization.start")

    try:
        # 1. CONVERT TO HYPERTABLE
        # ---------------------------------------------------------

        # [NEW] UserSessionEvent (Log Stream)
        result = await session.execute(
            text(
                "SELECT 1 FROM timescaledb_information.hypertables WHERE hypertable_name = 'user_session_events'"
            )
        )
        if not result.scalar():
            logger.info("timescaledb.user_session_events.converting")

            # [FIX] Dynamically find the PK name to ensure we drop the right constraint
            # This handles cases where Alembic or Postgres auto-generated a different name
            pk_result = await session.execute(
                text(
                    "SELECT conname FROM pg_constraint WHERE conrelid = 'user_session_events'::regclass AND contype = 'p'"
                )
            )
            pk_name = pk_result.scalar()

            if pk_name:
                logger.info("timescaledb.user_session_events.pk_drop", pk=pk_name)
                await session.execute(
                    text(
                        f"ALTER TABLE user_session_events DROP CONSTRAINT IF EXISTS {pk_name} CASCADE"
                    )
                )

            # Recreate PK (Composite: timestamp + id)
            # Note: The model already defines this composite PK, but if existing DB was standard,
            # we ensure it matches Timescale requirement.
            await session.execute(
                text("ALTER TABLE user_session_events ADD PRIMARY KEY (timestamp, id)")
            )

            # Convert
            await session.execute(
                text(
                    "SELECT create_hypertable('user_session_events', 'timestamp', if_not_exists => TRUE, migrate_data => TRUE)"
                )
            )
            logger.info("timescaledb.user_session_events.converted")

        # Check if compression is enabled for user_session_events
        result = await session.execute(
            text(
                "SELECT 1 FROM timescaledb_information.compression_settings WHERE hypertable_name = 'user_session_events'"
            )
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
            """)
            )
            # Policy: Compress logs older than 3 days (Hot -> Warm)
            job_check = await session.execute(
                text(
                    "SELECT 1 FROM timescaledb_information.jobs WHERE application_name LIKE '%Compression Policy%' AND hypertable_name = 'user_session_events'"
                )
            )
            if not job_check.scalar():
                await session.execute(
                    text(
                        "SELECT add_compression_policy('user_session_events', INTERVAL '3 days')"
                    )
                )

        # Check retention policy for user_session_events
        policy_check = await session.execute(
            text(
                "SELECT 1 FROM timescaledb_information.jobs WHERE application_name LIKE '%Retention Policy%' AND hypertable_name = 'user_session_events'"
            )
        )
        if not policy_check.scalar():
            # Retain high-volume raw logs for 90 days (Compliance)
            await session.execute(
                text(
                    "SELECT add_retention_policy('user_session_events', INTERVAL '90 days')"
                )
            )

        # [EXISTING] RadAcct logic follows...
        # Check if radacct is already a hypertable
        result = await session.execute(
            text(
                "SELECT 1 FROM timescaledb_information.hypertables WHERE hypertable_name = 'radacct'"
            )
        )
        if not result.scalar():
            logger.info("timescaledb.radacct.converting")
            # We must drop constraints that conflict with partitioning
            await session.execute(
                text(
                    "ALTER TABLE radacct DROP CONSTRAINT IF EXISTS radacct_pkey CASCADE"
                )
            )
            await session.execute(
                text(
                    "ALTER TABLE radacct DROP CONSTRAINT IF EXISTS radacct_acctuniqueid_key CASCADE"
                )
            )
            await session.execute(
                text("DROP INDEX IF EXISTS ix_radacct_unique_session")
            )

            # Enforce NOT NULL on partition column
            await session.execute(
                text("ALTER TABLE radacct ALTER COLUMN acctstarttime SET NOT NULL")
            )

            # Recreate PK (Composite)
            await session.execute(
                text(
                    "ALTER TABLE radacct ADD PRIMARY KEY (acctuniqueid, acctstarttime)"
                )
            )

            # Convert
            await session.execute(
                text(
                    "SELECT create_hypertable('radacct', 'acctstarttime', if_not_exists => TRUE, migrate_data => TRUE)"
                )
            )
            logger.info("timescaledb.radacct.converted")
        else:
            logger.debug("timescaledb.radacct.exists")

        # 2. ENABLE COMPRESSION (HDD OPTIMIZATION)
        # ---------------------------------------------------------
        # Check if compression is enabled
        result = await session.execute(
            text(
                "SELECT 1 FROM timescaledb_information.compression_settings WHERE hypertable_name = 'radacct'"
            )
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
            """)
            )

            # Add Policy (Compress > 1 Day)
            # Check if policy exists first to avoid error
            job_check = await session.execute(
                text(
                    "SELECT 1 FROM timescaledb_information.jobs WHERE application_name LIKE '%Compression Policy%' AND hypertable_name = 'radacct'"
                )
            )
            if not job_check.scalar():
                await session.execute(
                    text("SELECT add_compression_policy('radacct', INTERVAL '1 day')")
                )
            logger.info("timescaledb.compression.enabled")

        # 3. CONTINUOUS AGGREGATES
        # ---------------------------------------------------------
        # HOURLY VIEW
        # We use explicit check because 'IF NOT EXISTS' in CREATE MATERIALIZED VIEW
        # doesn't always handle 'WITH (timescaledb.continuous)' gracefully in all versions without warnings.
        view_check = await session.execute(
            text("SELECT to_regclass('public.analytics_hourly_usage')")
        )
        if not view_check.scalar():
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
            """)
            )
            # Add Refresh Policy
            await session.execute(
                text("""
                SELECT add_continuous_aggregate_policy('analytics_hourly_usage',
                    start_offset => INTERVAL '3 days',
                    end_offset => INTERVAL '1 hour',
                    schedule_interval => INTERVAL '30 minutes');
            """)
            )
            # Add Compression (Warm Tier)
            await session.execute(
                text(
                    "ALTER MATERIALIZED VIEW analytics_hourly_usage SET (timescaledb.compress = true)"
                )
            )
            await session.execute(
                text(
                    "SELECT add_compression_policy('analytics_hourly_usage', INTERVAL '7 days')"
                )
            )

        # DAILY VIEW
        view_check = await session.execute(
            text("SELECT to_regclass('public.analytics_daily_usage')")
        )
        if not view_check.scalar():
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
            """)
            )
            # Add Refresh Policy
            await session.execute(
                text("""
                SELECT add_continuous_aggregate_policy('analytics_daily_usage',
                    start_offset => INTERVAL '1 month',
                    end_offset => INTERVAL '1 day',
                    schedule_interval => INTERVAL '1 day');
            """)
            )
            # Add Compression (Cold Tier)
            await session.execute(
                text(
                    "ALTER MATERIALIZED VIEW analytics_daily_usage SET (timescaledb.compress = true)"
                )
            )
            await session.execute(
                text(
                    "SELECT add_compression_policy('analytics_daily_usage', INTERVAL '1 month')"
                )
            )

        # 4. RETENTION POLICIES
        # ---------------------------------------------------------
        # RadAcct (7 Days)
        policy_check = await session.execute(
            text(
                "SELECT 1 FROM timescaledb_information.jobs WHERE application_name LIKE '%Retention Policy%' AND hypertable_name = 'radacct'"
            )
        )
        if not policy_check.scalar():
            await session.execute(
                text("SELECT add_retention_policy('radacct', INTERVAL '7 days')")
            )

        # Hourly (6 Months)
        policy_check = await session.execute(
            text(
                "SELECT 1 FROM timescaledb_information.jobs WHERE application_name LIKE '%Retention Policy%' AND hypertable_name = 'analytics_hourly_usage'"
            )
        )
        if not policy_check.scalar():
            await session.execute(
                text(
                    "SELECT add_retention_policy('analytics_hourly_usage', INTERVAL '6 months')"
                )
            )

        # Daily (5 Years)
        policy_check = await session.execute(
            text(
                "SELECT 1 FROM timescaledb_information.jobs WHERE application_name LIKE '%Retention Policy%' AND hypertable_name = 'analytics_daily_usage'"
            )
        )
        if not policy_check.scalar():
            await session.execute(
                text(
                    "SELECT add_retention_policy('analytics_daily_usage', INTERVAL '5 years')"
                )
            )

        logger.info("timescaledb.optimization.complete")

    except Exception as e:
        logger.exception("timescaledb.optimization.error", error=str(e))
        # We don't raise here to avoid blocking app startup,
        # but we log CRITICAL because DB is not optimized.
