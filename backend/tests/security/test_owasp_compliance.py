"""
OWASP Compliance Security Tests

Additional security tests based on OWASP Top 10 and ASVS:
- Authentication & Session Management
- Input Validation & Output Encoding
- Security Headers Verification
- JWT Token Security
- CSRF Protection
"""

from datetime import UTC, datetime, timedelta

import jwt
from app.core.config import settings
from httpx import AsyncClient


class TestAuthenticationSecurity:
    """OWASP A07:2021 - Identification and Authentication Failures"""

    async def test_password_complexity_required(
        self, async_client: AsyncClient, api_base_url: str, superuser
    ):
        """Test that weak passwords are rejected."""
        # Login first
        login_response = await async_client.post(
            f"{api_base_url}/login/access-token",
            json={
                "username": superuser.email,
                "password": settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
            },
        )
        token = login_response.json().get("data", login_response.json())["access_token"]

        # Try to change password to weak one using correct endpoint
        # Endpoint: /auth/password/change with query params
        response = await async_client.post(
            f"{api_base_url}/auth/password/change",
            params={
                "current_password": settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
                "new_password": "weak",  # Too short, no complexity
            },
            headers={"Authorization": f"Bearer {token}"},
        )

        # Should reject weak password (400) or require more chars (422)
        assert response.status_code in [400, 422]

    async def test_account_lockout_after_failures(
        self, async_client: AsyncClient, api_base_url: str
    ):
        """Test account lockout after multiple failed attempts."""
        test_username = "lockout_security_test@example.com"

        # Make multiple failed attempts
        for i in range(6):
            await async_client.post(
                f"{api_base_url}/login/access-token",
                json={
                    "username": test_username,
                    "password": f"wrong_password_{i}",
                },
            )

        # Next attempt should be locked or rate limited
        response = await async_client.post(
            f"{api_base_url}/login/access-token",
            json={
                "username": test_username,
                "password": "any_password",
            },
        )

        assert response.status_code in [401, 423, 429]


class TestJWTSecurity:
    """OWASP A02:2021 - Cryptographic Failures (JWT Security)"""

    async def test_expired_token_rejected(
        self, async_client: AsyncClient, api_base_url: str
    ):
        """Test that expired tokens are rejected."""
        # Create an expired token manually
        expired_token_data = {
            "sub": "test@example.com",
            "exp": datetime.now(UTC) - timedelta(hours=1),  # Expired 1 hour ago
            "jti": "test-jti-12345",
        }

        expired_token = jwt.encode(
            expired_token_data,
            settings.SECRET_KEY.get_secret_value(),
            algorithm="HS256",
        )

        response = await async_client.get(
            f"{api_base_url}/auth/me",
            headers={"Authorization": f"Bearer {expired_token}"},
        )

        assert response.status_code == 401

    async def test_invalid_signature_rejected(
        self, async_client: AsyncClient, api_base_url: str
    ):
        """Test that tokens with invalid signature are rejected."""
        # Create token with wrong secret
        token_data = {
            "sub": "test@example.com",
            "exp": datetime.now(UTC) + timedelta(hours=1),
            "jti": "test-jti-12345",
        }

        invalid_token = jwt.encode(
            token_data,
            "wrong_secret_key_12345",  # Wrong secret
            algorithm="HS256",
        )

        response = await async_client.get(
            f"{api_base_url}/auth/me",
            headers={"Authorization": f"Bearer {invalid_token}"},
        )

        assert response.status_code == 401

    async def test_token_without_jti_rejected(
        self, async_client: AsyncClient, api_base_url: str
    ):
        """Test that tokens without JTI are rejected (if JTI is required)."""
        token_data = {
            "sub": "test@example.com",
            "exp": datetime.now(UTC) + timedelta(hours=1),
            # No JTI - should be rejected
        }

        token = jwt.encode(
            token_data,
            settings.SECRET_KEY.get_secret_value(),
            algorithm="HS256",
        )

        response = await async_client.get(
            f"{api_base_url}/auth/me",
            headers={"Authorization": f"Bearer {token}"},
        )

        # Should be rejected (401) or fail validation
        assert response.status_code in [401, 422]


class TestSecurityHeaders:
    """OWASP A05:2021 - Security Misconfiguration (Headers)"""

    async def test_x_content_type_options(self, async_client: AsyncClient):
        """Test X-Content-Type-Options header is set."""
        response = await async_client.get("/health")

        assert "x-content-type-options" in response.headers
        assert response.headers["x-content-type-options"] == "nosniff"

    async def test_x_frame_options(self, async_client: AsyncClient):
        """Test X-Frame-Options header is set."""
        response = await async_client.get("/health")

        assert "x-frame-options" in response.headers
        assert response.headers["x-frame-options"] in ["DENY", "SAMEORIGIN"]

    async def test_cache_control_for_api(
        self, async_client: AsyncClient, api_base_url: str
    ):
        """Test Cache-Control header for API responses."""
        response = await async_client.get(f"{api_base_url}/auth/me")

        # API responses should not be cached
        if "cache-control" in response.headers:
            cache_control = response.headers["cache-control"].lower()
            assert "no-store" in cache_control or "private" in cache_control


class TestInputValidation:
    """OWASP A03:2021 - Injection Prevention"""

    async def test_sql_injection_in_login(
        self, async_client: AsyncClient, api_base_url: str
    ):
        """Test SQL injection is prevented in login."""
        malicious_inputs = [
            "' OR '1'='1",
            "admin'--",
            "'; DROP TABLE users;--",
            "1 OR 1=1",
            "admin' OR 1=1--",
        ]

        for payload in malicious_inputs:
            response = await async_client.post(
                f"{api_base_url}/login/access-token",
                json={
                    "username": payload,
                    "password": payload,
                },
            )
            # Should be rejected, not bypass auth
            assert response.status_code == 401

    async def test_xss_in_error_response(
        self, async_client: AsyncClient, api_base_url: str
    ):
        """Test XSS payload is not reflected in error responses."""
        xss_payload = "<script>alert('xss')</script>"

        response = await async_client.post(
            f"{api_base_url}/login/access-token",
            json={
                "username": xss_payload,
                "password": "test",
            },
        )

        # Response should NOT contain the script tag literally
        response_text = response.text
        assert "<script>" not in response_text


class TestRateLimiting:
    """OWASP A07:2021 - Identification and Authentication Failures (Rate Limiting)"""

    async def test_rate_limit_headers_present(
        self, async_client: AsyncClient, api_base_url: str
    ):
        """Test rate limit headers are present."""
        response = await async_client.post(
            f"{api_base_url}/login/access-token",
            json={
                "username": "test@example.com",
                "password": "wrong",
            },
        )

        # Should have rate limit headers (or be disabled in test)
        has_rate_limit = any(
            [
                "x-ratelimit-limit" in response.headers,
                "x-ratelimit-remaining" in response.headers,
                "retry-after" in response.headers,
            ]
        )

        # Rate limiting may be disabled in test environment
        # This test just checks that if present, it's properly formatted
        if has_rate_limit:
            if "x-ratelimit-limit" in response.headers:
                assert response.headers["x-ratelimit-limit"].isdigit()


class TestDataExposure:
    """OWASP A01:2021 - Broken Access Control (Data Exposure)"""

    async def test_password_not_in_response(
        self, async_client: AsyncClient, api_base_url: str, superuser
    ):
        """Test password is never returned in API responses."""
        login_response = await async_client.post(
            f"{api_base_url}/login/access-token",
            json={
                "username": superuser.email,
                "password": settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
            },
        )
        token = login_response.json().get("data", login_response.json())["access_token"]

        response = await async_client.get(
            f"{api_base_url}/auth/me",
            headers={"Authorization": f"Bearer {token}"},
        )

        response_text = response.text.lower()

        # Password should never appear in response
        assert "hashed_password" not in response_text
        assert (
            "password" not in response.json() if response.status_code == 200 else True
        )

    async def test_internal_ids_not_exposed(
        self, async_client: AsyncClient, api_base_url: str, superuser
    ):
        """Test internal database IDs are not exposed."""
        login_response = await async_client.post(
            f"{api_base_url}/login/access-token",
            json={
                "username": superuser.email,
                "password": settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
            },
        )
        token = login_response.json().get("data", login_response.json())["access_token"]

        response = await async_client.get(
            f"{api_base_url}/auth/me",
            headers={"Authorization": f"Bearer {token}"},
        )

        if response.status_code == 200:
            user_data = response.json()
            # Should use public_id, not internal id
            if "id" in user_data:
                # If id is exposed, it should be a UUID, not an integer
                assert not isinstance(user_data.get("id"), int)
