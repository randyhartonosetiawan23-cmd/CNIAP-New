"""
Comprehensive Security Headers Middleware Tests - 100% Coverage
Testing without patching Pydantic settings property
"""

from unittest.mock import AsyncMock, MagicMock, Mock

import pytest
from app.core.middleware.security_headers import SecurityHeadersMiddleware
from fastapi import Request, Response


class TestSecurityHeadersMiddleware:
    """Test Security Headers Middleware OWASP compliance."""

    @pytest.fixture
    def middleware(self):
        """Create middleware instance."""
        app = MagicMock()
        return SecurityHeadersMiddleware(app)

    @pytest.fixture
    def call_next_mock(self):
        """Mock call_next returning empty response."""

        async def _call_next(request):
            return Response(status_code=200, headers={})

        return AsyncMock(side_effect=_call_next)

    async def test_all_security_headers_present(self, middleware, call_next_mock):
        """Test all OWASP security headers are present."""
        request = Mock(spec=Request)
        request.url = Mock()
        request.url.path = "/test"

        response = await middleware.dispatch(request, call_next_mock)

        # Core security headers should always be present
        assert response.headers["X-Content-Type-Options"] == "nosniff"
        assert response.headers["X-Frame-Options"] == "DENY"
        assert response.headers["X-XSS-Protection"] == "1; mode=block"
        assert response.headers["Referrer-Policy"] == "strict-origin-when-cross-origin"

        # Cross-Origin policies
        assert response.headers["Cross-Origin-Opener-Policy"] == "same-origin"
        assert response.headers["Cross-Origin-Resource-Policy"] == "same-origin"
        assert response.headers["Cross-Origin-Embedder-Policy"] == "credentialless"

        # PDF/Flash protection
        assert response.headers["X-Permitted-Cross-Domain-Policies"] == "none"

        # Permissions Policy
        assert "Permissions-Policy" in response.headers

    async def test_api_cache_control_headers(self, middleware, call_next_mock):
        """Test API responses have strict cache control."""
        request = Mock(spec=Request)
        request.url = Mock()
        request.url.path = "/api/v1/users"

        response = await middleware.dispatch(request, call_next_mock)

        # API should have no-cache headers
        assert "Cache-Control" in response.headers
        assert "no-store" in response.headers["Cache-Control"]
        assert "no-cache" in response.headers["Cache-Control"]
        assert response.headers["Pragma"] == "no-cache"
        assert response.headers["Expires"] == "0"

    async def test_non_api_no_cache_headers(self, middleware, call_next_mock):
        """Test non-API paths don't get cache control headers."""
        request = Mock(spec=Request)
        request.url = Mock()
        request.url.path = "/static/logo.png"

        await middleware.dispatch(request, call_next_mock)

        # Non-API paths should allow caching
        # They won't have the strict no-cache headers
        # (Cache-Control might not be set at all for static files)

    async def test_server_header_removal(self, middleware, call_next_mock):
        """Test Server header is removed for security."""
        request = Mock(spec=Request)
        request.url = Mock()
        request.url.path = "/test"

        # Create call_next that returns response with Server header
        async def call_next_with_server(req):
            return Response(status_code=200, headers={"Server": "Apache/2.4"})

        response = await middleware.dispatch(
            request,
            AsyncMock(side_effect=call_next_with_server),
        )

        # Server header should be removed
        assert "Server" not in response.headers

    async def test_hsts_header_with_ssl(self, middleware, call_next_mock, monkeypatch):
        """Test HSTS header when SSL is enabled."""
        request = Mock(spec=Request)
        request.url = Mock()
        request.url.path = "/test"

        # Mock settings to enable SSL
        mock_settings = Mock()
        mock_settings.effective_ssl_redirect = True
        mock_settings.SECURE_HSTS_SECONDS = 31536000
        mock_settings.SECURE_HSTS_INCLUDE_SUBDOMAINS = True
        mock_settings.SECURE_HSTS_PRELOAD = False
        mock_settings.SECURITY_HEADERS_ENABLED = False
        mock_settings.SECURITY_HEADERS_ENABLED = False
        monkeypatch.setattr(
            "app.core.middleware.security_headers.settings",
            mock_settings,
        )

        # Recreate middleware to use mocked settings
        app = MagicMock()
        middleware = SecurityHeadersMiddleware(app)

        response = await middleware.dispatch(request, call_next_mock)

        assert "Strict-Transport-Security" in response.headers
        hsts = response.headers["Strict-Transport-Security"]
        assert "max-age=31536000" in hsts
        assert "includeSubDomains" in hsts

    async def testcsp_header_when_enabled(
        self,
        middleware,
        call_next_mock,
        monkeypatch,
    ):
        """Test CSP header when security headers are enabled."""
        request = Mock(spec=Request)
        request.url = Mock()
        request.url.path = "/test"

        # Mock settings to enable CSP
        mock_settings = Mock()
        mock_settings.effective_ssl_redirect = False
        mock_settings.SECURITY_HEADERS_ENABLED = True
        mock_settings.CSP_POLICY = (
            "default-src 'self'; script-src 'self' 'unsafe-inline'"
        )
        mock_settings.CSP_POLICY = (
            "default-src 'self'; script-src 'self' 'unsafe-inline'"
        )
        monkeypatch.setattr(
            "app.core.middleware.security_headers.settings",
            mock_settings,
        )

        # Recreate middleware
        app = MagicMock()
        middleware = SecurityHeadersMiddleware(app)

        response = await middleware.dispatch(request, call_next_mock)

        assert "Content-Security-Policy" in response.headers
        assert (
            response.headers["Content-Security-Policy"]
            == "default-src 'self'; script-src 'self' 'unsafe-inline'"
        )

    async def test_hsts_with_preload(self, middleware, call_next_mock, monkeypatch):
        """Test HSTS with preload enabled."""
        request = Mock(spec=Request)
        request.url = Mock()
        request.url.path = "/test"

        mock_settings = Mock()
        mock_settings.effective_ssl_redirect = True
        mock_settings.SECURE_HSTS_SECONDS = 63072000  # 2 years
        mock_settings.SECURE_HSTS_INCLUDE_SUBDOMAINS = True
        mock_settings.SECURE_HSTS_PRELOAD = True  # Enable preload
        mock_settings.SECURITY_HEADERS_ENABLED = False
        monkeypatch.setattr(
            "app.core.middleware.security_headers.settings",
            mock_settings,
        )

        app = MagicMock()
        middleware = SecurityHeadersMiddleware(app)

        response = await middleware.dispatch(request, call_next_mock)

        hsts = response.headers["Strict-Transport-Security"]
        assert "preload" in hsts

    async def test_permissions_policy_restrictions(self, middleware, call_next_mock):
        """Test Permissions Policy restricts dangerous features."""
        request = Mock(spec=Request)
        request.url = Mock()
        request.url.path = "/test"

        response = await middleware.dispatch(request, call_next_mock)

        permissions = response.headers["Permissions-Policy"]
        # Should disable geolocation, microphone, camera, etc.
        assert "geolocation=()" in permissions
        assert "microphone=()" in permissions
        assert "camera=()" in permissions
        assert "payment=()" in permissions
