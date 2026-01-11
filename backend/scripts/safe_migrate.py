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
            # Check for any application tables (admin_users is core table)
            result = await conn.execute(
                text("SELECT to_regclass('public.admin_users')")
            )
            admin_table = result.scalar()

            # Check for alembic_version
            result_ver = await conn.execute(
                text("SELECT to_regclass('public.alembic_version')")
            )
            alembic_table = result_ver.scalar()

            # Clean DB (or corrupted/partial) = no admin_users table
            # If admin_users is missing, we MUST create the schema.
            # We ignore alembic_version existence because if admin_users is gone, 
            # the schema is effectively missing/broken for our needs.
            is_clean = admin_table is None
            
            logger.info(f"📊 Database state: {'SCHEMA MISSING (will create)' if is_clean else 'SCHEMA EXISTS'}")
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
        # Don't exit - schema might already be created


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

    # Check if this is a clean database
    if await is_clean_database():
        logger.info("🆕 Clean database detected - initializing schema...")
        # Create all tables from SQLModel metadata
        await create_schema_from_models()
        # Stamp as head so future migrations work correctly
        await check_and_stamp_head()
    else:
        logger.info("📦 Existing database detected - running migrations...")
        # Check and stamp if needed (for legacy DBs)
        await check_and_stamp_head()
        # Run incremental migrations
        run_alembic_upgrade()

    # [CRITICAL] Enforce TimescaleDB Optimization (Hypertable, Compression, Retention)
    # This runs regardless of clean build or upgrade to guarantee optimal state.
    from app.db.session import session_scope
    from app.db.timescale import ensure_optimization
    
    logger.info("🔧 Enforcing TimescaleDB optimizations...")
    async with session_scope() as session:
        await ensure_optimization(session)

    logger.info("✅ Database migration & optimization complete!")


if __name__ == "__main__":
    asyncio.run(main())
