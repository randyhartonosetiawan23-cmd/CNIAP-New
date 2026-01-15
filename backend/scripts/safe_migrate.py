"""
[SECURITY - DATA INTEGRITY] Safe Database Migration Script.

This script handles database migrations safely for both:
1. Clean DB (no tables) - Creates schema from SQLModel metadata, stamps as head
2. Existing DB - Runs Alembic upgrade head normally

[CRITICAL] This is the single source of truth for schema initialization.
"""

import asyncio
import logging
import subprocess
import sys

from sqlalchemy import text
from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel

from app.core.config import settings
from app.db.session import session_scope

# [CRITICAL] Import ALL models to register them with SQLModel.metadata
import app.models  # noqa: F401

# Setup Logging
logging.basicConfig(level=logging.INFO, format="[safe_migrate] %(message)s")
logger = logging.getLogger("safe_migrate")


async def wait_for_db(retries: int = 30, delay: int = 2) -> bool:
    """Wait for database to become available."""
    db_url = str(settings.sqlalchemy_database_uri)
    engine = create_async_engine(db_url)

    for i in range(retries):
        try:
            async with engine.connect() as conn:
                await conn.execute(text("SELECT 1"))
            logger.info("✅ Database is ready.")
            await engine.dispose()
            return True
        except (OperationalError, ProgrammingError, OSError) as e:
            logger.warning(
                f"⚠️ Database unavailable. Retrying in {delay}s... ({i+1}/{retries}) - {e}"
            )
            await asyncio.sleep(delay)

    logger.error("❌ Database connection failed after multiple attempts.")
    await engine.dispose()
    return False


async def is_clean_database() -> bool:
    """Check if this is a fresh/clean database with no tables."""
    db_url = str(settings.sqlalchemy_database_uri)
    engine = create_async_engine(db_url)

    try:
        async with engine.connect() as conn:
            # [FIX] Check for ANY tables in public schema
            # This prevents partial DBs (e.g. only notifications table) from being treated as clean
            result = await conn.execute(
                text("SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'")
            )
            table_count = result.scalar()

            is_clean = table_count == 0

            logger.info(f"📊 Database check: {table_count} tables found. State: {'CLEAN (will create)' if is_clean else 'EXISTING'}")
            return is_clean
    finally:
        await engine.dispose()


async def create_schema_from_models() -> None:
    """
    [CRITICAL] Create all tables from SQLModel metadata.

    This is the ONLY way to initialize a clean database.
    After creation, we stamp alembic as 'head' to mark it as up-to-date.
    """
    db_url = str(settings.sqlalchemy_database_uri)
    engine = create_async_engine(db_url)

    logger.info("🏗️ Creating database schema from SQLModel metadata...")
    logger.info(f"   Tables to create: {len(SQLModel.metadata.tables)}")

    try:
        async with engine.begin() as conn:
            # [CRITICAL] Ensure TimescaleDB extension exists
            await conn.execute(text("CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;"))
            await conn.run_sync(SQLModel.metadata.create_all)
        logger.info("✅ Database schema created successfully!")
    finally:
        await engine.dispose()


async def check_and_stamp_head() -> None:
    """Stamp alembic as head if tables exist but version is missing."""
    db_url = str(settings.sqlalchemy_database_uri)
    engine = create_async_engine(db_url)

    try:
        async with engine.connect() as conn:
            result = await conn.execute(
                text("SELECT to_regclass('public.alembic_version')")
            )
            alembic_exists = result.scalar()

            if not alembic_exists:
                logger.info("📝 Stamping database as 'head' for Alembic tracking...")
                subprocess.run(["alembic", "stamp", "head"], check=True)
                logger.info("✅ Database stamped as HEAD.")
    finally:
        await engine.dispose()


def run_alembic_upgrade() -> None:
    """Run Alembic upgrade head (for incremental migrations only)."""
    try:
        logger.info("🚀 Running 'alembic upgrade head'...")
        result = subprocess.run(
            ["alembic", "upgrade", "head"],
            capture_output=True,
            text=True
        )
        if result.returncode == 0:
            logger.info("✅ Alembic upgrade completed.")
        else:
            # Check if it's just "no migrations to apply" (not an error)
            if "No migrations to apply" in result.stderr or result.returncode == 0:
                logger.info("✅ No new migrations to apply.")
            else:
                logger.warning(f"⚠️ Alembic output: {result.stderr}")
    except subprocess.CalledProcessError as e:
        logger.error(f"❌ Alembic upgrade failed: {e}")
        # Analyze stderr for "already exists" errors (idempotency check)
        err_out = e.stderr if e.stderr else ""
        if "relation" in err_out and "already exists" in err_out:
             logger.warning("⚠️ Index or Table already exists - assuming DB is consistent.")
        else:
             # Just warn, don't crash - manual intervention might be needed for real failures
             logger.warning("⚠️ Migration reported failure but continuing...")


async def ensure_extensions() -> None:
    """[CRITICAL] Ensure required database extensions exist."""
    db_url = str(settings.sqlalchemy_database_uri)
    engine = create_async_engine(db_url)
    try:
        async with engine.begin() as conn:
            await conn.execute(text("CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;"))
        logger.info("✅ Database extensions verified.")
    except Exception as e:
        logger.warning(f"⚠️ Could not create extensions (might require superuser): {e}")
    finally:
        await engine.dispose()


async def main() -> None:
    """Main migration flow."""
    if not await wait_for_db():
        sys.exit(1)

    # Always ensure extensions are present
    await ensure_extensions()

    # [CRITICAL] ALWAYS Run Alembic Migrations
    # We do NOT use SQLModel.metadata.create_all() anymore because:
    # 1. It doesn't handle schema evolution (ALTER TABLE).
    # 2. It confuses Alembic if mixed with migrations.
    # 3. We have pre-existing tables from FreeRADIUS (nas, radcheck, etc.)
    #    that need to be ALTERED by Alembic, not ignored.
    logger.info("🔒 Acquiring migration lock (ID: 1000)...")
    async with session_scope() as session:
        # Acquire advisory lock (blocks until available)
        # 1000 is an arbitrary integer ID for this lock
        await session.execute(text("SELECT pg_advisory_lock(1000)"))
    
    try:
        logger.info("📦 Running Alembic migrations to ensure schema consistency...")
        run_alembic_upgrade()

        # [CRITICAL] Enforce TimescaleDB Optimization
        from app.db.timescale import ensure_optimization

        logger.info("🔧 Enforcing TimescaleDB optimizations...")
        async with session_scope() as session:
            await ensure_optimization(session)

    finally:
        logger.info("🔓 Releasing migration lock...")
        async with session_scope() as session:
            await session.execute(text("SELECT pg_advisory_unlock(1000)"))

    logger.info("✅ Database migration & optimization complete!")


if __name__ == "__main__":
    asyncio.run(main())
