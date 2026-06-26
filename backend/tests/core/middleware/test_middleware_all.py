"""Comprehensive tests for Feature Guard, Security Headers, and Rate Limit Middleware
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
        async def app(scope, receive, send):
            response = Response(status_code=200, content=b"OK")
            await response(scope, receive, send)

        return RateLimitMiddleware(app, limit=2, window=60)

    async def call_middleware(self, middleware, client_host="1.2.3.4", path="/api/v1/test"):
        messages = []
        scope = {
            "type": "http",
            "method": "GET",
            "path": path,
            "headers": [],
            "client": (client_host, 12345) if client_host is not None else None,
        }

        async def receive():
            return {"type": "http.request", "body": b"", "more_body": False}

        async def send(message):
            messages.append(message)

        await middleware(scope, receive, send)
        start = next(message for message in messages if message["type"] == "http.response.start")
        body = b"".join(
            message.get("body", b"")
            for message in messages
            if message["type"] == "http.response.body"
        )
        headers = {
            key.decode().lower(): value.decode()
            for key, value in start.get("headers", [])
        }
        return Response(content=body, status_code=start["status"], headers=headers)

    @pytest.fixture
    def call_next_mock(self):
        async def _call_next(request):
            return Response(status_code=200, content=b"OK")

        return AsyncMock(side_effect=_call_next)

    async def test_first_request_passes(self, middleware, call_next_mock):
        """Test first request within limit passes."""
        response = await self.call_middleware(middleware)
        assert response.status_code == 200
        assert "x-ratelimit-limit" in response.headers

    async def test_rate_limit_exceeded(self, middleware, call_next_mock):
        """Test rate limit exceeded returns 429."""
        # First 2 requests should pass
        await self.call_middleware(middleware)
        await self.call_middleware(middleware)

        # Third request should be rate limited
        response = await self.call_middleware(middleware)
        assert response.status_code == 429
        assert b"Rate limit exceeded" in response.body

    async def test_different_ips_independent(self, middleware, call_next_mock):
        """Test different IPs have independent rate limits."""
        # Both should pass independently
        response1 = await self.call_middleware(middleware, client_host="1.2.3.4")
        response2 = await self.call_middleware(middleware, client_host="5.6.7.8")

        assert response1.status_code == 200
        assert response2.status_code == 200

    async def test_unknown_client(self, middleware, call_next_mock):
        """Test request without client info."""
        response = await self.call_middleware(middleware, client_host=None)
        assert response.status_code == 200


class TestSecurityHeadersMiddleware:
    """Test Security Headers Middleware."""

    @pytest.fixture
    def middleware(self):
        async def app(scope, receive, send):
            response = Response(status_code=200, headers={})
            await response(scope, receive, send)

        return SecurityHeadersMiddleware(app)

    async def call_middleware(self, middleware, path="/test"):
        messages = []
        scope = {
            "type": "http",
            "method": "GET",
            "path": path,
            "headers": [],
            "client": ("1.2.3.4", 12345),
        }

        async def receive():
            return {"type": "http.request", "body": b"", "more_body": False}

        async def send(message):
            messages.append(message)

        await middleware(scope, receive, send)
        start = next(message for message in messages if message["type"] == "http.response.start")
        body = b"".join(
            message.get("body", b"")
            for message in messages
            if message["type"] == "http.response.body"
        )
        headers = {
            key.decode().lower(): value.decode()
            for key, value in start.get("headers", [])
        }
        return Response(content=body, status_code=start["status"], headers=headers)

    @pytest.fixture
    def call_next_mock(self):
        async def _call_next(request):
            return Response(status_code=200, headers={})

        return AsyncMock(side_effect=_call_next)

    async def test_hsts_header_added(self, middleware, call_next_mock):
        """Test HSTS header is added when SSL enabled."""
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
                        response = await self.call_middleware(middleware)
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
        # Patch underlying fields to make effective_ssl_redirect False
        with patch("app.core.middleware.security_headers.settings.SSL_ENABLED", False):
            with patch(
                "app.core.middleware.security_headers.settings.SECURE_SSL_REDIRECT",
                False,
            ):
                response = await self.call_middleware(middleware)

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
        with patch("app.core.middleware.security_headers.settings.SSL_ENABLED", False):
            with patch(
                "app.core.middleware.security_headers.settings.SECURE_SSL_REDIRECT",
                False,
            ):
                response = await self.call_middleware(middleware, path="/api/v1/users")

                assert "Cache-Control" in response.headers
                assert "no-store" in response.headers["Cache-Control"]
                assert response.headers["Pragma"] == "no-cache"
                assert response.headers["Expires"] == "0"

    async def test_server_header_removed(self, middleware, call_next_mock):
        """Test Server header is removed."""
        async def app_with_server(scope, receive, send):
            response = Response(status_code=200, headers={"Server": "CustomServer/1.0"})
            await response(scope, receive, send)

        middleware = SecurityHeadersMiddleware(app_with_server)

        with patch("app.core.middleware.security_headers.settings.SSL_ENABLED", False):
            with patch(
                "app.core.middleware.security_headers.settings.SECURE_SSL_REDIRECT",
                False,
            ):
                response = await self.call_middleware(middleware)
                assert "Server" not in response.headers

    async def test_csp_header_when_enabled(self, middleware, call_next_mock):
        """Test CSP header is added when enabled."""
        with patch(
            "app.core.middleware.security_headers.settings.SECURITY_HEADERS_ENABLED",
            True,
        ), patch(
            "app.core.middleware.security_headers.settings.CSP_POLICY",
            "default-src 'self'",
        ), patch(
            "app.core.middleware.security_headers.settings.SSL_ENABLED",
            False,
        ), patch(
            "app.core.middleware.security_headers.settings.SECURE_SSL_REDIRECT",
            False,
        ):
            response = await self.call_middleware(middleware)
            assert (
                response.headers["Content-Security-Policy"]
                == "default-src 'self'"
            )
