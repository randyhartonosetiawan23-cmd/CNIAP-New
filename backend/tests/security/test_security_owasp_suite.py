from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING
from unittest.mock import patch

import jwt
import pytest
from app.core.config import settings
from app.security.owasp_audit import OWASPComplianceAudit

if TYPE_CHECKING:
    from httpx import AsyncClient


@pytest.fixture
def audit():
    return OWASPComplianceAudit()


# =============================================================================
# OWASP COMPLIANCE AUDITOR (AUTOMATED)
# =============================================================================
class TestSecurityComplianceAudit:
    def test_audit_initialization(self, audit):
        assert audit.results == []

    def test_full_audit_pass(self, audit):
        with patch("app.security.owasp_audit.settings") as mock_settings:
            mock_settings.PASSWORD_MIN_LENGTH = 12
            mock_settings.PASSWORD_BREACH_CHECK = True
            mock_settings.MAX_LOGIN_ATTEMPTS = 5
            mock_settings.MFA_ENABLED = True
            mock_settings.ACCESS_TOKEN_EXPIRE_MINUTES = 15
            mock_settings.SECRET_KEY.get_secret_value.return_value = "a" * 32
            mock_settings.SECURITY_HEADERS_ENABLED = True
            mock_settings.DEBUG = False
            mock_settings.RATE_LIMIT_ENABLED = True
            mock_settings.BACKEND_CORS_ORIGINS = ["https://example.com"]

            report = audit.run_full_audit()
            assert report["summary"]["score"] == 100.0


# =============================================================================
# AUTHENTICATION & JWT SECURITY (OWASP A07 & A02)
# =============================================================================
class TestSecurityAuthJWT:
    @pytest.mark.asyncio
    async def test_expired_token_rejected(self, async_client: AsyncClient):
        expired_token_data = {
            "sub": "test@example.com",
            "exp": datetime.now(UTC) - timedelta(hours=1),
            "jti": "expired-jti",
        }
        expired_token = jwt.encode(
            expired_token_data,
            settings.SECRET_KEY.get_secret_value(),
            algorithm="HS256",
        )
        response = await async_client.get(
            f"{settings.API_V1_STR}/login/me",
            headers={"Authorization": f"Bearer {expired_token}"},
        )
        assert response.status_code == 401

    @pytest.mark.asyncio
    async def test_invalid_signature_rejected(self, async_client: AsyncClient):
        token_data = {
            "sub": "test@example.com",
            "exp": datetime.now(UTC) + timedelta(hours=1),
        }
        invalid_token = jwt.encode(token_data, "wrong_secret", algorithm="HS256")
        response = await async_client.get(
            f"{settings.API_V1_STR}/login/me",
            headers={"Authorization": f"Bearer {invalid_token}"},
        )
        assert response.status_code == 401


# =============================================================================
# INJECTION & HEADERS (OWASP A03 & A05)
# =============================================================================
class TestSecurityInjectionHeaders:
    @pytest.mark.asyncio
    async def test_sql_injection_prevention(self, async_client: AsyncClient):
        malicious_inputs = ["' OR '1'='1", "admin'--", "'; DROP TABLE users;--"]
        for payload in malicious_inputs:
            response = await async_client.post(
                f"{settings.API_V1_STR}/login/access-token",
                json={"username": payload, "password": "any"},
            )
            assert response.status_code == 401

    @pytest.mark.asyncio
    async def test_security_headers_present(self, async_client: AsyncClient):
        response = await async_client.get("/health")
        assert "x-content-type-options" in response.headers
        assert response.headers["x-content-type-options"] == "nosniff"
        assert "x-frame-options" in response.headers
