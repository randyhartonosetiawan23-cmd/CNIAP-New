import os
from pathlib import Path
from unittest import mock

import pytest
from app.core.config import Settings


@pytest.fixture
def mock_env_vars():
    """Provide a minimal set of environment variables for testing Settings."""
    return {
        "POSTGRES_SERVER": "localhost",
        "POSTGRES_USER": "testuser",
        "POSTGRES_DB": "testdb",
        "POSTGRES_PASSWORD": "testpassword",
        "REDIS_HOST": "localhost",
        "RABBITMQ_HOST": "localhost",
        "RABBITMQ_USER": "test_service",
        "RABBITMQ_PASS": "test_rabbit_password",
        "FIRST_SUPERUSER_USERNAME": "admin",
        "FIRST_SUPERUSER_PASSWORD": "adminpassword",
        "FIRST_SUPERUSER_EMAIL": "admin@example.com",
        "SECRET_KEY": "supersecretkey_must_be_very_long_for_validation_32_chars",
        "RADIUS_SECRET": "radius_secret_must_be_16_chars",
    }


@pytest.fixture(autouse=True)
def patch_env_path():
    """Ensure ENV_PATH points to nothing."""
    with mock.patch("app.core.config.ENV_PATH", Path("/nonexistent/.env")):
        yield


def test_settings_defaults(mock_env_vars):
    """Test that settings load with defaults and minimal required env vars."""
    # Ensure no .env file interferes, and clear existing env vars
    with mock.patch.dict(os.environ, mock_env_vars, clear=True):
        settings = Settings(_env_file=None)
        assert settings.PROJECT_NAME == "CNIAP Enterprise"
        assert settings.API_V1_STR == "/api/v1"
        assert settings.DEBUG is False
        assert settings.SSL_ENABLED is False


def test_file_backed_secret_indirection(tmp_path, mock_env_vars):
    """Test that `<FIELD>_FILE` overrides the literal env value."""
    secret_file = tmp_path / "postgres_password"
    secret_file.write_text("file-backed-password\n", encoding="utf-8")

    env_vars = mock_env_vars.copy()
    env_vars["POSTGRES_PASSWORD"] = "literal-password"
    env_vars["POSTGRES_PASSWORD_FILE"] = str(secret_file)

    with mock.patch.dict(os.environ, env_vars, clear=True):
        settings = Settings(_env_file=None)
        assert settings.POSTGRES_PASSWORD.get_secret_value() == "file-backed-password"


def test_sqlalchemy_database_uri_computed(mock_env_vars):
    """Test the computed SQLAlchemy database URI."""
    with mock.patch.dict(os.environ, mock_env_vars, clear=True):
        settings = Settings(_env_file=None)
        # Default SSL mode is 'prefer'
        assert "ssl=prefer" in str(settings.sqlalchemy_database_uri)
        assert "postgresql+asyncpg://" in str(settings.sqlalchemy_database_uri)
        assert "testuser" in str(settings.sqlalchemy_database_uri)


def test_redis_url_computed_standalone(mock_env_vars):
    """Test the computed Redis URL for standalone mode."""
    with mock.patch.dict(os.environ, mock_env_vars, clear=True):
        settings = Settings(_env_file=None)
        # Default Redis SSL is False
        assert str(settings.redis_url).startswith("redis://")
        # Ensure password is handled if present (default None in code, but we can verify absent)
        assert ":6379/0" in str(settings.redis_url)


def test_rabbitmq_url_computed(mock_env_vars):
    """Test the computed RabbitMQ URL."""
    with mock.patch.dict(os.environ, mock_env_vars, clear=True):
        settings = Settings(_env_file=None)
        # Default RabbitMQ SSL is False
        assert str(settings.rabbitmq_url).startswith("amqp://")
        assert "test_service" in str(settings.rabbitmq_url)


def test_ssl_enabled_toggle(mock_env_vars):
    """Test that SSL_ENABLED master toggle affects other SSL settings."""
    env_vars = mock_env_vars.copy()
    env_vars["SSL_ENABLED"] = "true"
    env_vars["POSTGRES_SSL_MODE"] = "disable"  # Should be overridden to require

    with mock.patch.dict(os.environ, env_vars, clear=True):
        settings = Settings(_env_file=None)
        assert settings.SSL_ENABLED is True
        assert settings.effective_ssl_redirect is True
        assert settings.effective_postgres_ssl == "require"
        assert settings.effective_redis_ssl is True
        assert settings.effective_rabbitmq_ssl is True

        # Verify URLs reflect SSL
        assert "ssl=require" in str(settings.sqlalchemy_database_uri)
        # Redis uses rediss:// when SSL enabled
        assert str(settings.redis_url).startswith("rediss://")
        # RabbitMQ uses amqps:// when SSL enabled
        assert str(settings.rabbitmq_url).startswith("amqps://")


def test_sentinel_redis_url(mock_env_vars):
    """Test Redis URL generation for Sentinel mode."""
    env_vars = mock_env_vars.copy()
    env_vars["REDIS_TYPE"] = "sentinel"

    # Passing complex types (lists) via env vars in patch is tricky for pydantic
    # It parses JSON strings for complex types usually.
    # But direct instantiation is safer for unit testing this logic.

    with mock.patch.dict(os.environ, env_vars, clear=True):
        settings = Settings(
            _env_file=None,
            REDIS_SENTINELS=["sentinel1:26379", "sentinel2:26379"],
            REDIS_MASTER_NAME="mymaster",
        )

        url = str(settings.redis_url)
        assert url.startswith("redis+sentinel://")
        assert "sentinel1:26379" in url
        assert "mymaster" in url


def test_environment_properties(mock_env_vars):
    """Test is_dev, is_prod, is_test properties."""
    # Dev (default)
    with mock.patch.dict(os.environ, mock_env_vars, clear=True):
        settings = Settings(_env_file=None)
        assert settings.is_dev is True
        assert settings.is_prod is False

    # Prod
    env_prod = mock_env_vars.copy()
    env_prod["ENVIRONMENT"] = "production"
    # Ensure production security checks pass (need extra vars)
    env_prod["SECRET_KEY"] = "x" * 32
    env_prod["SECURE_SSL_REDIRECT"] = "true"
    env_prod["RATE_LIMIT_ENABLED"] = "true"
    env_prod["AUDIT_LOG_ENABLED"] = "true"
    env_prod["POSTGRES_SSL_MODE"] = "require"
    env_prod["RABBITMQ_USER"] = "cniap_service"
    env_prod["RABBITMQ_PASS"] = "strong_rabbit_password"
    env_prod["BACKEND_CORS_ORIGINS"] = '["https://cniap.example"]'

    with mock.patch.dict(os.environ, env_prod, clear=True):
        settings = Settings(_env_file=None)
        assert settings.is_prod is True
        assert settings.is_dev is False

# [DATE: 2026-07-28] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add regression coverage for fail-closed broker credentials and bounded development CORS.
# REASON  : Empty/guest broker defaults and broad generated private-network origins hid insecure deployments.
# IMPACT  : Backend configuration validation and CORS startup contract tests only.
# REF     : CNIAP-0155


def test_rabbitmq_credentials_are_required(mock_env_vars):
    env_vars = mock_env_vars.copy()
    env_vars.pop("RABBITMQ_USER")
    env_vars.pop("RABBITMQ_PASS")

    with mock.patch.dict(os.environ, env_vars, clear=True), pytest.raises(ValueError):
        Settings(_env_file=None)


def test_development_cors_origins_are_bounded(mock_env_vars):
    with mock.patch.dict(os.environ, mock_env_vars, clear=True):
        settings = Settings(_env_file=None)

    assert settings.resolved_cors_origins == [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
