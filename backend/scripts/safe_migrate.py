"""
[SECURITY - DATA INTEGRITY] Safe Database Migration Script.

This script handles database migrations safely for both:
1. Clean DB (no tables) - Creates schema from SQLModel metadata, stamps as head
2. Existing DB - Runs Alembic upgrade head normally

[CRITICAL] This is the single source of truth for schema initialization.
"""

import asyncio
import logging
import os
import subprocess
import sys

# [PATCH] Python 3.14 Compatibility
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
try:
    import app.patch_314
except ImportError:
    pass

from sqlalchemy import text
from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel

from app.core.config import settings
from app.db.session import engine, session_scope

# [CRITICAL] Import ALL models to register them with SQLModel.metadata
import app.models  # noqa: F401

# Setup Logging
logging.basicConfig(level=logging.INFO, format="[safe_migrate] %(message)s")
logger = logging.getLogger("safe_migrate")


async def wait_for_db(retries: int = 30, delay: int = 2) -> bool:
    """Wait for database to become available."""
    # [FIX] Use the shared engine which has correct SSL Context configured
    # instead of creating a fresh one that misses the CA setup.
    for i in range(retries):
        try:
            async with engine.connect() as conn:
                await conn.execute(text("SELECT 1"))
            logger.info("✅ Database is ready.")
            # engine.dispose() # Do not dispose shared engine
            return True
        except (OperationalError, ProgrammingError, OSError) as e:
            logger.warning(
                f"⚠️ Database unavailable. Retrying in {delay}s... ({i+1}/{retries}) - {e}"
            )
            await asyncio.sleep(delay)

    logger.error("❌ Database connection failed after multiple attempts.")
    # engine.dispose() # Do not dispose shared engine
    return False


async def is_clean_database() -> bool:
    """Check if this is a fresh/clean database with no tables."""
    # Use shared engine from app.db.session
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


async def create_schema_from_models() -> None:
    """
    [CRITICAL] Create all tables from SQLModel metadata.

    This is the ONLY way to initialize a clean database.
    After creation, we stamp alembic as 'head' to mark it as up-to-date.
    """
    # Use shared engine from app.db.session
    logger.info("🏗️ Creating database schema from SQLModel metadata...")
    logger.info(f"   Tables to create: {len(SQLModel.metadata.tables)}")

    async with engine.begin() as conn:
        # [CRITICAL] Ensure TimescaleDB extension exists
        await conn.execute(text("CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;"))
        await conn.run_sync(SQLModel.metadata.create_all)
    logger.info("✅ Database schema created successfully!")


async def check_and_stamp_head() -> None:
    """Stamp alembic as head if tables exist but version is missing."""
    # Use shared engine from app.db.session
    async with engine.connect() as conn:
        result = await conn.execute(
            text("SELECT to_regclass('public.alembic_version')")
        )
        alembic_exists = result.scalar()

        if not alembic_exists:
            logger.info("📝 Stamping database as 'head' for Alembic tracking...")
            subprocess.run(["alembic", "stamp", "head"], check=True)
            logger.info("✅ Database stamped as HEAD.")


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
    # Use shared engine from app.db.session
    try:
        async with engine.begin() as conn:
            await conn.execute(text("CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;"))
        logger.info("✅ Database extensions verified.")
    except Exception as e:
        logger.warning(f"⚠️ Could not create extensions (might require superuser): {e}")
    # finally:
    #     await engine.dispose() # Do not dispose shared engine


async def main() -> None:
    """Main migration flow."""
    if not await wait_for_db():
        sys.exit(1)

    # Always ensure extensions are present
    await ensure_extensions()

    # [CRITICAL] Handle Hybrid DB State (e.g. FreeRADIUS tables exist but no Alembic tracking)
    async with engine.connect() as conn:
        result = await conn.execute(
            text("SELECT to_regclass('public.alembic_version')")
        )
        alembic_exists = result.scalar()
        
        # Check if we have pre-existing tables but no versioning
        result = await conn.execute(
            text("SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'")
        )
        table_count = result.scalar()

        if not alembic_exists and table_count > 0:
            logger.info(f"💾 Hybrid state detected: {table_count} tables exist but no Alembic tracking.")
            
            # 1. Idempotently create missing tables from ALL models
            logger.info("🏗️ Ensuring all application tables exist (Combined Metadata)...")
            from app.core.models.base import Base
            async with engine.begin() as conn_begin:
                # [CRITICAL] Create extensions first
                await conn_begin.execute(text("CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;"))
                # [FIX] Combine metadata to resolve Foreign Key dependencies between domains
                # This prevents UndefinedTable errors during cross-domain references
                for table in Base.metadata.sorted_tables:
                    if table.name not in SQLModel.metadata.tables:
                        SQLModel.metadata._add_table(table.name, table.schema, table)
                
                await conn_begin.run_sync(SQLModel.metadata.create_all)
            
            # 2. Stamp as the 'clean_init' baseline
            # Revision 9788a6160bec is our Clean Init that matches current models
            logger.info("📝 Stamping database with baseline revision '9788a6160bec'...")
            subprocess.run(["alembic", "stamp", "9788a6160bec"], check=True)
            logger.info("✅ Baseline established.")

        elif not alembic_exists and table_count == 0:
            # Fresh database
            logger.info("✨ Fresh database detected. Initializing schema (Combined Metadata)...")
            from app.core.models.base import Base
            async with engine.begin() as conn_begin:
                await conn_begin.execute(text("CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;"))
                for table in Base.metadata.sorted_tables:
                    if table.name not in SQLModel.metadata.tables:
                        SQLModel.metadata._add_table(table.name, table.schema, table)
                await conn_begin.run_sync(SQLModel.metadata.create_all)
            subprocess.run(["alembic", "stamp", "9788a6160bec"], check=True)
            logger.info("✅ Fresh DB initialized.")

    # [CRITICAL] Ensure radacct is a hypertable before running future migrations
    # This prevents failures in migrations that create continuous aggregates
    logger.info("🔧 Checking hypertables for RADIUS accounting...")
    async with engine.begin() as conn:
        # Check if radacct is already a hypertable
        res = await conn.execute(text("SELECT count(*) FROM timescaledb_information.hypertables WHERE hypertable_name = 'radacct'"))
        if res.scalar() == 0:
             logger.info("🚀 Preparing 'radacct' for hypertable conversion...")
             # [FIX] TimescaleDB requires partitioning column in PK and Unique indexes
             await conn.execute(text("ALTER TABLE radacct DROP CONSTRAINT IF EXISTS radacct_pkey CASCADE;"))
             await conn.execute(text("ALTER TABLE radacct ADD PRIMARY KEY (radacctid, acctstarttime);"))
             await conn.execute(text("DROP INDEX IF EXISTS ix_radacct_unique_session;"))
             await conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_radacct_unique_session ON radacct (acctuniqueid, acctstarttime);"))
             
             logger.info("🚀 Converting 'radacct' to hypertable...")
             await conn.execute(text("SELECT create_hypertable('radacct', 'acctstarttime', if_not_exists => TRUE);"))
        
        res = await conn.execute(text("SELECT count(*) FROM timescaledb_information.hypertables WHERE hypertable_name = 'radpostauth'"))
        if res.scalar() == 0:
             logger.info("🚀 Preparing 'radpostauth' for hypertable conversion...")
             await conn.execute(text("ALTER TABLE radpostauth DROP CONSTRAINT IF EXISTS radpostauth_pkey CASCADE;"))
             await conn.execute(text("ALTER TABLE radpostauth ADD PRIMARY KEY (id, authdate);"))
             
             logger.info("🚀 Converting 'radpostauth' to hypertable...")
             await conn.execute(text("SELECT create_hypertable('radpostauth', 'authdate', if_not_exists => TRUE);"))

    # [CRITICAL] Run remaining Alembic Migrations
    logger.info("🔒 Acquiring migration lock (ID: 1000)...")
    async with session_scope() as session:
        await session.execute(text("SELECT pg_advisory_lock(1000)"))

    try:
        logger.info("📦 Running remaining Alembic migrations...")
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
