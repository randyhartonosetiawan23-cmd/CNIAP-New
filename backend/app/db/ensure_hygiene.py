import asyncio
import sys

from app.db.session import AsyncSessionLocal
from sqlalchemy import text
from structlog import get_logger

logger = get_logger("db.hygiene")


async def verify_hygiene() -> None:
    """
    Verify TimescaleDB hygiene (Hypertables, Compression, Retention).
    """
    logger.info("hygiene.check.start")
    issues = []

    async with AsyncSessionLocal() as session:
        # 1. Check Hypertables
        # ---------------------------------------------------------
        expected_hypertables = [
            "radacct",
            "user_session_events",
        ]

        for table in expected_hypertables:
            result = await session.execute(
                text(
                    "SELECT 1 FROM timescaledb_information.hypertables "
                    "WHERE hypertable_name = :table",
                ),
                {"table": table},
            )
            if not result.scalar():
                issues.append(f"MISSING_HYPERTABLE: {table}")
            else:
                logger.info("hygiene.check.hypertable.ok", table=table)

        # 2. Check Compression Policies
        # ---------------------------------------------------------
        expected_compression = [
            "radacct",
            "user_session_events",
            "analytics_hourly_usage",  # Materialized View
            "analytics_daily_usage",  # Materialized View
        ]

        for table in expected_compression:
            # Check if compression enabled
            result = await session.execute(
                text(
                    "SELECT 1 FROM timescaledb_information.compression_settings "
                    "WHERE hypertable_name = :table",
                ),
                {"table": table},
            )
            if not result.scalar():
                issues.append(f"COMPRESSION_DISABLED: {table}")

            # Check if policy exists
            job = await session.execute(
                text(
                    "SELECT 1 FROM timescaledb_information.jobs "
                    "WHERE application_name LIKE '%Compression Policy%' "
                    "AND hypertable_name = :table",
                ),
                {"table": table},
            )
            if not job.scalar():
                issues.append(f"MISSING_COMPRESSION_POLICY: {table}")
            else:
                logger.info("hygiene.check.compression.ok", table=table)

        # 3. Check Retention Policies
        # ---------------------------------------------------------
        expected_retention = [
            "radacct",
            "user_session_events",
            "analytics_hourly_usage",
            "analytics_daily_usage",
        ]

        for table in expected_retention:
            job = await session.execute(
                text(
                    "SELECT 1 FROM timescaledb_information.jobs "
                    "WHERE application_name LIKE '%Retention Policy%' "
                    "AND hypertable_name = :table",
                ),
                {"table": table},
            )
            if not job.scalar():
                issues.append(f"MISSING_RETENTION_POLICY: {table}")
            else:
                logger.info("hygiene.check.retention.ok", table=table)

    if issues:
        logger.error("hygiene.check.failed", issues=issues)
        print("\n[!] Hygiene Check FAILED:")  # noqa: T201
        for issue in issues:
            print(f" - {issue}")  # noqa: T201
        sys.exit(1)

    logger.info("hygiene.check.passed")
    print("\n[+] Hygiene Check PASSED")  # noqa: T201


if __name__ == "__main__":
    try:
        asyncio.run(verify_hygiene())
    except Exception as e:
        print(f"Error: {e}")  # noqa: T201
        sys.exit(1)
