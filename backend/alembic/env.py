"""
[SECURITY] Alembic Migration Environment Configuration.

* Database schema migrations dengan AsyncEngine support
* OWASP A02 (Cryptographic Failures) - Secure credential handling
* OWASP A03 (Injection) - Safe migration execution
* TimescaleDB & PostGIS compatibility

[DATA INTEGRITY] Features:
- Explicit naming conventions untuk constraints
- Ignored system tables (TimescaleDB, PostGIS)
- Async/Sync migration support
- Comprehensive error handling

[ASVS V8.3] Data Protection & Migration Safety.
"""

from __future__ import annotations

import asyncio
import sys
from logging.config import fileConfig
from typing import Any

# [CRITICAL] Import ALL models untuk SQLModel.metadata
# * Import ini triggers loading semua models ke metadata
# * Required agar Alembic dapat detect schema changes
import app.models  # noqa: F401
from alembic import context
from app.core.config import settings
from app.core.models.base import Base
from sqlalchemy import pool
from sqlalchemy.engine import Connection
from sqlalchemy.exc import DatabaseError, OperationalError, ProgrammingError
from sqlalchemy.ext.asyncio import async_engine_from_config
from sqlmodel import SQLModel
from structlog import get_logger

logger = get_logger("alembic.env")

# ==============================================================================
# 1. METADATA & NAMING CONVENTION
# ==============================================================================

# [DATA INTEGRITY] Explicit constraint naming convention
# * Critical untuk PostgreSQL migrations (ALTER/DROP operations)
# * Ensures consistent constraint names across environments
# * Prevents migration failures due to auto-generated names
naming_convention = {
    "ix": "ix_%(column_0_label)s",  # Index
    "uq": "uq_%(table_name)s_%(column_0_name)s",  # Unique constraint
    "ck": "ck_%(table_name)s_%(constraint_name)s",  # Check constraint
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",  # Foreign key
    "pk": "pk_%(table_name)s",  # Primary key
}

# [CRITICAL] Target metadata untuk migrations
# Include SQLAlchemy Declarative Base metadata used by selected domains.
SQLModel.metadata.naming_convention = naming_convention
target_metadata = [SQLModel.metadata, Base.metadata]

logger.debug(
    "alembic.metadata.loaded",
    tables_count=sum(len(metadata.tables) for metadata in target_metadata),
    naming_convention_enabled=True,
)

# ==============================================================================
# 2. ALEMBIC CONFIGURATION
# ==============================================================================

config = context.config

# [SECURITY] Load logging configuration if available
if config.config_file_name is not None:
    try:
        fileConfig(config.config_file_name)
        logger.debug("alembic.logging.configured", config_file=config.config_file_name)
    except (OSError, KeyError, ValueError) as e:  # !! FIX BLE001: Specific exceptions
        # [AUDIT] Config file errors (file not found, parsing errors)
        logger.warning(
            "alembic.logging.failed",
            error=str(e),
            fallback="Using default logging",
        )

# [OWASP A02] Override URL dengan environment variable
# * Prevents hardcoded credentials dalam alembic.ini
# * Uses secure config.py settings
try:
    database_url = str(settings.sqlalchemy_database_uri)
    config.set_main_option("sqlalchemy.url", database_url)
    logger.info(
        "alembic.database.configured",
        host=settings.POSTGRES_SERVER,
        database=settings.POSTGRES_DB,
        ssl_mode=settings.POSTGRES_SSL_MODE,
    )
except (
    ValueError,
    AttributeError,
    KeyError,
) as e:  # !! FIX BLE001: Specific exceptions
    # [CRITICAL] Settings configuration errors
    logger.critical(
        "alembic.database.config_failed",
        error=str(e),
    )
    sys.exit(1)


# ==============================================================================
# 3. MIGRATION FILTERS (TimescaleDB & PostGIS Support)
# ==============================================================================


def include_object(
    obj: Any,
    name: str,
    type_: str,
    reflected: bool,
    compare_to: Any,
) -> bool:
    """
    [DATA INTEGRITY] Filter objects untuk migration.

    * Prevents Alembic from touching system/extension tables
    * Critical untuk environments with TimescaleDB or PostGIS
    * Ignores internal partition tables

    Args:
        obj: Database object being considered
        name: Object name
        type_: Object type (table, column, index, etc.)
        reflected: Whether object was reflected from database
        compare_to: Object being compared to (for autogenerate)

    Returns:
        True if object should be included in migration, False otherwise
    """
    if type_ == "table":
        # [SECURITY] System/extension tables that MUST NOT be touched
        ignored_tables = {
            # PostGIS tables
            "spatial_ref_sys",
            "geometry_columns",
            "geography_columns",
            "raster_columns",
            "raster_overviews",
            # TimescaleDB internal tables
            "_timescaledb_internal",
            "_timescaledb_catalog",
            "_timescaledb_config",
            "_timescaledb_cache",
            "timescaledb_information",
            # Alembic version table
            "alembic_version",
            # Runtime-managed Timescale tables not represented in ORM metadata
            "flow_stats_1min",
            "flow_stats_5min",
        }

        # [DATA INTEGRITY] Ignore system tables
        if name in ignored_tables:
            logger.debug("alembic.table.ignored", table=name, reason="System table")
            return False

        # [DATA INTEGRITY] Ignore TimescaleDB partition tables (prefix _hyper)
        if name.startswith("_hyper"):
            logger.debug("alembic.table.ignored", table=name, reason="Partition table")
            return False

    if type_ == "index" and name == "ix_radacct_unique_session":
        logger.debug(
            "alembic.index.ignored",
            index=name,
            reason="Runtime-managed index",
        )
        return False

    if type_ == "index" and reflected and compare_to is None:
        table_name = getattr(getattr(obj, "table", None), "name", None)
        if table_name in {"flow_stats_1min", "flow_stats_5min"}:
            logger.debug(
                "alembic.index.ignored",
                index=name,
                table=table_name,
                reason="Runtime-managed table",
            )
            return False

    return True


def compare_type(
    _context: Any,
    inspected_column: Any,
    metadata_column: Any,
    inspected_type: Any,
    metadata_type: Any,
) -> bool | None:
    """Suppress false-positive type diffs for custom SQLAlchemy wrappers."""
    table_name = getattr(inspected_column.table, "name", "")
    column_name = inspected_column.name

    if table_name == "admin_users" and column_name == "mfa_secret":
        if metadata_type.__class__.__name__ == "EncryptedString":
            return False

    if table_name == "monitoring_alerts" and column_name == "ai_insight":
        if metadata_type.__class__.__name__ == "AutoString":
            return False

    return None


# ==============================================================================
# 4. OFFLINE MIGRATIONS (SQL Script Generation)
# ==============================================================================


def run_migrations_offline() -> None:
    """
    [SECURITY] Run migrations in 'offline' mode.

    * Generates SQL script without database connection
    * Useful untuk review schema changes before applying
    * Safe untuk production deployment pipelines

    Usage:
        alembic upgrade head --sql > migration.sql
    """
    url = config.get_main_option("sqlalchemy.url")

    if not url:
        logger.critical("alembic.offline.no_url")
        sys.exit(1)

    try:
        context.configure(
            url=url,
            target_metadata=target_metadata,
            literal_binds=True,
            dialect_opts={"paramstyle": "named"},
            # [DATA INTEGRITY] Compare types and defaults
            compare_type=compare_type,
            compare_server_default=True,
            # [SECURITY] Filter system tables
            include_object=include_object,
            # [AUDIT] Render schema items explicitly
            render_as_batch=False,
        )

        logger.info("alembic.offline.started")

        with context.begin_transaction():
            context.run_migrations()

        logger.info("alembic.offline.completed")

    except (
        ValueError,
        AttributeError,
        KeyError,
    ) as e:  # !! FIX BLE001: Specific exceptions
        # [CRITICAL] Settings configuration errors
        logger.critical(
            "alembic.database.config_failed",
            error=str(e),
        )
        sys.exit(1)


# ==============================================================================
# 5. ONLINE MIGRATIONS (Async Engine Support)
# ==============================================================================


def do_run_migrations(connection: Connection) -> None:
    """
    [DATA INTEGRITY] Execute migrations synchronously within async context.

    * Called by run_sync() from async connection
    * Ensures proper transaction handling
    * Comprehensive migration configuration

    Args:
        connection: Database connection (sync mode within async)
    """
    try:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            # [DATA INTEGRITY] Type and default comparison
            compare_type=compare_type,
            compare_server_default=True,
            # [SECURITY] Filter system tables
            include_object=include_object,
            # [AUDIT] Transaction per migration file
            transaction_per_migration=True,
        )

        with context.begin_transaction():
            context.run_migrations()

    except (ProgrammingError, OperationalError, DatabaseError) as e:
        logger.exception(
            "alembic.migration.database_error",
            error=str(e),
            error_type=type(e).__name__,
        )
        raise
    except Exception as e:
        logger.exception(
            "alembic.migration.unexpected_error",
            error=str(e),
        )
        raise


async def run_migrations_online() -> None:
    """
    [SECURITY] Run migrations in 'online' mode dengan AsyncEngine.

    * Uses async engine untuk compatibility dengan app architecture
    * NullPool untuk migration safety (no connection reuse)
    * Graceful error handling dan cleanup

    Usage:
        alembic upgrade head
    """
    # [SECURITY] Get configuration section safely
    configuration = config.get_section(config.config_ini_section, {})
    if configuration is None:
        configuration = {}

    # [OWASP A02] Override URL dengan secure settings
    configuration["sqlalchemy.url"] = str(settings.sqlalchemy_database_uri)

    connect_args = {}

    # [SECURITY] Inject SSL Context if configured (Sync with session.py)
    if settings.POSTGRES_SSL_MODE != "disable":
        import ssl
        from pathlib import Path

        has_valid_ca = (
            bool(settings.DB_SSL_ROOT_CERT)
            and Path(settings.DB_SSL_ROOT_CERT).is_file()
            and Path(settings.DB_SSL_ROOT_CERT).stat().st_size > 0
        )

        if has_valid_ca:
            ssl_context = ssl.create_default_context(
                purpose=ssl.Purpose.SERVER_AUTH,
                cafile=settings.DB_SSL_ROOT_CERT,
            )
            # [SECURITY] Disable hostname check for dev aliases (critical for Docker)
            ssl_context.check_hostname = False
            if settings.DB_SSL_CERT and settings.DB_SSL_KEY:
                ssl_context.load_cert_chain(
                    certfile=settings.DB_SSL_CERT,
                    keyfile=settings.DB_SSL_KEY,
                )
            connect_args["ssl"] = ssl_context
        else:
            connect_args["ssl"] = True
    else:
        # [2026-05-18] engineer@sistem.id
        # CHANGE  : Explicitly set connect_args["ssl"] to False when SSL mode is disabled.
        # REASON  : Prevent asyncpg/alembic from negotiating SSL with PgBouncer which causes handshake failure.
        # IMPACT  : database migrations
        # REF     : PGBOUNCER-SSL-BYPASS
        connect_args["ssl"] = False

    configuration["connect_args"] = connect_args

    try:
        # [SECURITY] Create async engine dengan NullPool
        # * NullPool prevents connection reuse during migrations
        # * Safer for schema changes
        connectable = async_engine_from_config(
            configuration,
            prefix="sqlalchemy.",
            poolclass=pool.NullPool,
        )

        logger.info("alembic.online.started", database=settings.POSTGRES_DB)

        # [DATA INTEGRITY] Execute migrations
        async with connectable.connect() as connection:
            await connection.run_sync(do_run_migrations)

        logger.info("alembic.online.completed")

    except (OperationalError, DatabaseError) as e:
        logger.exception(
            "alembic.online.database_error",
            error=str(e),
            host=settings.POSTGRES_SERVER,
            database=settings.POSTGRES_DB,
        )
        sys.exit(1)
    except Exception as e:
        logger.exception(
            "alembic.online.failed",
            error=str(e),
        )
        sys.exit(1)
    finally:
        # [SECURITY] Always dispose engine
        try:
            await connectable.dispose()
            logger.debug("alembic.engine.disposed")
        except (
            DatabaseError,
            OperationalError,
        ) as e:  # !! FIX BLE001: Specific exceptions
            logger.warning("alembic.engine.dispose_failed", error=str(e))


# ==============================================================================
# 6. MIGRATION EXECUTION ENTRYPOINT
# ==============================================================================

# [AUDIT] Log migration mode
if context.is_offline_mode():
    logger.info("alembic.mode.offline", action="Generating SQL script")
    run_migrations_offline()
else:
    logger.info("alembic.mode.online", action="Applying migrations to database")
    asyncio.run(run_migrations_online())
