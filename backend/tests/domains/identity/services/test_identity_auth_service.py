import sys
from unittest.mock import AsyncMock, MagicMock, patch

import pyotp
import pytest
from app.domains.identity.models.user_model import AdminUser
from app.domains.identity.services.auth_service import AuthService, RateLimitError
from app.domains.identity.services.mfa_service import MfaService
from app.domains.identity.services.saml_service import SamlService
from fastapi import HTTPException, Request


@pytest.fixture
def auth_service():
    return AuthService()


@pytest.fixture
def mfa_service():
    return MfaService()


# =============================================================================
# AUTH SERVICE (CORE)
# =============================================================================
class TestIdentityAuthCore:
    @pytest.mark.asyncio
    async def test_authenticate_user_success(self, auth_service):
        mock_session = AsyncMock()
        mock_user = MagicMock(spec=AdminUser)
        mock_user.id = 1
        mock_user.is_active = True
        mock_user.is_locked = False
        mock_user.hashed_password = "hashed"

        mock_result = MagicMock()
        mock_result.scalar_one_or_none.return_value = mock_user
        mock_session.execute.return_value = mock_result

        with (
            patch("app.domains.identity.services.auth_service.security") as mock_sec,
            patch(
                "app.domains.identity.services.auth_service.cache",
                new_callable=AsyncMock,
            ) as mock_cache,
        ):
            auth_service.check_rate_limit_fast = AsyncMock()
            auth_service.check_ip_access = AsyncMock()
            auth_service.calculate_risk_score = AsyncMock(return_value=(0, {}))
            mock_sec.verify_password.return_value = True
            mock_cache.get.return_value = None

            user = await auth_service.authenticate_user(
                mock_session,
                "admin",
                "password",
                "1.2.3.4",
            )
            assert user == mock_user
            mock_user.register_login_success.assert_called()

    @pytest.mark.asyncio
    async def test_rate_limit_blocking(self, auth_service):
        with patch(
            "app.domains.identity.services.auth_service.cache",
            new_callable=AsyncMock,
        ) as mock_cache:
            mock_cache.get.return_value = "5"  # Max attempts
            with pytest.raises(RateLimitError) as exc:
                await auth_service.check_rate_limit_fast("user", "1.2.3.4")
            assert exc.value.retry_after_seconds > 0


# =============================================================================
# MFA SERVICE
# =============================================================================
class TestIdentityMFA:
    def test_mfa_secret_generation(self, mfa_service):
        secret = mfa_service.generate_secret()
        assert len(secret) == 32

    @pytest.mark.asyncio
    async def test_enable_mfa_flow(self, mfa_service):
        mock_session = AsyncMock()
        user = MagicMock(spec=AdminUser)
        user.token_version = 1

        secret = pyotp.random_base32()
        totp = pyotp.TOTP(secret)
        code = totp.now()

        success = await mfa_service.enable_mfa(mock_session, user, secret, code)
        assert success is True
        assert user.mfa_enabled is True
        assert user.token_version == 2

    @pytest.mark.asyncio
    async def test_recovery_code_generation(self, mfa_service):
        mock_session = AsyncMock()
        user = MagicMock(spec=AdminUser)
        with patch(
            "app.domains.identity.services.mfa_service.security.get_password_hash",
            side_effect=lambda x: f"h_{x}",
        ):
            codes = await mfa_service.generate_recovery_codes(mock_session, user)
            assert len(codes) == 10
            assert "-" in codes[0]


# =============================================================================
# SAML SERVICE
# =============================================================================
class TestIdentitySAML:
    @pytest.mark.asyncio
    async def test_saml_raises_501_if_no_lib(self):
        # Temporarily remove any onelogin mocks from sys.modules to test
        # the 501 behavior when the library is missing. We save and restore
        # to avoid breaking other tests that mock onelogin.
        saved = {}
        for key in list(sys.modules.keys()):
            if key.startswith("onelogin"):
                saved[key] = sys.modules.pop(key)

        try:
            request = MagicMock(spec=Request)
            request.url.scheme = "https"
            request.url.hostname = "localhost"
            request.url.path = "/api/v1/auth/saml/login"
            request.headers = {"host": "localhost"}

            with pytest.raises(HTTPException) as exc:
                await SamlService.prepare_login_request(request)
            assert exc.value.status_code == 501
        finally:
            # Restore onelogin mocks so other tests are not affected
            sys.modules.update(saved)
