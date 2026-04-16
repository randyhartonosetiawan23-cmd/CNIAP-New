"""
Comprehensive tests for Request Validation Middleware - 100% Coverage

Tests cover:
- Request body size limiting (DDoS protection)
- Content-Type validation
- Request ID tracing
- Suspicious header detection (injection, null bytes, oversized)
- Client IP extraction from various headers
- Edge cases and security scenarios
"""

from unittest.mock import AsyncMock, MagicMock, Mock

import pytest
from app.core.middleware.request_validation import (
    ClientIPMiddleware,
    RequestValidationMiddleware,
)
from fastapi import Request, Response
from starlette.datastructures import Headers


class TestRequestValidationMiddleware:
    """Test Request Validation Middleware security features."""

    @pytest.fixture
    def middleware(self):
        """Create middleware instance for testing."""
        app = MagicMock()
        return RequestValidationMiddleware(
            app,
            max_body_size=1024,
            enforce_content_type=True,
        )

    @pytest.fixture
    def call_next_mock(self):
        """Mock call_next function."""

        async def _call_next(request):
            return Response(status_code=200, content=b"OK")

        return AsyncMock(side_effect=_call_next)

    async def test_request_id_generation(self, middleware, call_next_mock):
        """Test automatic Request ID generation."""
        request = Mock(spec=Request)
        request.headers = Headers({})
        request.method = "GET"

        response = await middleware.dispatch(request, call_next_mock)

        # Should have X-Request-ID in response
        assert "X-Request-ID" in response.headers
        # Should be valid UUID format (36 chars with hyphens)
        assert len(response.headers["X-Request-ID"]) == 36

    async def test_request_id_from_header(self, middleware, call_next_mock):
        """Test Request ID preservation from incoming header."""
        custom_id = "custom-request-id-12345"
        request = Mock(spec=Request)
        request.headers = Headers({"X-Request-ID": custom_id})
        request.method = "GET"

        response = await middleware.dispatch(request, call_next_mock)

        # Should preserve custom request ID
        assert response.headers["X-Request-ID"] == custom_id

    async def test_body_size_limit_enforced(self, middleware, call_next_mock):
        """Test body size limit DDoS protection."""
        request = Mock(spec=Request)
        request.headers = Headers({"content-length": "2048"})  # Exceeds 1024 limit
        request.method = "POST"

        response = await middleware.dispatch(request, call_next_mock)

        # Should reject with 413 Payload Too Large
        assert response.status_code == 413
        assert b"Request body too large" in response.body
        # Should not call next middleware
        call_next_mock.assert_not_called()

    async def test_body_size_within_limit(self, middleware, call_next_mock):
        """Test body size within acceptable limit."""
        request = Mock(spec=Request)
        request.headers = Headers({"content-length": "512"})  # Within 1024 limit
        request.method = "POST"

        response = await middleware.dispatch(request, call_next_mock)

        # Should accept request
        assert response.status_code == 200
        call_next_mock.assert_called_once()

    async def test_invalid_content_length_handled_gracefully(
        self,
        middleware,
        call_next_mock,
    ):
        """Test graceful handling of invalid content-length."""
        request = Mock(spec=Request)
        request.headers = Headers({"content-length": "not-a-number"})
        request.method = "POST"

        # Should not crash, should continue processing
        response = await middleware.dispatch(request, call_next_mock)
        assert response.status_code == 200

    async def test_content_type_validation_json(self, middleware, call_next_mock):
        """Test Content-Type validation for JSON."""
        request = Mock(spec=Request)
        request.headers = Headers(
            {
                "content-type": "application/json",
                "content-length": "100",
            },
        )
        request.method = "POST"

        response = await middleware.dispatch(request, call_next_mock)

        # JSON should be accepted
        assert response.status_code == 200

    async def test_content_type_validation_form_urlencoded(
        self,
        middleware,
        call_next_mock,
    ):
        """Test Content-Type validation for form data."""
        request = Mock(spec=Request)
        request.headers = Headers(
            {
                "content-type": "application/x-www-form-urlencoded",
                "content-length": "100",
            },
        )
        request.method = "POST"

        response = await middleware.dispatch(request, call_next_mock)

        # Form data should be accepted
        assert response.status_code == 200

    async def test_content_type_validation_multipart(self, middleware, call_next_mock):
        """Test Content-Type validation for multipart uploads."""
        request = Mock(spec=Request)
        request.headers = Headers(
            {
                "content-type": "multipart/form-data; boundary=----WebKitFormBoundary",
                "content-length": "100",
            },
        )
        request.method = "POST"

        response = await middleware.dispatch(request, call_next_mock)

        # Multipart should be accepted
        assert response.status_code == 200

    async def test_content_type_invalid_with_body(self, middleware, call_next_mock):
        """Test invalid Content-Type with body (should log but continue)."""
        request = Mock(spec=Request)
        request.headers = Headers(
            {
                "content-type": "text/xml",  # Not in allowed list
                "content-length": "100",
            },
        )
        request.method = "POST"

        response = await middleware.dispatch(request, call_next_mock)

        # Should continue processing (logged but not blocked)
        assert response.status_code == 200

    async def test_content_type_validation_skipped_for_get(
        self,
        middleware,
        call_next_mock,
    ):
        """Test Content-Type validation skipped for GET requests."""
        request = Mock(spec=Request)
        request.headers = Headers({"content-type": "invalid/type"})
        request.method = "GET"  # GET requests should skip validation

        response = await middleware.dispatch(request, call_next_mock)

        # Should not validate for GET
        assert response.status_code == 200

    async def test_content_type_enforcement_disabled(self, call_next_mock):
        """Test Content-Type enforcement can be disabled."""
        app = MagicMock()
        middleware = RequestValidationMiddleware(app, enforce_content_type=False)

        request = Mock(spec=Request)
        request.headers = Headers(
            {
                "content-type": "invalid/type",
                "content-length": "100",
            },
        )
        request.method = "POST"

        response = await middleware.dispatch(request, call_next_mock)

        # Should not enforce when disabled
        assert response.status_code == 200

    async def test_suspicious_headers_newlines(self, middleware, call_next_mock):
        """Test detection of header injection via newlines."""
        request = Mock(spec=Request)
        request.headers = Headers(
            {
                "X-Custom-Header": "value\nInjected: header",  # Header injection attempt
            },
        )
        request.method = "GET"

        response = await middleware.dispatch(request, call_next_mock)

        # Should still process but log warning
        assert response.status_code == 200
        # Suspicious headers should be detected
        suspicious = middleware._detect_suspicious_headers(request)
        assert len(suspicious) > 0
        assert "newlines" in suspicious[0]

    async def test_suspicious_headers_carriage_return(self, middleware, call_next_mock):
        """Test detection of header injection via carriage returns."""
        request = Mock(spec=Request)
        request.headers = Headers(
            {
                "X-Malicious": "value\r\nSet-Cookie: evil=true",
            },
        )
        request.method = "GET"

        await middleware.dispatch(request, call_next_mock)

        suspicious = middleware._detect_suspicious_headers(request)
        assert len(suspicious) > 0

    async def test_suspicious_headers_oversized(self, middleware, call_next_mock):
        """Test detection of oversized headers."""
        request = Mock(spec=Request)
        long_value = "A" * 10000  # 10KB header value
        request.headers = Headers({"X-Long-Header": long_value})
        request.method = "GET"

        await middleware.dispatch(request, call_next_mock)

        suspicious = middleware._detect_suspicious_headers(request)
        assert len(suspicious) > 0
        assert "too long" in suspicious[0]

    async def test_suspicious_headers_null_bytes(self, middleware, call_next_mock):
        """Test detection of null bytes in headers."""
        request = Mock(spec=Request)
        request.headers = Headers({"X-Null": "value\x00injection"})
        request.method = "GET"

        await middleware.dispatch(request, call_next_mock)

        suspicious = middleware._detect_suspicious_headers(request)
        assert len(suspicious) > 0
        assert "null bytes" in suspicious[0]

    async def test_empty_body_no_content_type(self, middleware, call_next_mock):
        """Test POST with empty body doesn't require Content-Type."""
        request = Mock(spec=Request)
        request.headers = Headers({"content-length": "0"})
        request.method = "POST"

        response = await middleware.dispatch(request, call_next_mock)

        # Empty body should be allowed without Content-Type
        assert response.status_code == 200


class TestClientIPMiddleware:
    """Test Client IP extraction middleware."""

    @pytest.fixture
    def middleware(self):
        """Create middleware instance."""
        app = MagicMock()
        return ClientIPMiddleware(app)

    @pytest.fixture
    def call_next_mock(self):
        """Mock call_next function."""

        async def _call_next(request):
            return Response(status_code=200)

        return AsyncMock(side_effect=_call_next)

    async def test_cloudflare_connecting_ip(self, middleware, call_next_mock):
        """Test Cloudflare CF-Connecting-IP header (highest priority)."""
        request = Mock(spec=Request)
        request.headers = Headers(
            {
                "CF-Connecting-IP": "1.2.3.4",
                "X-Real-IP": "5.6.7.8",
                "X-Forwarded-For": "9.10.11.12",
            },
        )
        request.state = Mock()

        await middleware.dispatch(request, call_next_mock)

        # Should use Cloudflare IP (highest priority)
        assert request.state.client_ip == "1.2.3.4"

    async def test_x_real_ip_header(self, middleware, call_next_mock):
        """Test X-Real-IP header (nginx)."""
        request = Mock(spec=Request)
        request.headers = Headers(
            {
                "X-Real-IP": "5.6.7.8",
                "X-Forwarded-For": "9.10.11.12",
            },
        )
        request.state = Mock()

        await middleware.dispatch(request, call_next_mock)

        # Should use X-Real-IP
        assert request.state.client_ip == "5.6.7.8"

    async def test_x_forwarded_for_single_ip(self, middleware, call_next_mock):
        """Test X-Forwarded-For with single IP."""
        request = Mock(spec=Request)
        request.headers = Headers({"X-Forwarded-For": "9.10.11.12"})
        request.state = Mock()

        await middleware.dispatch(request, call_next_mock)

        # Should use forwarded IP
        assert request.state.client_ip == "9.10.11.12"

    async def test_x_forwarded_for_multiple_ips(self, middleware, call_next_mock):
        """Test X-Forwarded-For with chain of IPs (proxies)."""
        request = Mock(spec=Request)
        request.headers = Headers(
            {
                "X-Forwarded-For": "1.2.3.4, 5.6.7.8, 9.10.11.12",  # Client, Proxy1, Proxy2
            },
        )
        request.state = Mock()

        await middleware.dispatch(request, call_next_mock)

        # Should use first IP (original client)
        assert request.state.client_ip == "1.2.3.4"

    async def test_direct_connection_ip(self, middleware, call_next_mock):
        """Test fallback to direct connection IP."""
        request = Mock(spec=Request)
        request.headers = Headers({})  # No proxy headers
        request.client = Mock()
        request.client.host = "192.168.1.100"
        request.state = Mock()

        await middleware.dispatch(request, call_next_mock)

        # Should use direct connection IP
        assert request.state.client_ip == "192.168.1.100"

    async def test_no_client_fallback(self, middleware, call_next_mock):
        """Test fallback when no client info available."""
        request = Mock(spec=Request)
        request.headers = Headers({})
        request.client = None  # No client info
        request.state = Mock()

        await middleware.dispatch(request, call_next_mock)

        # Should fallback to 0.0.0.0
        assert request.state.client_ip == "0.0.0.0"  # noqa: S104
