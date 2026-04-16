"""
Comprehensive tests for Feature Guard, Security Headers, and Rate Limit Middleware
100% Coverage target for all 3 middleware files
"""

from unittest.mock import AsyncMock, MagicMock, Mock, patch

import pytest
from app.core.middleware.feature_guard import FeatureGuard, require_feature
from app.core.middleware.rate_limit import RateLimitMiddleware
from app.core.middleware.security_headers import SecurityHeadersMiddleware
from fastapi import HTTPException, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession


class TestFeatureGuard:
    """Test Feature Guard dependency for feature toggles."""

    @pytest.fixture
    def mock_session(self):
        return Mock(spec=AsyncSession)

    async def test_feature_enabled(self, mock_session):
        """Test enabled feature allows access."""
        guard = FeatureGuard("voucher")
        with patch(
            "app.core.middleware.feature_guard.feature_service.is_enabled",
            return_value=True,
        ):
            result = await guard(session=mock_session)
            assert result is True

    async def test_feature_disabled_raises_503(self, mock_session):
        """Test disabled feature raises 503."""
        guard = FeatureGuard("ml_traffic")
        with patch(
            "app.core.middleware.feature_guard.feature_service.is_enabled",
            return_value=False,
        ):
            with pytest.raises(HTTPException) as exc:
                await guard(session=mock_session)
            assert exc.value.status_code == 503
            assert "ml_traffic" in exc.value.detail

    async def test_db_error_defaults_to_enabled(self, mock_session):
        """Test database error defaults to enabled (graceful degradation)."""
        guard = FeatureGuard("analytics")
        with patch(
            "app.core.middleware.feature_guard.feature_service.is_enabled",
            side_effect=Exception("DB error"),
        ):
            result = await guard(session=mock_session)
            assert result is True

    async def test_require_feature_helper(self):
        """Test require_feature() helper function."""
        from fastapi import Depends

        result = require_feature("test")
        assert isinstance(result, type(Depends(lambda: None)))


class TestRateLimitMiddleware:
    """Test Rate Limit Middleware."""

    @pytest.fixture
    def middleware(self):
        app = MagicMock()
        return RateLimitMiddleware(app, limit=2, window=60)

    @pytest.fixture
    def call_next_mock(self):
        async def _call_next(request):
            return Response(status_code=200, content=b"OK")

        return AsyncMock(side_effect=_call_next)

    async def test_first_request_passes(self, middleware, call_next_mock):
        """Test first request within limit passes."""
        request = Mock(spec=Request)
        request.client = Mock()
        request.client.host = "1.2.3.4"
        request.url = Mock()
        request.url.path = "/api/v1/test"

        response = await middleware.dispatch(request, call_next_mock)
        assert response.status_code == 200
        assert "X-RateLimit-Limit" in response.headers

    async def test_rate_limit_exceeded(self, middleware, call_next_mock):
        """Test rate limit exceeded returns 429."""
        request = Mock(spec=Request)
        request.client = Mock()
        request.client.host = "1.2.3.4"
        request.url = Mock()
        request.url.path = "/api/v1/test"

        # First 2 requests should pass
        await middleware.dispatch(request, call_next_mock)
        await middleware.dispatch(request, call_next_mock)

        # Third request should be rate limited
        response = await middleware.dispatch(request, call_next_mock)
        assert response.status_code == 429
        assert b"Rate limit exceeded" in response.body

    async def test_different_ips_independent(self, middleware, call_next_mock):
        """Test different IPs have independent rate limits."""
        request1 = Mock(spec=Request)
        request1.client = Mock()
        request1.client.host = "1.2.3.4"
        request1.url = Mock()
        request1.url.path = "/api/v1/test"

        request2 = Mock(spec=Request)
        request2.client = Mock()
        request2.client.host = "5.6.7.8"
        request2.url = Mock()
        request2.url.path = "/api/v1/test"

        # Both should pass independently
        response1 = await middleware.dispatch(request1, call_next_mock)
        response2 = await middleware.dispatch(request2, call_next_mock)

        assert response1.status_code == 200
        assert response2.status_code == 200

    async def test_unknown_client(self, middleware, call_next_mock):
        """Test request without client info."""
        request = Mock(spec=Request)
        request.client = None
        request.url = Mock()
        request.url.path = "/api/v1/test"

        response = await middleware.dispatch(request, call_next_mock)
        assert response.status_code == 200


class TestSecurityHeadersMiddleware:
    """Test Security Headers Middleware."""

    @pytest.fixture
    def middleware(self):
        app = MagicMock()
        return SecurityHeadersMiddleware(app)

    @pytest.fixture
    def call_next_mock(self):
        async def _call_next(request):
            return Response(status_code=200, headers={})

        return AsyncMock(side_effect=_call_next)

    async def test_hsts_header_added(self, middleware, call_next_mock):
        """Test HSTS header is added when SSL enabled."""
        request = Mock(spec=Request)

        # Patch underlying fields to make effective_ssl_redirect True
        with patch("app.core.middleware.security_headers.settings.SSL_ENABLED", True):
            with patch(
                "app.core.middleware.security_headers.settings.SECURE_HSTS_SECONDS",
                31536000,
            ):
                with patch(
                    "app.core.middleware.security_headers.settings.SECURE_HSTS_INCLUDE_SUBDOMAINS",
                    True,
                ):
                    with patch(
                        "app.core.middleware.security_headers.settings.SECURE_HSTS_PRELOAD",
                        True,
                    ):
                        response = await middleware.dispatch(request, call_next_mock)
                        assert "Strict-Transport-Security" in response.headers
                        assert (
                            "max-age=31536000"
                            in response.headers["Strict-Transport-Security"]
                        )
                        assert (
                            "includeSubDomains"
                            in response.headers["Strict-Transport-Security"]
                        )
                        assert (
                            "preload" in response.headers["Strict-Transport-Security"]
                        )

    async def test_security_headers_present(self, middleware, call_next_mock):
        """Test all security headers are present."""
        request = Mock(spec=Request)
        request.url = Mock()
        request.url.path = "/test"

        # Patch underlying fields to make effective_ssl_redirect False
        with patch("app.core.middleware.security_headers.settings.SSL_ENABLED", False):
            with patch(
                "app.core.middleware.security_headers.settings.SECURE_SSL_REDIRECT",
                False,
            ):
                response = await middleware.dispatch(request, call_next_mock)

                # Check all security headers
                assert response.headers["X-Content-Type-Options"] == "nosniff"
                assert response.headers["X-Frame-Options"] == "DENY"
                assert response.headers["X-XSS-Protection"] == "1; mode=block"
                assert (
                    response.headers["Referrer-Policy"]
                    == "strict-origin-when-cross-origin"
                )
                assert "Cross-Origin-Opener-Policy" in response.headers
                assert "Cross-Origin-Resource-Policy" in response.headers
                assert "Cross-Origin-Embedder-Policy" in response.headers

    async def test_api_cache_control(self, middleware, call_next_mock):
        """Test API responses have cache control headers."""
        request = Mock(spec=Request)
        request.url = Mock()
        request.url.path = "/api/v1/users"

        with patch("app.core.middleware.security_headers.settings.SSL_ENABLED", False):
            with patch(
                "app.core.middleware.security_headers.settings.SECURE_SSL_REDIRECT",
                False,
            ):
                response = await middleware.dispatch(request, call_next_mock)

                assert "Cache-Control" in response.headers
                assert "no-store" in response.headers["Cache-Control"]
                assert response.headers["Pragma"] == "no-cache"
                assert response.headers["Expires"] == "0"

    async def test_server_header_removed(self, middleware, call_next_mock):
        """Test Server header is removed."""
        request = Mock(spec=Request)
        request.url = Mock()
        request.url.path = "/test"

        async def call_next_with_server(req):
            return Response(status_code=200, headers={"Server": "CustomServer/1.0"})

        with patch("app.core.middleware.security_headers.settings.SSL_ENABLED", False):
            with patch(
                "app.core.middleware.security_headers.settings.SECURE_SSL_REDIRECT",
                False,
            ):
                response = await middleware.dispatch(
                    request,
                    AsyncMock(side_effect=call_next_with_server),
                )
                assert "Server" not in response.headers

    async def test_csp_header_when_enabled(self, middleware, call_next_mock):
        """Test CSP header is added when enabled."""
        request = Mock(spec=Request)
        request.url = Mock()
        request.url.path = "/test"

        with patch(
            "app.core.middleware.security_headers.settings.SECURITY_HEADERS_ENABLED",
            True,
        ):
            with patch(
                "app.core.middleware.security_headers.settings.CSP_POLICY",
                "default-src 'self'",
            ):
                with patch(
                    "app.core.middleware.security_headers.settings.SSL_ENABLED",
                    False,
                ):
                    with patch(
                        "app.core.middleware.security_headers.settings.SECURE_SSL_REDIRECT",
                        False,
                    ):
                        response = await middleware.dispatch(request, call_next_mock)
                        assert (
                            response.headers["Content-Security-Policy"]
                            == "default-src 'self'"
                        )
