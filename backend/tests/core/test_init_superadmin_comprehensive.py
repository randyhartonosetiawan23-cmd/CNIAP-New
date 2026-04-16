"""
Comprehensive tests for app/core/init_superadmin.py
Covers ensure_superadmin_exists with all code paths.

NOTE: conftest.py's autouse fixture patches 'ensure_superadmin_exists' at module
level for every test. We capture the REAL function before fixture applies to
test this module's actual implementation.
"""

from __future__ import annotations

import os
from unittest.mock import AsyncMock, MagicMock, patch

# =========================================================================
# Capture real implementation at collection time (before autouse fixture).
# patch() replaces the module attribute, not the object already referenced.
# =========================================================================
import app.core.init_superadmin as _superadmin_mod
import pytest

_REAL_ENSURE_SUPERADMIN = _superadmin_mod.ensure_superadmin_exists
_REAL_GENERATE_PASSWORD = _superadmin_mod.generate_secure_password


@pytest.fixture(autouse=True)
def clear_env_vars():
    """Clear auto-superadmin env vars before each test."""
    for var in [
        "DISABLE_AUTO_SUPERADMIN",
        "FIRST_SUPERUSER_USERNAME",
        "FIRST_SUPERUSER_EMAIL",
        "FIRST_SUPERUSER_PASSWORD",
    ]:
        os.environ.pop(var, None)
    yield
    for var in [
        "DISABLE_AUTO_SUPERADMIN",
        "FIRST_SUPERUSER_USERNAME",
        "FIRST_SUPERUSER_EMAIL",
        "FIRST_SUPERUSER_PASSWORD",
    ]:
        os.environ.pop(var, None)


def make_async_session_ctx(session=None):
    """Build a proper async context manager mock for async_session_factory."""
    if session is None:
        session = AsyncMock()
    ctx = MagicMock()
    ctx.__aenter__ = AsyncMock(return_value=session)
    ctx.__aexit__ = AsyncMock(return_value=None)
    return session, ctx


class TestEnsureSuperadminExists:
    @pytest.mark.asyncio
    async def test_returns_false_when_disabled_by_env(self):
        os.environ["DISABLE_AUTO_SUPERADMIN"] = "true"
        result = await _REAL_ENSURE_SUPERADMIN()
        assert result is False

    @pytest.mark.asyncio
    async def test_returns_false_when_disabled_by_env_1(self):
        os.environ["DISABLE_AUTO_SUPERADMIN"] = "1"
        result = await _REAL_ENSURE_SUPERADMIN()
        assert result is False

    @pytest.mark.asyncio
    async def test_returns_false_when_disabled_by_yes(self):
        os.environ["DISABLE_AUTO_SUPERADMIN"] = "yes"
        result = await _REAL_ENSURE_SUPERADMIN()
        assert result is False

    @pytest.mark.asyncio
    async def test_returns_false_when_admins_already_exist(self):
        session, ctx = make_async_session_ctx()

        count_result = MagicMock()
        count_result.scalar.return_value = 3
        session.execute = AsyncMock(return_value=count_result)

        with patch("app.core.init_superadmin.async_session_factory", return_value=ctx):
            result = await _REAL_ENSURE_SUPERADMIN()
            assert result is False

    @pytest.mark.asyncio
    async def test_returns_false_when_missing_username_env(self):
        session, ctx = make_async_session_ctx()

        count_result = MagicMock()
        count_result.scalar.return_value = 0
        session.execute = AsyncMock(return_value=count_result)

        with patch("app.core.init_superadmin.async_session_factory", return_value=ctx):
            result = await _REAL_ENSURE_SUPERADMIN()
            assert result is False

    @pytest.mark.asyncio
    async def test_returns_false_when_missing_email_env(self):
        session, ctx = make_async_session_ctx()

        count_result = MagicMock()
        count_result.scalar.return_value = 0
        session.execute = AsyncMock(return_value=count_result)

        os.environ["FIRST_SUPERUSER_USERNAME"] = "admin"

        with patch("app.core.init_superadmin.async_session_factory", return_value=ctx):
            result = await _REAL_ENSURE_SUPERADMIN()
            assert result is False

    @pytest.mark.asyncio
    async def test_creates_superadmin_with_provided_password(self):
        session, ctx = make_async_session_ctx()

        count_result = MagicMock()
        count_result.scalar.return_value = 0
        session.execute = AsyncMock(return_value=count_result)
        session.add = MagicMock()
        session.commit = AsyncMock()
        session.refresh = AsyncMock()

        os.environ["FIRST_SUPERUSER_USERNAME"] = "admin"
        os.environ["FIRST_SUPERUSER_EMAIL"] = "admin@test.com"
        os.environ["FIRST_SUPERUSER_PASSWORD"] = "SecurePass123!@#$"

        with (
            patch("app.core.init_superadmin.async_session_factory", return_value=ctx),
            patch("app.core.init_superadmin.get_password_hash", return_value="hashed"),
        ):
            result = await _REAL_ENSURE_SUPERADMIN()
            assert result is True
            session.add.assert_called_once()
            session.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_creates_superadmin_with_generated_password(self):
        session, ctx = make_async_session_ctx()

        count_result = MagicMock()
        count_result.scalar.return_value = 0
        session.execute = AsyncMock(return_value=count_result)
        session.add = MagicMock()
        session.commit = AsyncMock()
        session.refresh = AsyncMock()

        os.environ["FIRST_SUPERUSER_USERNAME"] = "admin"
        os.environ["FIRST_SUPERUSER_EMAIL"] = "admin@test.com"

        with (
            patch("app.core.init_superadmin.async_session_factory", return_value=ctx),
            patch("app.core.init_superadmin.get_password_hash", return_value="hashed"),
        ):
            result = await _REAL_ENSURE_SUPERADMIN()
            assert result is True


class TestGenerateSecurePassword:
    def test_generates_24_char_password_by_default(self):
        pwd = _REAL_GENERATE_PASSWORD()
        assert len(pwd) == 24

    def test_generates_custom_length_password(self):
        pwd = _REAL_GENERATE_PASSWORD(length=32)
        assert len(pwd) == 32

    def test_password_is_unique(self):
        pwd1 = _REAL_GENERATE_PASSWORD()
        pwd2 = _REAL_GENERATE_PASSWORD()
        assert pwd1 != pwd2
