from unittest.mock import Mock

import pytest
from app.core.middleware.security_headers import SecurityHeadersMiddleware
from fastapi import Response


def _call_asgi(middleware, path="/test"):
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

    return scope, messages, receive, send


def _extract_headers(messages):
    start = next(m for m in messages if m["type"] == "http.response.start")
    return {k.decode().lower(): v.decode() for k, v in start.get("headers", [])}


class TestSecurityHeadersMiddleware:

    @pytest.fixture
    def middleware(self):
        async def app(scope, receive, send):
            response = Response(status_code=200, headers={"Server": "Apache/2.4"})
            await response(scope, receive, send)
        return SecurityHeadersMiddleware(app)

    async def test_all_security_headers_present(self, middleware):
        scope, messages, receive, send = _call_asgi(middleware)
        await middleware(scope, receive, send)
        headers = _extract_headers(messages)

        assert headers["x-content-type-options"] == "nosniff"
        assert headers["x-frame-options"] == "DENY"
        assert headers["x-xss-protection"] == "1; mode=block"
        assert headers["referrer-policy"] == "strict-origin-when-cross-origin"
        assert headers["cross-origin-opener-policy"] == "same-origin"
        assert headers["cross-origin-resource-policy"] == "same-origin"
        assert headers["cross-origin-embedder-policy"] == "credentialless"
        assert headers["x-permitted-cross-domain-policies"] == "none"
        assert "permissions-policy" in headers

    async def test_api_cache_control_headers(self, middleware):
        scope, messages, receive, send = _call_asgi(middleware, path="/api/v1/users")
        await middleware(scope, receive, send)
        headers = _extract_headers(messages)

        assert "cache-control" in headers
        assert "no-store" in headers["cache-control"]
        assert "no-cache" in headers["cache-control"]
        assert headers["pragma"] == "no-cache"
        assert headers["expires"] == "0"

    async def test_non_api_no_cache_headers(self, middleware):
        scope, messages, receive, send = _call_asgi(middleware, path="/static/logo.png")
        await middleware(scope, receive, send)
        headers = _extract_headers(messages)

        assert "pragma" not in headers
        assert "cache-control" not in headers

    async def test_server_header_removal(self, middleware):
        async def app_with_server(scope, receive, send):
            response = Response(status_code=200, headers={"Server": "Apache/2.4"})
            await response(scope, receive, send)
        mw = SecurityHeadersMiddleware(app_with_server)

        scope, messages, receive, send = _call_asgi(mw)
        await mw(scope, receive, send)
        headers = _extract_headers(messages)

        assert "server" not in headers

    async def test_hsts_header_with_ssl(self, monkeypatch):
        mock_settings = Mock()
        mock_settings.effective_ssl_redirect = True
        mock_settings.SECURE_HSTS_SECONDS = 31536000
        mock_settings.SECURE_HSTS_INCLUDE_SUBDOMAINS = True
        mock_settings.SECURE_HSTS_PRELOAD = False
        mock_settings.SECURITY_HEADERS_ENABLED = False
        monkeypatch.setattr(
            "app.core.middleware.security_headers.settings",
            mock_settings,
        )

        async def app(scope, receive, send):
            response = Response(status_code=200)
            await response(scope, receive, send)
        middleware = SecurityHeadersMiddleware(app)

        scope, messages, receive, send = _call_asgi(middleware)
        await middleware(scope, receive, send)
        headers = _extract_headers(messages)

        assert "strict-transport-security" in headers
        hsts = headers["strict-transport-security"]
        assert "max-age=31536000" in hsts
        assert "includeSubDomains" in hsts

    async def test_csp_header_when_enabled(self, monkeypatch):
        mock_settings = Mock()
        mock_settings.effective_ssl_redirect = False
        mock_settings.SECURITY_HEADERS_ENABLED = True
        mock_settings.CSP_POLICY = (
            "default-src 'self'; script-src 'self' 'unsafe-inline'"
        )
        monkeypatch.setattr(
            "app.core.middleware.security_headers.settings",
            mock_settings,
        )

        async def app(scope, receive, send):
            response = Response(status_code=200)
            await response(scope, receive, send)
        middleware = SecurityHeadersMiddleware(app)

        scope, messages, receive, send = _call_asgi(middleware)
        await middleware(scope, receive, send)
        headers = _extract_headers(messages)

        assert "content-security-policy" in headers
        assert (
            headers["content-security-policy"]
            == "default-src 'self'; script-src 'self' 'unsafe-inline'"
        )

    async def test_hsts_with_preload(self, monkeypatch):
        mock_settings = Mock()
        mock_settings.effective_ssl_redirect = True
        mock_settings.SECURE_HSTS_SECONDS = 63072000
        mock_settings.SECURE_HSTS_INCLUDE_SUBDOMAINS = True
        mock_settings.SECURE_HSTS_PRELOAD = True
        mock_settings.SECURITY_HEADERS_ENABLED = False
        monkeypatch.setattr(
            "app.core.middleware.security_headers.settings",
            mock_settings,
        )

        async def app(scope, receive, send):
            response = Response(status_code=200)
            await response(scope, receive, send)
        middleware = SecurityHeadersMiddleware(app)

        scope, messages, receive, send = _call_asgi(middleware)
        await middleware(scope, receive, send)
        headers = _extract_headers(messages)

        hsts = headers["strict-transport-security"]
        assert "preload" in hsts

    async def test_permissions_policy_restrictions(self, middleware):
        scope, messages, receive, send = _call_asgi(middleware)
        await middleware(scope, receive, send)
        headers = _extract_headers(messages)

        pp = headers["permissions-policy"]
        assert "geolocation=()" in pp
        assert "microphone=()" in pp
        assert "camera=()" in pp
        assert "payment=()" in pp
