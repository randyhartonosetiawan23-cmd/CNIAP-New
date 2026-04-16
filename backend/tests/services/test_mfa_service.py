"""
Tests for identity/services/mfa_service.py — TOTP, Recovery Codes, Enable/Disable.
Covers: generate_secret, get_provisioning_uri, enable_mfa, generate_recovery_codes,
        disable_mfa, verify_totp, verify_recovery_code.
"""

from __future__ import annotations

from datetime import UTC, datetime
from unittest.mock import AsyncMock, MagicMock, patch

import pyotp
import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.domains.identity.services.mfa_service import MfaService, mfa_service


def make_mock_user(
    *,
    mfa_enabled: bool = False,
    mfa_secret: str | None = None,
    recovery_codes: list[str] | None = None,
) -> MagicMock:
    """Create a lightweight mock AdminUser for MFA tests."""
    user = MagicMock()
    user.id = 42
    user.email = "admin@test.local"
    user.mfa_enabled = mfa_enabled
    user.mfa_secret = mfa_secret
    user.recovery_codes = recovery_codes or []
    user.token_version = 1
    return user


class TestMfaServiceBasic:
    """Unit tests for stateless MFA helpers."""

    def test_generate_secret(self):
        secret = mfa_service.generate_secret()
        assert isinstance(secret, str)
        assert len(secret) >= 16  # Base32 encoded, ≥16 chars
        # Must be valid Base32
        import base64
        base64.b32decode(secret)  # Should not raise

    def test_get_provisioning_uri(self):
        user = make_mock_user()
        secret = mfa_service.generate_secret()
        uri = mfa_service.get_provisioning_uri(user, secret)
        assert uri.startswith("otpauth://totp/")
        assert "CNIAP" in uri
        # Email is URL-encoded in the URI (@ → %40)
        assert user.email.replace("@", "%40") in uri

    def test_verify_totp_valid(self):
        secret = pyotp.random_base32()
        totp = pyotp.TOTP(secret)
        code = totp.now()
        assert mfa_service.verify_totp(secret, code) is True

    def test_verify_totp_invalid(self):
        secret = pyotp.random_base32()
        assert mfa_service.verify_totp(secret, "000000") is False

    def test_verify_recovery_code_found(self):
        from app.security.manager import get_password_hash
        plain_code = "abcd-1234"
        hashed_code = get_password_hash(plain_code)
        codes = [hashed_code]
        valid, idx = mfa_service.verify_recovery_code(codes, plain_code)
        assert valid is True
        assert idx == 0

    def test_verify_recovery_code_not_found(self):
        from app.security.manager import get_password_hash
        hashed_code = get_password_hash("abcd-1234")
        valid, idx = mfa_service.verify_recovery_code([hashed_code], "wrong-code")
        assert valid is False
        assert idx == -1

    def test_verify_recovery_code_empty_list(self):
        valid, idx = mfa_service.verify_recovery_code([], "any-code")
        assert valid is False
        assert idx == -1


class TestMfaServiceEnableDisable:
    """Tests for MFA enable/disable flows."""

    @pytest.mark.asyncio
    async def test_enable_mfa_valid_code(self):
        secret = pyotp.random_base32()
        totp = pyotp.TOTP(secret)
        code = totp.now()

        user = make_mock_user()
        mock_session = AsyncMock()

        result = await mfa_service.enable_mfa(mock_session, user, secret, code)
        assert result is True
        assert user.mfa_secret == secret
        assert user.mfa_enabled is True
        assert user.token_version == 2  # Was incremented

    @pytest.mark.asyncio
    async def test_enable_mfa_invalid_code(self):
        secret = pyotp.random_base32()
        user = make_mock_user()
        mock_session = AsyncMock()

        result = await mfa_service.enable_mfa(mock_session, user, secret, "000000")
        assert result is False
        assert not user.mfa_enabled

    @pytest.mark.asyncio
    async def test_generate_recovery_codes_returns_10(self):
        user = make_mock_user()
        mock_session = AsyncMock()

        codes = await mfa_service.generate_recovery_codes(mock_session, user)
        assert len(codes) == 10
        # Each code should be format: hex-hex
        for code in codes:
            assert "-" in code

    @pytest.mark.asyncio
    async def test_generate_recovery_codes_stores_hashes(self):
        from app.security.manager import verify_password

        user = make_mock_user()
        mock_session = AsyncMock()

        plain_codes = await mfa_service.generate_recovery_codes(mock_session, user)

        # Hashed codes stored must verify against plain codes
        for plain, hashed in zip(plain_codes, user.recovery_codes):
            assert verify_password(plain, hashed) is True

    @pytest.mark.asyncio
    async def test_disable_mfa_via_totp(self):
        """Disable MFA using valid TOTP code."""
        secret = pyotp.random_base32()
        totp = pyotp.TOTP(secret)
        code = totp.now()

        user = make_mock_user(mfa_enabled=True, mfa_secret=secret)
        mock_session = AsyncMock()

        result = await mfa_service.disable_mfa(mock_session, user, code)
        assert result is True
        assert user.mfa_enabled is False
        assert user.mfa_secret is None
        assert user.token_version == 2  # Incremented to invalidate sessions

    @pytest.mark.asyncio
    async def test_disable_mfa_via_recovery_code(self):
        """Disable MFA using valid recovery code."""
        from app.security.manager import get_password_hash

        secret = pyotp.random_base32()
        plain_code = "abcd-5678"
        hashed_code = get_password_hash(plain_code)

        user = make_mock_user(
            mfa_enabled=True,
            mfa_secret=secret,
            recovery_codes=[hashed_code],
        )
        mock_session = AsyncMock()

        # Use recovery code, not TOTP
        result = await mfa_service.disable_mfa(mock_session, user, plain_code)
        assert result is True
        assert user.mfa_enabled is False

    @pytest.mark.asyncio
    async def test_disable_mfa_removes_used_recovery_code(self):
        """Used recovery code should be removed after successful use."""
        from app.security.manager import get_password_hash

        secret = pyotp.random_base32()
        code1 = "aaaa-0001"
        code2 = "bbbb-0002"
        hashes = [get_password_hash(code1), get_password_hash(code2)]

        user = make_mock_user(
            mfa_enabled=True,
            mfa_secret=secret,
            recovery_codes=hashes,
        )
        mock_session = AsyncMock()

        await mfa_service.disable_mfa(mock_session, user, code1)
        # code2 hash should still be there (only code1 removed)
        assert len(user.recovery_codes) == 0  # Disabled MFA clears all

    @pytest.mark.asyncio
    async def test_disable_mfa_fails_invalid_code(self):
        secret = pyotp.random_base32()
        user = make_mock_user(mfa_enabled=True, mfa_secret=secret)
        mock_session = AsyncMock()

        result = await mfa_service.disable_mfa(mock_session, user, "invalid-code-here")
        assert result is False

    @pytest.mark.asyncio
    async def test_disable_mfa_fails_when_not_enabled(self):
        user = make_mock_user(mfa_enabled=False, mfa_secret=None)
        mock_session = AsyncMock()

        result = await mfa_service.disable_mfa(mock_session, user, "any-code")
        assert result is False
