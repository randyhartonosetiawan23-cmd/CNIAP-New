"""Tests for the resolve-as-false-positive endpoint and feedback store.

Validates: Requirements 14.1, 14.3
"""
from __future__ import annotations

import importlib
import os
import pathlib
import ssl
import sys
import types
from datetime import UTC, datetime
from unittest.mock import AsyncMock, MagicMock

import pytest

# ---------------------------------------------------------------------------
# Pre-import bootstrap (required for --noconftest runs)
# ---------------------------------------------------------------------------

# 1. Stub ssl.create_default_context so db/session.py doesn't raise on
#    missing cert files when not inside Docker.
_real_ssl_create = ssl.create_default_context


def _stub_ssl(*args, **kwargs):
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    return ctx


ssl.create_default_context = _stub_ssl

# 2. Minimal env vars so pydantic-settings can build the Settings object
_ENV: dict[str, str] = {
    "POSTGRES_USER": "test",
    "POSTGRES_PASSWORD": "test",
    "POSTGRES_SERVER": "localhost",
    "POSTGRES_DB": "test_db",
    "POSTGRES_SSL_MODE": "disable",
    "SECRET_KEY": "test_secret_key_for_pytest_only_not_for_production_min_32",
    "JWT_SECRET_KEY": "test_jwt_secret_for_pytest_only_minimum_length_32chars",
    "RADIUS_SECRET": "test_radius_secret_minimum_16_chars",
    "ENCRYPTION_KEY": "c80d519b6fd0cfb18b9285e0caff7d26bfa1f95a665bd84e0fc7378c3bbf0476",
    "AES_KEY_PII": "a8d80513f891d3e553f53e9c2e2f1eb43f03c1dcb24ca0ddf6126a4aa79be80b",
    "PORTAL_HMAC_SECRET": "test_portal_hmac_secret_change_in_prod",
    "FIRST_SUPERUSER_USERNAME": "test_admin",
    "FIRST_SUPERUSER_EMAIL": "test_admin@campus.nms",
    "FIRST_SUPERUSER_PASSWORD": "Test@Admin123!",
    "INTERNAL_API_KEY": "test_internal_api_key",
    "ENVIRONMENT": "testing",
    "REDIS_HOST": "localhost",
    "REDIS_PORT": "6379",
    "REDIS_PASSWORD": "test",
    "REDIS_SSL": "false",
    "REDIS_CERT_DIR": "/tmp",
    "RABBITMQ_HOST": "localhost",
    "RABBITMQ_USER": "test",
    "RABBITMQ_PASS": "test",
    "RABBITMQ_SSL": "false",
    "RABBITMQ_PORT": "5672",
    "BACKEND_CORS_ORIGINS": '["http://localhost:3000"]',
    "TRUSTED_HOSTS": '["localhost","127.0.0.1"]',
    "ALLOWED_IP_RANGES": "[]",
    "BLOCKED_IP_RANGES": "[]",
    "RUST_ENGINE_URL": "http://localhost:8090",
    "GO_ENGINE_URL": "http://localhost:8091",
    "LOG_STRUCTURED": "false",
}
for _k, _v in _ENV.items():
    os.environ.setdefault(_k, _v)

# 3. Stub aiosmtplib (not installed outside Docker)
if "aiosmtplib" not in sys.modules:
    sys.modules["aiosmtplib"] = MagicMock()

# 4. Stub fastapi_limiter
if "fastapi_limiter" not in sys.modules:
    _lm = types.ModuleType("fastapi_limiter")
    _dm = types.ModuleType("fastapi_limiter.depends")

    class _MockRateLimiter:
        def __init__(self, times=1, seconds=1, **kwargs):
            pass

        async def __call__(self):
            return True

    _dm.RateLimiter = _MockRateLimiter
    _lm.depends = _dm
    _lm.FastAPILimiter = MagicMock()
    _lm.FastAPILimiter.redis = AsyncMock()
    sys.modules["fastapi_limiter"] = _lm
    sys.modules["fastapi_limiter.depends"] = _dm

# 5. SQLModel Python-3.14 issubclass safety patch
def _patch_sqlmodel_issubclass() -> None:
    import builtins
    import types as _types
    from typing import ForwardRef

    try:
        import sqlmodel.main

        _orig = builtins.issubclass

        def _safe(cls, classinfo):
            if isinstance(cls, (ForwardRef, _types.UnionType)):
                return False
            try:
                return _orig(cls, classinfo)
            except TypeError:
                return False

        sqlmodel.main.issubclass = _safe
    except Exception:
        pass


_patch_sqlmodel_issubclass()

# 6. Preload ALL domain models so SQLAlchemy can resolve all FK/relationship
#    references (e.g. Nas → Site) before any mapper is configured.
def _preload_models() -> None:
    base = pathlib.Path(__file__).resolve().parents[2] / "app" / "domains"
    if not base.exists():
        return
    for domain in sorted(base.iterdir()):
        if not domain.is_dir():
            continue
        models_dir = domain / "models"
        if not models_dir.exists():
            continue
        for model_file in models_dir.glob("*.py"):
            if model_file.name == "__init__.py":
                continue
            module_name = f"app.domains.{domain.name}.models.{model_file.stem}"
            try:
                importlib.import_module(module_name)
            except Exception:
                pass  # Non-critical; skip unresolvable models silently


_preload_models()

# Restore real ssl after all imports are done
ssl.create_default_context = _real_ssl_create


# ---------------------------------------------------------------------------
# Test: _record_false_positive_feedback helper
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_record_fp_feedback_creates_new_record():
    """First false-positive report creates a new AnomalyFeedback record with count=1."""
    from app.domains.ai.router import _record_false_positive_feedback

    mock_session = AsyncMock()
    # No existing record
    existing_result = MagicMock()
    existing_result.scalar_one_or_none.return_value = None
    mock_session.execute = AsyncMock(return_value=existing_result)
    mock_session.add = MagicMock()

    await _record_false_positive_feedback(mock_session, "192.168.1.100")

    # session.add must be called with a new AnomalyFeedback record
    mock_session.add.assert_called_once()
    added_obj = mock_session.add.call_args.args[0]
    assert added_obj.source_ip == "192.168.1.100"
    assert added_obj.false_positive_count == 1
    assert added_obj.allow_listed is False


@pytest.mark.asyncio
async def test_record_fp_feedback_increments_existing_count():
    """Subsequent false-positive reports increment the existing count."""
    from app.domains.ai.models.ai_core_models import AnomalyFeedback
    from app.domains.ai.router import _record_false_positive_feedback

    # Existing record with count=1
    existing_fb = MagicMock(spec=AnomalyFeedback)
    existing_fb.source_ip = "192.168.1.100"
    existing_fb.false_positive_count = 1
    existing_fb.allow_listed = False

    mock_session = AsyncMock()
    existing_result = MagicMock()
    existing_result.scalar_one_or_none.return_value = existing_fb
    mock_session.execute = AsyncMock(return_value=existing_result)
    mock_session.add = MagicMock()

    await _record_false_positive_feedback(mock_session, "192.168.1.100")

    # Count should be incremented
    assert existing_fb.false_positive_count == 2
    assert existing_fb.allow_listed is False
    mock_session.add.assert_called_once_with(existing_fb)


@pytest.mark.asyncio
async def test_record_fp_feedback_sets_allow_listed_at_threshold():
    """When false_positive_count reaches 3, allow_listed is set to True."""
    from app.domains.ai.models.ai_core_models import AnomalyFeedback
    from app.domains.ai.router import _record_false_positive_feedback

    # Existing record with count=2 (threshold is 3)
    existing_fb = MagicMock(spec=AnomalyFeedback)
    existing_fb.source_ip = "10.0.0.1"
    existing_fb.false_positive_count = 2
    existing_fb.allow_listed = False

    mock_session = AsyncMock()
    existing_result = MagicMock()
    existing_result.scalar_one_or_none.return_value = existing_fb
    mock_session.execute = AsyncMock(return_value=existing_result)
    mock_session.add = MagicMock()

    await _record_false_positive_feedback(mock_session, "10.0.0.1")

    # count=3 now, should be allow-listed
    assert existing_fb.false_positive_count == 3
    assert existing_fb.allow_listed is True
