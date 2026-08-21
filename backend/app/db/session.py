"""[SECURITY] Database Core Module - CNIAP Enterprise v0.9.

* High Performance Async Engine with TimescaleDB Support
* OWASP A02 (Cryptographic Failures) - SSL/TLS encryption
* OWASP A03 (Injection) - Parameterized queries enforced
* Zero Trust - Connection validation, monitoring, auditing

[PERF] Optimizations:
- orjson for JSON serialization (5-10x faster than stdlib)
- Connection pooling with self-healing
- Statement timeout enforcement
- JIT disabled for OLTP workload

[ASVS V8.3] Data Protection Requirements (Level 2).
"""

from __future__ import annotations

import ssl
from contextlib import asynccontextmanager
from pathlib import Path
from typing import TYPE_CHECKING, Any

import orjson
from app.core.config import settings
from sqlalchemy import event, text
from sqlalchemy.exc import DBAPIError, SQLAlchemyError
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import NullPool
from structlog import get_logger

if TYPE_CHECKING:
    from collections.abc import AsyncGenerator

    from sqlalchemy.engine import Connection

logger = get_logger("app.database")

# ==============================================================================
# 1. PERFORMANCE & SERIALIZATION HELPERS
# ==============================================================================


def _orjson_serializer(obj: Any) -> str:
    """[PERF] High-performance JSON serialization using orjson.

    * 5-10x faster than json.dumps()
    * Returns str because SQLAlchemy expects string, not bytes

    Args:
        obj: Python object to serialize (dict, list, etc.)

    Returns:
        str: JSON string representation.

    Note:
        Type 'Any' necessary because JSON can represent arbitrary objects.
        This is exempt from ANN401 rule.

    """
    return orjson.dumps(obj).decode("utf-8")


def _orjson_deserializer(json_str: str | bytes) -> Any:
    """[PERF] High-performance JSON deserialization using orjson.

    Args:
        json_str: JSON string or bytes to deserialize.

    Returns:
        Any: Deserialized Python object.

    """
    return orjson.loads(json_str)


# ==============================================================================
# 2. DATABASE ENGINE CONFIGURATION
# ==============================================================================

# [PERF 2026-05-13] Optimized for 4-core CPU + 32GB RAM + 3000-4000 devices
# Tuning priorities:
# 1. Higher pool size for concurrent operations (400 max connections)
# 2. Larger overflow for burst traffic
# 3. Shorter recycle to prevent stale connections
# 4. Longer timeout for HDD query delays
POOL_SIZE = getattr(settings, "DB_POOL_SIZE", 100)  # Increased from 20
MAX_OVERFLOW = getattr(settings, "DB_MAX_OVERFLOW", 150)  # Increased from 10
POOL_RECYCLE = getattr(settings, "DB_POOL_RECYCLE", 1800)  # 30 min (from 1 hour)
POOL_TIMEOUT = getattr(
    settings,
    "DB_POOL_TIMEOUT",
    60,
)  # Increased from 30s (HDD queries slower)
POOL_PRE_PING = getattr(settings, "DB_POOL_PRE_PING", True)  # Self-healing

# [OWASP A03] Query Safety Configuration
STATEMENT_TIMEOUT = getattr(settings, "DB_STATEMENT_TIMEOUT", 60000)  # 60s in ms
QUERY_TIMEOUT = getattr(settings, "DB_QUERY_TIMEOUT", 30)  # 30s

# [SECURITY] SSL/TLS Configuration
# * For production, use settings.DB_SSL_CERT, DB_SSL_KEY, DB_SSL_ROOT_CERT
connect_args: dict[str, Any] = {
    "server_settings": {
        # [AUDIT] Tag connection in pg_stat_activity for monitoring
        "application_name": f"{settings.PROJECT_NAME} - API",
        # [DATA INTEGRITY] UTC timezone for consistency
        "timezone": "UTC",
    },
    # [PERF] Disable asyncpg statement cache (SQLAlchemy handles this)
    "statement_cache_size": 0,
    # [SECURITY] Command timeout (client-side, seconds)
    "command_timeout": QUERY_TIMEOUT,
}

# [SECURITY] Add SSL/TLS parameters if configured
# [2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Branch on effective_postgres_ssl instead of the raw field.
# REASON  : SSL_ENABLED upgrades disable->require at the settings layer, but
#           this check read the raw value and could build a plaintext engine
#           while every other consumer (sync URI, fixtures) used TLS —
#           producing ProtocolViolationError against TLS-only PgBouncer.
# IMPACT  : Async engine TLS decision consistency across all entrypoints.
# REF     : NAS-TEST-SSL-PGBOUNCER-2026-08-21
if settings.effective_postgres_ssl != "disable":
    # [OWASP A02] Create proper SSL Context for asyncpg
    # asyncpg does NOT accept 'ssl_ca', 'ssl_cert', etc. as direct kwargs.
    # It requires an ssl.SSLContext object passed purely as 'ssl'.

    has_valid_ca = (
        bool(settings.DB_SSL_ROOT_CERT)
        and Path(settings.DB_SSL_ROOT_CERT).is_file()
        and Path(settings.DB_SSL_ROOT_CERT).stat().st_size > 0
    )

    if has_valid_ca:
        # Custom CA Trust (e.g. self-signed)
        ssl_context = ssl.create_default_context(
            purpose=ssl.Purpose.SERVER_AUTH,
            cafile=settings.DB_SSL_ROOT_CERT,
        )
        # [SECURITY] Docker DNS/IP often mismatch in dev/internal networks
        # We verify the CA, but relax hostname check to allow 'db' vs 'localhost' aliases
        ssl_context.check_hostname = False
        if settings.DB_SSL_CERT and settings.DB_SSL_KEY:
            ssl_context.load_cert_chain(
                certfile=settings.DB_SSL_CERT,
                keyfile=settings.DB_SSL_KEY,
            )
        connect_args["ssl"] = ssl_context
    else:
        # Standard System Trust (e.g. RDS, generic public certs)
        # True = ssl.create_default_context()
        connect_args["ssl"] = True

    logger.info(
        "database.ssl.enabled",
        ssl_mode=settings.effective_postgres_ssl,
        ssl_cert_configured=bool(settings.DB_SSL_CERT),
        ssl_root_cert=settings.DB_SSL_ROOT_CERT,
    )
else:
    # [2026-05-18] engineer@sistem.id
    # CHANGE  : Explicitly set connect_args["ssl"] to False when SSL mode is disabled.
    # REASON  : Prevent asyncpg from negotiating SSL with PgBouncer which causes handshake failure.
    # IMPACT  : database session
    # REF     : PGBOUNCER-SSL-BYPASS
    connect_args["ssl"] = False

# ==============================================================================
# 3. ENGINE INITIALIZATION WITH ERROR HANDLING
# ==============================================================================

try:
    # [SECURITY] Determine pooling strategy based on environment
    # NOTE: For async engines, SQLAlchemy auto-selects AsyncAdaptedQueuePool
    # * Don't explicitly set poolclass=QueuePool (causes error with async)
    if settings.ENVIRONMENT == "testing":
        # [TESTING] NullPool for test isolation
        poolclass = NullPool
        logger.info("database.pool.nullpool", reason="Testing environment")
    else:
        # [PROD] Use default (AsyncAdaptedQueuePool for async engines)
        poolclass = None  # Let SQLAlchemy choose appropriate pool

    # [PERF] Build engine kwargs
    engine_kwargs: dict[str, Any] = {
        "echo": settings.DB_SQL_ECHO,
        "future": True,
        "json_serializer": _orjson_serializer,
        "json_deserializer": _orjson_deserializer,
        "connect_args": connect_args,
    }

    # [SECURITY] Add poolclass only if explicitly set
    if poolclass is not None:
        engine_kwargs["poolclass"] = poolclass
        # NullPool does not support pool_*, pre_ping, recycle arguments
    else:
        # [PROD] Set pool size for default AsyncAdaptedQueuePool
        # [PERF] Increased pool size for high concurrency (Enterprise)
        engine_kwargs["pool_size"] = POOL_SIZE
        engine_kwargs["max_overflow"] = MAX_OVERFLOW
        engine_kwargs["pool_pre_ping"] = POOL_PRE_PING
        engine_kwargs["pool_recycle"] = POOL_RECYCLE
        engine_kwargs["pool_timeout"] = POOL_TIMEOUT

    engine: AsyncEngine = create_async_engine(
        # [OWASP] Use property from config.py
        str(settings.sqlalchemy_database_uri),
        **engine_kwargs,
    )

    logger.info(
        "database.engine.initialized",
        pool_size=POOL_SIZE if poolclass is None else "null",
        max_overflow=MAX_OVERFLOW if poolclass is None else "null",
        ssl_mode=settings.POSTGRES_SSL_MODE,
        statement_timeout_ms=STATEMENT_TIMEOUT,
        command_timeout_s=QUERY_TIMEOUT,
    )

except (ValueError, SQLAlchemyError) as e:
    # [CRITICAL] Database engine initialization failure
    logger.critical(
        "database.engine.failed",
        error=str(e),
        error_type=type(e).__name__,
        database_uri_host=settings.POSTGRES_SERVER,
    )
    raise


# ==============================================================================
# 4. ENGINE EVENT LISTENERS (Security & Monitoring)
# ==============================================================================


@event.listens_for(engine.sync_engine, "connect")
def _on_connect(dbapi_conn: Connection, _connection_record: object) -> None:
    """[SECURITY] Connection-level security configuration.

    * Executed once per new connection to database
    * Sets connection-level parameters for security

    Args:
        dbapi_conn: Low-level database connection.
        _connection_record: SQLAlchemy connection record (unused).

    """
    # [OWASP A03] Set statement timeout at connection level (defense in depth)
    # * This ensures timeout even if session-level setting fails
    cursor = dbapi_conn.cursor()
    cursor.execute(f"SET statement_timeout = {STATEMENT_TIMEOUT}")
    cursor.close()

    logger.debug(
        "database.connection.secured",
        statement_timeout_ms=STATEMENT_TIMEOUT,
    )


@event.listens_for(engine.sync_engine, "checkout")
def _on_checkout(
    _dbapi_conn: Connection,
    _connection_record: object,
    _connection_proxy: object,
) -> None:
    """[AUDIT] Log connection checkout from pool.

    * Useful for monitoring pool exhaustion
    * Can be disabled in production for performance
    """
    if settings.DB_POOL_LOGGING:
        logger.debug(
            "database.pool.checkout",
            pool_size=engine.pool.size(),
            pool_checkedin=engine.pool.checkedin(),
        )


# ==============================================================================
# 5. SESSION FACTORY
# ==============================================================================

# [PERF] Factory create AsyncSession instances
# * expire_on_commit=False: Required for async SQLAlchemy
# * autoflush=False: Manual control over flush timing
AsyncSessionLocal: async_sessionmaker[AsyncSession] = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    autoflush=False,
    expire_on_commit=False,
)

# [COMPAT] Alias for backward compatibility
async_session_factory = AsyncSessionLocal


# ==============================================================================
# 6. DEPENDENCY INJECTION (FastAPI)
# ==============================================================================


async def get_session() -> AsyncGenerator[AsyncSession]:
    """[ZERO-TRUST] Dependency injection for FastAPI route handlers.

    * Provides isolated database session per-request
    * Automatic rollback on unhandled exceptions
    * Context manager ensures connection cleanup

    Usage:
        @router.get("/users")
        async def get_users(session: AsyncSession = Depends(get_session)):
            result = await session.execute(select(User))
            return result.scalars().all()

    Yields:
        AsyncSession: Isolated database session for this request

    """
    async with AsyncSessionLocal() as session:
        try:
            yield session
            # [AUDIT] Commit handled by service layer (Unit of Work pattern)
            # * Controller should not commit directly
        except DBAPIError as e:
            # [SECURITY] Database-level error (connection, query, etc.)
            await session.rollback()
            logger.exception(
                "database.session.dbapi_error",
                error=str(e),
                original_error=str(e.orig) if e.orig else None,
            )
            raise
        except SQLAlchemyError as e:
            # [SECURITY] SQLAlchemy-level error (ORM, mapping, etc.)
            await session.rollback()
            logger.exception(
                "database.session.sqlalchemy_error",
                error=str(e),
            )
            raise
        except Exception as e:
            # [DATA INTEGRITY] Rollback on any unhandled exception
            await session.rollback()
            # [FIX] Don't log HTTP exceptions (401/403/404) as DB errors —
            # they are expected application-level errors propagating through
            # the session context manager, not actual database issues.
            from starlette.exceptions import HTTPException as StarletteHTTPException

            if isinstance(e, StarletteHTTPException):
                raise
            logger.exception(
                "database.session.unexpected_error",
                error=str(e),
                error_type=type(e).__name__,
            )
            raise


# ==============================================================================
# 7. WORKER / SCRIPT UTILITIES
# ==============================================================================


async def create_session() -> AsyncSession:
    """[PERF] Manual session creation for background workers/scripts.

    * Caller MUST close session manually
    * Use context manager when possible

    Returns:
        AsyncSession: New database session.

    Example:
        session = await create_session()
        try:
            # Do work
            await session.commit()
        finally:
            await session.close()

    """
    return AsyncSessionLocal()


@asynccontextmanager
async def session_scope() -> AsyncGenerator[AsyncSession]:
    """[SECURITY] Context manager for background tasks.

    * Auto-commit on success
    * Auto-rollback on exception
    * Guaranteed cleanup

    Usage:
        async with session_scope() as session:
            user = User(name="Test")
            session.add(user)
            # Auto-committed on exit

    Yields:
        AsyncSession: Managed database session

    """
    session = AsyncSessionLocal()
    try:
        yield session
        await session.commit()
    except Exception as e:
        await session.rollback()
        logger.exception(
            "database.session_scope.error",
            error=str(e),
        )
        raise
    finally:
        await session.close()


# ==============================================================================
# 8. HEALTH CHECK UTILITIES
# ==============================================================================


async def check_database_connection() -> bool:
    """[AUDIT] Health check for database connectivity.

    * Used by /health endpoint
    * Returns True if database accessible, False otherwise

    Returns:
        bool: Database connection status.

    Example:
        if not await check_database_connection():
            logger.error("Database unavailable!")

    """
    try:
        async with AsyncSessionLocal() as session:
            # [SECURITY] Simple SELECT 1 query to check connectivity
            result = await session.execute(text("SELECT 1"))
            result.scalar_one()
            return True
    except (DBAPIError, SQLAlchemyError) as e:
        # [AUDIT] TRY400 fix: Use exception() instead of error()
        logger.exception(
            "database.health_check.failed",
            error=str(e),
        )
        return False


async def verify_database_version() -> str:
    """[AUDIT] Verify compatible PostgreSQL version (Target: 18.x).

    * Logs the server version on startup.
    * Warns if version mismatch.
    """
    try:
        async with AsyncSessionLocal() as session:
            result = await session.execute(text("SHOW server_version;"))
            version = result.scalar()

            # [AUDIT] Version Check
            if version and not version.startswith("18."):
                logger.warning(
                    "database.version.mismatch",
                    expected="18.x",
                    found=version,
                    note="System optimized for PG18. Performance may vary.",
                )
            else:
                logger.info(
                    "database.version.verified",
                    version=version,
                    status="COMPLIANT",
                )

            return str(version)
    except Exception as e:
        logger.exception("database.version.check_failed", error=str(e))
        return "unknown"


async def get_database_stats() -> dict[str, Any]:
    """[AUDIT] Retrieve database statistics for monitoring.

    Returns:
        dict: Dictionary with pool stats and connection info.

    Example:
        stats = await get_database_stats()
        logger.info("DB stats", **stats)

    """
    return {
        "pool_size": engine.pool.size() if hasattr(engine.pool, "size") else "N/A",
        "pool_checked_in": (
            engine.pool.checkedin() if hasattr(engine.pool, "checkedin") else "N/A"
        ),
        "pool_overflow": (
            engine.pool.overflow() if hasattr(engine.pool, "overflow") else "N/A"
        ),
        "pool_checked_out": (
            engine.pool.checked_out_connections
            if hasattr(engine.pool, "checked_out_connections")
            else "N/A"
        ),
    }


# ==============================================================================
# 9. GRACEFUL SHUTDOWN
# ==============================================================================


async def close_database() -> None:
    """[SECURITY] Graceful shutdown for database connections.

    * Disposes engine and closes all connections
    * Should be called on application shutdown

    Example:
        @app.on_event("shutdown")
        async def shutdown_event():
            await close_database()

    """
    logger.info("database.closing", status="initiated")
    await engine.dispose()
    logger.info("database.closed", status="completed")


# ==============================================================================
# EXPORTS
# ==============================================================================

__all__ = [
    "AsyncSessionLocal",
    "async_session_factory",
    "check_database_connection",
    "close_database",
    "create_session",
    "engine",
    "get_database_stats",
    "get_session",
    "session_scope",
    "verify_database_version",
]
