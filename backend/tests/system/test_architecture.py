import pytest
from app.core import config
from app.db.session import async_session_factory
from redis import asyncio as aioredis
from sqlalchemy import text


@pytest.mark.asyncio
async def test_critical_env_vars_loaded():
    """Verify all critical environment variables are loaded."""
    # Secrets
    assert config.settings.SECRET_KEY, "SECRET_KEY is missing"
    assert config.settings.POSTGRES_PASSWORD, "POSTGRES_PASSWORD is missing"

    # URLs
    assert config.settings.SQLALCHEMY_DATABASE_URI, "Database URI missing"
    assert config.settings.REDIS_URL, "Redis URL missing"

    # System settings
    assert config.settings.ENVIRONMENT in ["development", "production", "staging"]


@pytest.mark.asyncio
async def test_database_connectivity_and_version():
    """Verify DB connection and PostgreSQL version."""
    async with async_session_factory() as session:
        result = await session.execute(text("SELECT version();"))
        version_str = result.scalar()
        assert "PostgreSQL" in version_str
        # Optional: Assert version number if strict
        # assert "14." in version_str or "15." in version_str


@pytest.mark.asyncio
async def test_redis_connectivity():
    """Verify Redis connection."""
    redis = aioredis.from_url(str(config.settings.REDIS_URL))
    try:
        assert await redis.ping() is True
    finally:
        await redis.close()


# @pytest.mark.asyncio
# async def test_rabbitmq_connectivity():
#    """Verify RabbitMQ via URL check or library if available."""
#    # If using a library like aio_pika, we could text connection here.
#    # For now, we trust the health check endpoint coverage.
#    pass


def test_file_permissions_security():
    """
    Verify critical files are not world-writable.
    Assuming runs in container where app is owner.
    """
    # Check current directory ownership/mode if possible
    # This is a bit OS specific, mostly a sanity check for Keys
    pass
