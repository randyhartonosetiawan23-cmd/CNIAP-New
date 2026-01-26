# ==============================================================================
# Test Environment Configuration
# ==============================================================================
# IMPORTANT: Environment overrides MUST be set BEFORE importing app modules
# to ensure settings are loaded with test-appropriate values.

# Override Docker hostnames with localhost for local testing (OUTSIDE DOCKER)
# If running inside Docker (e.g. via 'make test'), keep existing service names (db, redis, etc)
import os
from pathlib import Path

IN_DOCKER = Path("/.dockerenv").exists()

if not IN_DOCKER:
    os.environ["POSTGRES_SERVER"] = "localhost"
    os.environ["POSTGRES_PORT"] = "5432"
    os.environ["REDIS_HOST"] = "localhost"
    os.environ["RABBITMQ_HOST"] = "localhost"

# Set defaults (will be used if not set by docker-compose)
os.environ.setdefault("POSTGRES_USER", "nms_29_db_admin")
os.environ.setdefault("POSTGRES_PASSWORD", "iwloyZdAH3S4Aoct7hgltsAulnyLvPuQ")
os.environ.setdefault("POSTGRES_DB", "db_cniap")
# Disable SSL for local testing as dev DB is usually non-SSL
os.environ["POSTGRES_SSL_MODE"] = "disable"

if not IN_DOCKER:
    # Only set password/user defaults if not in docker (docker uses env files)
    # But actually, defaults are fine as fallback.
    pass

os.environ.setdefault("REDIS_PASSWORD", "dev_redis_pass_2025")
os.environ.setdefault("RABBITMQ_USER", "cniap_user")
os.environ.setdefault("RABBITMQ_PASS", "m/ID6bQ8o+juIcwSf//rwJjwrGW4ienD")
os.environ.setdefault("ENVIRONMENT", "testing")
os.environ["LOG_STRUCTURED"] = "false"

# Security keys - dev-safe defaults
os.environ.setdefault(
    "SECRET_KEY", "test_secret_key_for_pytest_only_not_for_production"
)
os.environ.setdefault("JWT_SECRET_KEY", "test_jwt_secret_for_pytest_only")
os.environ.setdefault("RADIUS_SECRET", "test_radius_secret_minimum_16_chars")
os.environ.setdefault(
    "ENCRYPTION_KEY", "c80d519b6fd0cfb18b9285e0caff7d26bfa1f95a665bd84e0fc7378c3bbf0476"
)
os.environ.setdefault(
    "AES_KEY_PII", "a8d80513f891d3e553f53e9c2e2f1eb43f03c1dcb24ca0ddf6126a4aa79be80b"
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

# ==============================================================================
# Standard Imports
# ==============================================================================
from collections.abc import AsyncGenerator  # noqa: E402
from typing import Any  # noqa: E402

import pytest  # noqa: E402
import pytest_asyncio  # noqa: E402
from app.core.config import settings  # noqa: E402
from app.domains.identity.models.auth_types_model import Permission  # noqa: F401, E402
from app.domains.identity.models.role_model import AdminRole, Role  # noqa: E402
from app.domains.identity.models.session_model import AdminSession  # noqa: E402
from app.domains.identity.models.user_model import AdminUser  # noqa: E402

# from app.main import app  # REMOVED: Lazy import in fixtures to avoid unrelated test overhead
from app.security.manager import get_password_hash  # noqa: E402
from httpx import ASGITransport, AsyncClient  # noqa: E402
from sqlalchemy import text  # noqa: E402
from sqlalchemy.ext.asyncio import (  # noqa: E402
    AsyncEngine,
    AsyncSession,
    create_async_engine,
)
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlmodel import SQLModel  # noqa: E402

# ==============================================================================
# Global Fixtures
# ==============================================================================


@pytest.fixture
def api_base_url() -> str:
    return f"{settings.API_V1_STR}"


# Track if schema has been reset in this test run
_schema_initialized = False


def preload_models():
    """
    Import all model modules to ensure SQLModel.metadata is fully populated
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


@pytest_asyncio.fixture(scope="function")
async def db_engine() -> AsyncGenerator[AsyncEngine]:
    """
    Setup database engine for tests.
    Uses function scope to match pytest-asyncio default loop scope.
    """
    global _schema_initialized
    from sqlalchemy.pool import NullPool

    # Use NullPool to prevent connection pooling issues during test cleanup
    engine = create_async_engine(
        settings.sqlalchemy_database_uri, future=True, poolclass=NullPool
    )

    # Only reset schema once per test run
    if not _schema_initialized:
        # Preload all models so create_all knows about them
        preload_models()

        async with engine.connect() as conn:
            await conn.execute(text("DROP SCHEMA IF EXISTS public CASCADE"))
            await conn.execute(text("CREATE SCHEMA public"))
            await conn.commit()

        # Re-create tables
        async with engine.begin() as conn:
            await conn.run_sync(SQLModel.metadata.create_all)

        _schema_initialized = True

    yield engine

    await engine.dispose()


@pytest_asyncio.fixture(scope="function")
async def db_session(db_engine: AsyncEngine) -> AsyncGenerator[AsyncSession]:
    """
    Yields an async database session that supports NESTED transactions.
    This allows code to call 'commit()' while still rolling back everything
    at the end of the test.
    """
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
        # Start a nested transaction (SAVEPOINT)
        # Any 'commit' in the session will commit this savepoint
        # and start a new one if managed by SQLAlchemy correctly,
        # but we'll manually manage the outer rollback.

        # [NOTE] For true commit interception, we'd need a listener,
        # but for most tests, just staying within the outer transaction is enough
        # as long as we rollback the outer one.

        yield session

    # Rollback the outer transaction - undoes ALL commits made during the test
    await trans.rollback()
    await connection.close()


@pytest_asyncio.fixture(scope="function")
async def async_client(
    db_engine: AsyncEngine, db_session: AsyncSession
) -> AsyncGenerator[AsyncClient]:
    """
    Yields an AsyncClient for testing API endpoints.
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
        async with AsyncClient(
            transport=transport, base_url="http://localhost"
        ) as client:
            yield client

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
    """
    Create a superuser for testing.

    NOTE: This creates user in test DB session. For API tests that need
    the user to be visible to the app, use the mock_superuser fixture instead.
    """
    # Check if superuser exists
    from sqlmodel import select

    res = await db_session.execute(
        select(AdminUser).where(AdminUser.username == settings.FIRST_SUPERUSER_USERNAME)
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
    res_role = await db_session.execute(select(Role).where(Role.name == "Super Admin"))
    super_role = res_role.scalars().first()

    if not super_role:
        super_role = Role(
            name="Super Admin",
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
            settings.FIRST_SUPERUSER_PASSWORD.get_secret_value()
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
    """
    Create a mock superuser without DB persistence.
    Use this for API tests to avoid session isolation issues.
    """
    from uuid import uuid4

    user = AdminUser(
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
    return user


@pytest_asyncio.fixture(scope="function")
async def auth_async_client(
    async_client: AsyncClient, superuser: AdminUser, db_session: AsyncSession
) -> AsyncGenerator[AsyncClient]:
    """
    Yields an authenticated AsyncClient (as superuser).
    Uses direct JWT creation with real DB user AND explicitly creates a server-side session.
    """
    import uuid
    from datetime import UTC, datetime, timedelta

    from app.core.config import settings
    from app.security.manager import create_access_token

    # Create server-side session
    jti = uuid.uuid4().hex
    expires_at = datetime.now(UTC) + timedelta(
        minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES
    )

    admin_session = AdminSession(
        token_id=jti,
        user_id=superuser.id,
        ip_address="127.0.0.1",
        expires_at=expires_at,
        user_agent="pytest-client",
        is_active=True,
    )
    db_session.add(admin_session)
    await db_session.commit()

    # Create token directly from superuser with JTI
    token = create_access_token(subject=str(superuser.public_id), jti=jti)

    # Inject token into client headers
    async_client.headers.update({"Authorization": f"Bearer {token}"})
    yield async_client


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
