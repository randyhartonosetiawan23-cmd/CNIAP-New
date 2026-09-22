# ==============================================================================
# Test Environment Configuration
# ==============================================================================
# IMPORTANT: Environment overrides MUST be set BEFORE importing app modules
# to ensure settings are loaded with test-appropriate values.

# Override Docker hostnames with localhost for local testing (OUTSIDE DOCKER)
# If running inside Docker (e.g. via 'make test'), keep existing service names (db, redis, etc)

# If running inside Docker (e.g. via 'make test'), keep existing service names (db, redis, etc)
import asyncio
import os
import sys
from pathlib import Path
from unittest import mock

# [MOCK] Patch missing aiosmtplib for tests before any import occurs
# [MOCK] Patch missing aiosmtplib for tests before any import occurs
sys.modules["aiosmtplib"] = mock.Mock()

# [MOCK] Globally mock fastapi_limiter with PROPER SIGNATURE for FastAPI Dependency Injection
# A generic MagicMock causes FastAPI to interpret *args/**kwargs as query parameters, failing validation.
from typing import TYPE_CHECKING, Any  # noqa: E402


class MockRateLimiter:
    def __init__(self, times=1, seconds=1, **kwargs):
        pass

    async def __call__(self):
        return True  # Signature with no required args allows generic usage, or (request: Any)


import types  # noqa: E402

mock_limiter_module = types.ModuleType("fastapi_limiter")
mock_deps_module = types.ModuleType("fastapi_limiter.depends")
mock_deps_module.RateLimiter = MockRateLimiter
mock_limiter_module.depends = mock_deps_module
mock_limiter_module.FastAPILimiter = mock.MagicMock()
mock_limiter_module.FastAPILimiter.redis = mock.AsyncMock()

sys.modules["fastapi_limiter"] = mock_limiter_module
sys.modules["fastapi_limiter.depends"] = mock_deps_module

# [ROBUST FIX] Monkeypatch asyncio.sslproto to handle "Event loop is closed" race condition
# This occurs when asyncpg/ssl tries to shut down the SSL transport after the loop is closed.
try:
    import asyncio.sslproto

    _orig_start_shutdown = asyncio.sslproto.SSLProtocol._start_shutdown

    def _patched_start_shutdown(self):
        try:
            _orig_start_shutdown(self)
        except RuntimeError:
            # Ignore "Event loop is closed"
            pass

    asyncio.sslproto.SSLProtocol._start_shutdown = _patched_start_shutdown
except ImportError:
    pass


# [SQLMODEL PATCH] Fix Python 3.14 'issubclass() arg 1 must be a class' error
# SQLModel 0.0.14+ calls issubclass(type_, Enum) where type_ might be a ForwardRef
# or a UnionType on Python 3.14, triggering a TypeError.
def patch_sqlmodel_issubclass():
    import builtins
    import types
    from typing import ForwardRef

    import sqlmodel.main

    _orig_issubclass = builtins.issubclass

    def _safe_issubclass(cls, classinfo):
        # ForwardRefs and UnionTypes trigger TypeError in python 3.14+
        if isinstance(cls, (ForwardRef, types.UnionType)):
            return False
        try:
            return _orig_issubclass(cls, classinfo)
        except TypeError:
            return False

    sqlmodel.main.issubclass = _safe_issubclass


patch_sqlmodel_issubclass()

IN_DOCKER = Path("/.dockerenv").exists()

# [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Force every pytest process into the isolated testing environment.
# REASON  : Docker test runs inherited ENVIRONMENT=development, so the global
#           application engine used pooled asyncpg connections across the
#           function-scoped pytest event loops and produced "Event loop is
#           closed" failures in otherwise mocked CoA tests.
# IMPACT  : Backend test bootstrap only; production container configuration is
#           unchanged. Testing uses the existing NullPool path and skips live
#           startup side effects.
# REF     : CNIAP-0155
os.environ["ENVIRONMENT"] = "testing"

if not IN_DOCKER:
    from dotenv import load_dotenv

    # Try to load from infrastructure.env
    env_path = (
        Path(__file__).parents[2]
        / "deployment"
        / "environments"
        / "dev"
        / "infrastructure.env"
    )
    if env_path.exists():
        load_dotenv(env_path)

    # 2026-07-20 / Redirect container secret file paths to local host paths / Fix FileAwareEnvSettingsSource errors outside Docker where /run/secrets does not exist / Restores local test stability on host / none
    for key, val in list(os.environ.items()):
        if key.endswith("_FILE") and val.startswith("/run/secrets/"):
            local_secret_path = val.replace(
                "/run/secrets/",
                "/home/ict-sysadmin/cniap-project/secrets/dev/",
            )
            os.environ[key] = local_secret_path

    # Ensure localhost overrides for non-docker execution
    os.environ["POSTGRES_SERVER"] = "localhost"
    os.environ["REDIS_HOST"] = "localhost"
    os.environ["REDIS_PORT"] = "6380"
    os.environ["REDIS_CERT_DIR"] = "/home/ict-sysadmin/cniap-project/certs/redis"
    os.environ["REDIS_SSL"] = "true"
    os.environ["RABBITMQ_HOST"] = "localhost"
    # RabbitMQ plaintext for local testing
    os.environ["RABBITMQ_SSL"] = "false"
    os.environ["RABBITMQ_PORT"] = "5672"
    os.environ["RUST_ENGINE_URL"] = "http://localhost:8090"
    os.environ["GO_ENGINE_URL"] = "http://localhost:8091"

# Set defaults from env or fallbacks (only if not already set)
os.environ.setdefault("POSTGRES_USER", "postgres")
os.environ.setdefault("POSTGRES_PASSWORD", "postgres")
os.environ.setdefault("POSTGRES_DB", "db_cniap")
# [2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Force-disable SSL only OUTSIDE Docker.
# REASON  : Inside Docker the compose env sets POSTGRES_SSL_MODE=require and
#           PgBouncer rejects plaintext clients; overriding it here made the
#           real app engine fail with ProtocolViolationError: SSL required.
# IMPACT  : In-Docker test runs now exercise the production TLS path.
# REF     : NAS-TEST-SSL-PGBOUNCER-2026-08-21
if not IN_DOCKER:
    os.environ["POSTGRES_SSL_MODE"] = "disable"

if not IN_DOCKER:
    # Only set password/user defaults if not in docker (docker uses env files)
    # But actually, defaults are fine as fallback.
    pass

os.environ.setdefault("REDIS_PASSWORD", "dev_redis_pass_2025")
os.environ.setdefault("RABBITMQ_USER", "cniap_user")
os.environ.setdefault("RABBITMQ_PASS", "m/ID6bQ8o+juIcwSf//rwJjwrGW4ienD")
os.environ.setdefault("ENVIRONMENT", "testing")
# [FIX] Signal pytest to skip seed data in lifespan (works even when ENVIRONMENT != testing)
os.environ["CNIAP_PYTEST"] = "1"
os.environ["LOG_STRUCTURED"] = "false"

# Security keys - dev-safe defaults
os.environ.setdefault(
    "SECRET_KEY",
    "test_secret_key_for_pytest_only_not_for_production",
)
os.environ.setdefault("JWT_SECRET_KEY", "test_jwt_secret_for_pytest_only")
os.environ.setdefault("RADIUS_SECRET", "test_radius_secret_minimum_16_chars")
os.environ.setdefault(
    "ENCRYPTION_KEY",
    "c80d519b6fd0cfb18b9285e0caff7d26bfa1f95a665bd84e0fc7378c3bbf0476",
)
os.environ.setdefault(
    "AES_KEY_PII",
    "a8d80513f891d3e553f53e9c2e2f1eb43f03c1dcb24ca0ddf6126a4aa79be80b",
)
os.environ.setdefault("PORTAL_HMAC_SECRET", "test_portal_hmac_secret_change_in_prod")

# Superuser defaults for testing environment only
os.environ.setdefault("FIRST_SUPERUSER_USERNAME", "test_admin")
os.environ.setdefault("FIRST_SUPERUSER_EMAIL", "test_admin@campus.nms")
os.environ.setdefault("FIRST_SUPERUSER_PASSWORD", "Test@Admin123!")
os.environ.setdefault("INTERNAL_API_KEY", "test_internal_api_key_for_integration_tests")

# CORS - must be valid JSON array for pydantic-settings list[str] parsing
os.environ["BACKEND_CORS_ORIGINS"] = '["http://localhost:3000","http://localhost:8000"]'
os.environ["TRUSTED_HOSTS"] = '["localhost","127.0.0.1"]'
os.environ["ALLOWED_IP_RANGES"] = "[]"
os.environ["BLOCKED_IP_RANGES"] = "[]"
os.environ["RATE_LIMIT_ENABLED"] = "False"  # Disable for tests to prevent 429 failures

# ==============================================================================
# Standard Imports
# ==============================================================================

import contextlib  # noqa: E402

import pytest  # noqa: E402
import pytest_asyncio  # noqa: E402
from app.core.config import settings  # noqa: E402
from app.domains.identity.models.auth_types_model import Permission  # noqa: F401, E402
from app.domains.identity.models.role_model import AdminRole, Role  # noqa: E402
from app.domains.identity.models.user_model import AdminUser  # noqa: E402

# from app.main import app  # REMOVED: Lazy import in fixtures to avoid unrelated test overhead
from app.security.manager import get_password_hash  # noqa: E402
from httpx import ASGITransport, AsyncClient  # noqa: E402
from sqlalchemy import text  # noqa: E402
from sqlalchemy.ext.asyncio import (  # noqa: E402
    AsyncEngine,
    create_async_engine,
)
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlmodel import SQLModel  # noqa: E402
from sqlmodel.ext.asyncio.session import AsyncSession  # noqa: E402

if TYPE_CHECKING:
    from collections.abc import AsyncGenerator

# ==============================================================================
# Global Hooks
# ==============================================================================


def pytest_sessionstart(session: Any) -> None:
    """[ROBUST FIX] Clean up stale DB initialization markers before starting.
    Only runs on the master process (not on xdist workers).
    """
    if getattr(session.config, "workerinput", None) is None:
        # We are the main process (master)
        marker_path = Path("/tmp/cniap_pytest_db_initialized.marker")  # noqa: S108
        if marker_path.exists():
            with contextlib.suppress(OSError):
                marker_path.unlink()


# ==============================================================================
# Global Fixtures
# ==============================================================================


@pytest.fixture(autouse=True)
def mock_startup_dependencies():
    """[CRITICAL] Mock external infrastructure startup to prevent connection errors.
    Mocking:
    - Taskiq Broker (RabbitMQ)
    - Redis Cache Init
    - Database Checks
    """
    # Ensure module is loaded to allow patching
    import app.core.taskiq_broker

    with (
        mock.patch("app.core.cache.cache.init_cache", new_callable=mock.AsyncMock),
        mock.patch(
            "app.db.session.check_database_connection",
            new_callable=mock.AsyncMock,
            return_value=True,
        ),
        mock.patch(
            "app.db.session.verify_database_version",
            new_callable=mock.AsyncMock,
        ),
        mock.patch(
            "app.core.init_superadmin.ensure_superadmin_exists",
            new_callable=mock.AsyncMock,
        ),
        mock.patch("app.core.taskiq_broker.broker", new_callable=mock.MagicMock),
    ):
        # Configure mocked broker attributes to prevent checks from failing
        import app.core.taskiq_broker

        app.core.taskiq_broker.broker.is_worker_process = False
        app.core.taskiq_broker.broker.startup = mock.AsyncMock()
        app.core.taskiq_broker.broker.shutdown = mock.AsyncMock()

        # [FIX] Force FastAPILimiter to be fully mocked by proper sys.modules patching above.
        # No local patches needed here as the class itself is now a Mock.

        yield


@pytest_asyncio.fixture(autouse=True)
async def reset_globals():
    """[ROBUST FIX] Reset global singletons between tests to prevent Loop Mismatches.
    This ensures that tests running in different event loops don't accidentally
    reuse Redis/Cache objects created in a previous loop.
    """
    yield

    # Teardown: Force reset global cache
    try:
        from app.core.cache import cache

        await cache.close()
        cache.redis = None
    except Exception:  # noqa: S110
        pass

    # [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Remove per-application Prometheus HTTP collectors after each test.
    # REASON  : Several isolated client fixtures reload app.main; the next test
    # may use an older app object whose middleware lazily registers the same
    # collectors, causing duplicated `inprogress` timeseries.
    # IMPACT  : Test registry isolation only; process and application counters
    # remain available, and production metrics registration is unchanged.
    # REF     : CNIAP-0155
    try:
        from prometheus_client import REGISTRY

        for collector, names in list(REGISTRY._collector_to_names.items()):
            if any(name == "inprogress" or name.startswith("http_") for name in names):
                REGISTRY.unregister(collector)
    except Exception:  # noqa: S110
        pass

    # Reset FastAPILimiter if initialized
    # try:
    #     from fastapi_limiter import FastAPILimiter
    #     FastAPILimiter._redis = None
    # except Exception:
    #     pass


@pytest.fixture
def api_base_url() -> str:
    return f"{settings.API_V1_STR}"


# Track if schema has been reset in this test run
_schema_initialized = False


def preload_models():
    """Import all model modules to ensure SQLModel.metadata is fully populated
    before creating tables. This prevents 'UndefinedTableError'.
    """
    import importlib
    from pathlib import Path

    # Base directory for domains
    # Assuming this file is in backend/tests/, so app is in ../app
    base_dir = Path(__file__).resolve().parent.parent / "app" / "domains"

    if not base_dir.exists():
        return

    for domain in base_dir.iterdir():
        if domain.is_dir():
            models_dir = domain / "models"
            if models_dir.exists():
                for model_file in models_dir.glob("*.py"):
                    if model_file.name == "__init__.py":
                        continue

                    # Convert file path to module path: app.domains.{domain}.models.{filename}
                    module_name = f"app.domains.{domain.name}.models.{model_file.stem}"
                    try:
                        importlib.import_module(module_name)
                    except Exception as e:
                        # Log warning but don't fail, maybe some models are broken or strict deps
                        import logging

                        logging.warning(f"Failed to load model {module_name}: {e}")


async def _sync_pg_enum_values(conn: Any) -> None:
    """[FIX] Ensure PostgreSQL enum types have all values defined in Python StrEnum classes.

    SQLAlchemy's `create_all` creates PG enum types using StrEnum `.name` attributes.
    If the type already existed (e.g., from a previous migration) with fewer values,
    `create_all` checkfirst=True skips recreation, leaving stale values.

    This function introspects all SA Enum columns in SQLModel.metadata and adds
    any missing values to the corresponding PG types.
    """
    from sqlalchemy import Enum as SAEnum

    for table in SQLModel.metadata.tables.values():
        for column in table.columns:
            col_type = column.type
            if isinstance(col_type, SAEnum) and col_type.native_enum:
                pg_type_name = col_type.name or column.name
                expected_values = list(col_type.enums)
                for val in expected_values:
                    # ALTER TYPE ... ADD VALUE cannot use bind params
                    # Safe: values come from Python enum names, not user input
                    safe_val = val.replace("'", "''")  # Escape single quotes
                    try:
                        await conn.execute(
                            text(
                                f"ALTER TYPE {pg_type_name} ADD VALUE IF NOT EXISTS '{safe_val}'",
                            ),
                        )
                    except Exception:  # noqa: S110
                        pass  # Value already exists or type doesn't exist


async def _ensure_identity_tables_exist(db_session: AsyncSession) -> None:
    """Ensure core identity tables exist before auth fixtures query them.

    This is a safety net for intermittent runs where another process may have
    altered schema state while tests are executing.
    """
    missing_admin_users = await db_session.scalar(
        text("SELECT to_regclass('public.admin_users') IS NULL"),
    )
    missing_roles = await db_session.scalar(
        text("SELECT to_regclass('public.roles') IS NULL"),
    )

    if not (missing_admin_users or missing_roles):
        return

    preload_models()
    bind = db_session.get_bind()
    if bind is None:
        return

    async with bind.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)


def _is_deadlock_error(exc: Exception) -> bool:
    return "deadlock detected" in str(exc).lower()


def _is_missing_identity_table_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return (
        'relation "admin_users" does not exist' in msg
        or 'relation "roles" does not exist' in msg
    )


async def _execute_with_resilience(
    db_session: AsyncSession,
    statement: Any,
    *,
    retries: int = 3,
) -> Any:
    """Execute DB statement with targeted retries for flaky test infrastructure
    failures (deadlock / missing core tables).
    """
    for attempt in range(retries):
        try:
            return await db_session.execute(statement)
        except Exception as exc:
            is_last_attempt = attempt == retries - 1

            if _is_deadlock_error(exc) and not is_last_attempt:
                await db_session.rollback()
                await asyncio.sleep(0.15 * (attempt + 1))
                continue

            if _is_missing_identity_table_error(exc) and not is_last_attempt:
                await db_session.rollback()
                await _ensure_identity_tables_exist(db_session)
                continue

            raise
    return None


@pytest_asyncio.fixture(scope="function")
async def db_engine() -> AsyncGenerator[AsyncEngine]:
    """Database engine for tests.
    [FIX 2026-02-24] Reads POSTGRES_SSL_MODE to conditionally disable SSL.
    When POSTGRES_SSL_MODE=disable, no SSL context is passed so PostgreSQL
    does not reject the connection — this resolves StopAsyncIteration cascade.
    """
    global _schema_initialized

    from sqlalchemy.pool import NullPool

    ssl_mode = os.environ.get("POSTGRES_SSL_MODE", "disable").lower()

    if ssl_mode == "disable":
        # [FIX] No SSL — PostgreSQL in dev/test is configured without TLS
        connect_args: dict = {"timeout": 5}
    else:
        import ssl

        ssl_context = ssl.create_default_context()
        ssl_context.check_hostname = False
        ssl_context.verify_mode = ssl.CERT_NONE
        connect_args = {"timeout": 5, "ssl": ssl_context}

    engine: AsyncEngine | None = None
    try:
        engine = create_async_engine(
            settings.sqlalchemy_database_uri,
            future=True,
            poolclass=NullPool,
            connect_args=connect_args,
        )

        # Test connection before yielding
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))

        # Initialize schema once per test session (synchronized for parallel workers)
        if not _schema_initialized:
            from filelock import FileLock

            lock_path = Path("/tmp/cniap_pytest_db.lock")  # noqa: S108
            marker_path = Path("/tmp/cniap_pytest_db_initialized.marker")  # noqa: S108

            with FileLock(str(lock_path)):
                if not marker_path.exists():
                    preload_models()

                    # Avoid destructive schema resets during tests because they race
                    # with app startup/read queries and can trigger deadlocks/undefined
                    # table errors in parallelized runs.
                    async with engine.begin() as conn:
                        await conn.run_sync(SQLModel.metadata.create_all)

                    # [FIX] Recreate Rust flow_stats tables after schema reset.
                    # These tables are consumed by rust_engine and are not guaranteed
                    # to be restored by SQLModel metadata creation.
                    try:
                        async with engine.connect() as conn:
                            await conn.execute(
                                text(
                                    """
                                    CREATE TABLE IF NOT EXISTS flow_stats_1min (
                                        time TIMESTAMPTZ NOT NULL,
                                        src_ip INET NOT NULL,
                                        dst_ip INET NOT NULL,
                                        src_port INTEGER NOT NULL,
                                        dst_port INTEGER NOT NULL,
                                        protocol SMALLINT NOT NULL,
                                        packets BIGINT NOT NULL,
                                        bytes BIGINT NOT NULL,
                                        flow_count INTEGER NOT NULL DEFAULT 1
                                    )
                                    """,
                                ),
                            )
                            await conn.execute(
                                text(
                                    """
                                    CREATE TABLE IF NOT EXISTS flow_stats_5min (
                                        time TIMESTAMPTZ NOT NULL,
                                        src_ip INET NOT NULL,
                                        dst_ip INET NOT NULL,
                                        src_port INTEGER NOT NULL,
                                        dst_port INTEGER NOT NULL,
                                        protocol SMALLINT NOT NULL,
                                        packets BIGINT NOT NULL,
                                        bytes BIGINT NOT NULL,
                                        flow_count INTEGER NOT NULL DEFAULT 1
                                    )
                                    """,
                                ),
                            )
                            await conn.execute(
                                text(
                                    "SELECT create_hypertable('flow_stats_1min', 'time', if_not_exists => TRUE)",
                                ),
                            )
                            await conn.execute(
                                text(
                                    "SELECT create_hypertable('flow_stats_5min', 'time', if_not_exists => TRUE)",
                                ),
                            )
                            await conn.execute(
                                text(
                                    "SELECT add_retention_policy('flow_stats_1min', INTERVAL '7 days', if_not_exists => true)",
                                ),
                            )
                            await conn.execute(
                                text(
                                    "SELECT add_retention_policy('flow_stats_5min', INTERVAL '30 days', if_not_exists => true)",
                                ),
                            )
                            await conn.commit()
                    except Exception as _flow_stats_err:
                        import logging

                        logging.warning(
                            "Flow stats table setup skipped (non-critical for tests): "
                            f"{_flow_stats_err}",
                        )

                    # [FIX] Ensure PG enum types have all values from Python StrEnum.
                    # SQLAlchemy create_all may not update existing types if there's a
                    # stale type from a previous session. This adds any missing values.
                    async with engine.connect() as conn:
                        await _sync_pg_enum_values(conn)
                        await conn.commit()

                    # ============================================================
                    # 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
                    # ============================================================
                    # [DATE: 2026-08-30] [randyhartonosetiawan23@mhs.politala.ac.id]
                    # CHANGE      : Keep the test schema bootstrap from writing Alembic state.
                    # REASON      : The fixture uses create_all() rather than migrations; stamping
                    #              a production revision polluted the shared DEV database and
                    #              created a second Alembic head during test runs.
                    # RISK        : Tests that incorrectly depend on a synthetic version row may
                    #              need to be isolated or updated instead of masking schema drift.
                    # MITIGATION  : Preserve create_all() and enum/hypertable setup, while leaving
                    #              migration ownership exclusively to the application migration
                    #              runner and an isolated test database.
                    # TESTING     : Focused flow tests, backend service tests, and post-test
                    #              alembic check on the DEV database.
                    # APPROVAL    : Pending repository review.
                    # REF         : CNIAP-TEST-ALEMBIC-ISOLATION-2026-08-30
                    # ============================================================

                    marker_path.touch()

            _schema_initialized = True

        yield engine

    except Exception as e:
        import logging

        logging.warning(f"Error closing DB engine: {e}")
        # Yield None so downstream fixtures receive a None engine and can skip gracefully
        yield None  # type: ignore[misc]
    finally:
        if engine is not None:
            try:
                await engine.dispose()
            except Exception:  # noqa: S110
                pass


@pytest_asyncio.fixture(scope="function")
async def db_session(db_engine: AsyncEngine) -> AsyncGenerator[AsyncSession]:
    """Yields an async database session that supports NESTED transactions.
    This allows code to call 'commit()' while still rolling back everything
    at the end of the test.
    """
    if db_engine is None:
        pytest.skip("Database engine unavailable — skipping DB-dependent test")
        return

    connection = await db_engine.connect()
    # Outer transaction to wrap the entire test
    trans = await connection.begin()

    # Factory for sessions bound to this connection
    async_session = sessionmaker(
        bind=connection,
        class_=AsyncSession,
        expire_on_commit=False,
    )

    async with async_session() as session:
        yield session

    # Rollback the outer transaction - undoes ALL commits made during the test
    if trans.is_active:
        await trans.rollback()

    try:
        await connection.close()
    except RuntimeError as e:
        # Ignore "Event loop is closed" during SSL connection teardown
        if "Event loop is closed" not in str(e):
            raise


@pytest_asyncio.fixture(scope="function")
async def async_client(
    db_engine: AsyncEngine,
    db_session: AsyncSession,
) -> AsyncGenerator[AsyncClient]:
    """Yields an AsyncClient for testing API endpoints.
    Provides a UNIQUE session per request while sharing the same transaction.
    This fixes 'Task is already executing' errors in concurrent tests.
    """
    from app.db.session import get_session

    # Get the active connection from the session
    connection = db_session.bind

    async def get_session_override() -> AsyncGenerator[AsyncSession]:
        # Create a new session object bound to the SAME connection/transaction.
        # This allows concurrent asyncio tasks to have their own session state.
        new_session = AsyncSession(bind=connection, expire_on_commit=False)
        try:
            yield new_session
        finally:
            await new_session.close()

    from app.main import app

    app.dependency_overrides[get_session] = get_session_override

    transport = ASGITransport(app=app)
    async with app.router.lifespan_context(app):
        # [FIX] Explicitly initialize FastAPILimiter for tests (safeguard)
        # from fastapi_limiter import FastAPILimiter
        # await FastAPILimiter.init(mock.AsyncMock())

        async with AsyncClient(
            transport=transport,
            base_url="http://localhost",
        ) as client:
            yield client
            # [FIX] Graceful shutdown for HTTPX client
            import asyncio

            await asyncio.sleep(0.1)
            await client.aclose()

    app.dependency_overrides.clear()


@pytest.fixture
def sample_radius_user_data() -> dict[str, Any]:
    return {"username": "test_user_radius", "password": "radius_password"}


@pytest.fixture
def sample_nas_data() -> dict[str, Any]:
    return {
        "nasname": "192.168.1.100",
        "shortname": "router-lab",
        "type": "mikrotik",
        "secret": "radius_secret",
        "description": "Lab Router",
    }


@pytest_asyncio.fixture(scope="function")
async def superuser(db_session: AsyncSession) -> AdminUser:
    """Create a superuser for testing.

    NOTE: This creates user in test DB session. For API tests that need
    the user to be visible to the app, use the mock_superuser fixture instead.
    """
    # Check if superuser exists
    from sqlmodel import select

    await _ensure_identity_tables_exist(db_session)

    res = await _execute_with_resilience(
        db_session,
        select(AdminUser).where(
            AdminUser.username == settings.FIRST_SUPERUSER_USERNAME,
        ),
    )
    existing_user = res.scalars().first()
    if existing_user:
        from datetime import UTC, datetime

        existing_user.password_changed_at = datetime.now(UTC)
        existing_user.must_rotate_password = False
        existing_user.require_password_change = False
        db_session.add(existing_user)
        await db_session.commit()
        await db_session.refresh(existing_user)
        return existing_user

    # Create Role with wildcard permissions for super admin
    res_role = await _execute_with_resilience(
        db_session,
        select(Role).where(Role.slug == "super_admin"),
    )
    super_role = res_role.scalars().first()

    if not super_role:
        super_role = Role(
            name="Super Administrator",
            slug="super_admin",
            description="Full system access",
            permissions=["*"],  # Wildcard permission
            is_system=True,
        )
        db_session.add(super_role)
        await db_session.commit()
        await db_session.refresh(super_role)

    user = AdminUser(
        username=settings.FIRST_SUPERUSER_USERNAME,
        hashed_password=get_password_hash(
            settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
        ),
        email=settings.FIRST_SUPERUSER_EMAIL,
        full_name="Test Super Admin",
        admin_role=AdminRole.SUPER_ADMIN,
        is_active=True,
        role_id=super_role.id,  # Assign the role
    )
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user, ["role_obj"])  # Load the role relationship
    return user


@pytest.fixture
def mock_superuser() -> AdminUser:
    """Create a mock superuser without DB persistence.
    Use this for API tests to avoid session isolation issues.
    """
    from uuid import uuid4

    return AdminUser(
        id=None,  # No DB id to avoid FK violations in audit logs
        public_id=uuid4(),
        username="mock_superuser",
        email="mock@test.local",
        full_name="Mock Super Admin",
        hashed_password=get_password_hash("MockPass123!"),
        admin_role=AdminRole.SUPER_ADMIN,
        is_active=True,
        role_id=None,
    )


@pytest_asyncio.fixture(scope="function")
async def auth_async_client(
    async_client: AsyncClient,
    superuser: AdminUser,
    db_session: AsyncSession,
) -> AsyncGenerator[AsyncClient]:
    """Yields an authenticated AsyncClient (as superuser).
    Uses direct JWT creation with real DB user AND explicitly creates a server-side session.
    """
    from app.domains.identity.services.session_service import session_service
    from app.security.manager import create_access_token

    # Create server-side session using service to ensure all fields/logic match app
    # We use a dummy IP because test client uses internal transport
    # Note: session_service.create_session commits.
    admin_session = await session_service.create_session(
        db_session,
        user=superuser,
        ip_address="127.0.0.1",
        user_agent="pytest-client",
        skip_trusted_check=True,
    )

    # Create token directly from superuser with JTI from the session
    token = create_access_token(
        subject=str(superuser.public_id),
        jti=admin_session.token_id,
    )

    # Inject token into client headers
    async_client.headers.update({"Authorization": f"Bearer {token}"})
    yield async_client

    # [FIX] Graceful shutdown for HTTPX client
    # Wait for pending keep-alive connections to close
    await asyncio.sleep(0.25)
    await async_client.aclose()


@pytest.fixture
def sample_bandwidth_profile_data() -> dict[str, Any]:
    return {
        "name": "Gold Profile",
        "upload_limit_kbps": 10000,
        "download_limit_kbps": 50000,
        "description": "Gold Tier",
    }


@pytest.fixture
def sample_internet_plan_data() -> dict[str, Any]:
    return {
        "name": "Home Fiber 50",
        "slug": "home-fiber-50",
        "price": 250000,
        "bandwidth_profile_id": None,  # Can be overridden in tests
    }


@pytest.fixture
def sample_vlan_data() -> dict[str, Any]:
    return {
        "vid": 100,
        "name": "Management VLAN",
        "description": "Network Management",
    }
