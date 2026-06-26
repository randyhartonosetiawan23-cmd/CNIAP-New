from unittest.mock import AsyncMock

import pytest
from app.core.middleware.request_validation import (
    ClientIPMiddleware,
    RequestValidationMiddleware,
)
from fastapi import Response
from starlette.datastructures import Headers


def _call_asgi(middleware, method="GET", path="/api/v1/test", headers=None, client=("1.2.3.4", 12345), body=b""):
    messages = []
    scope = {
        "type": "http",
        "method": method,
        "path": path,
        "headers": [(k.lower().encode(), v.encode()) for k, v in (headers or {}).items()],
        "client": client,
    }

    async def receive():
        return {"type": "http.request", "body": body, "more_body": False}

    async def send(message):
        messages.append(message)

    return scope, messages, receive, send


def _extract_response(messages):
    start = next(m for m in messages if m["type"] == "http.response.start")
    body = b"".join(
        m.get("body", b"") for m in messages if m["type"] == "http.response.body"
    )
    resp_headers = {k.decode().lower(): v.decode() for k, v in start.get("headers", [])}
    return Response(content=body, status_code=start["status"], headers=resp_headers)


class TestRequestValidationMiddleware:

    @pytest.fixture
    def inner_app(self):
        async def app(scope, receive, send):
            response = Response(status_code=200, content=b"OK")
            await response(scope, receive, send)
        return app

    @pytest.fixture
    def middleware(self, inner_app):
        return RequestValidationMiddleware(
            inner_app,
            max_body_size=1024,
            enforce_content_type=True,
        )

    async def test_request_id_generation(self, middleware):
        scope, messages, receive, send = _call_asgi(middleware, headers={})
        await middleware(scope, receive, send)
        response = _extract_response(messages)
        assert "x-request-id" in response.headers
        assert len(response.headers["x-request-id"]) == 36

    async def test_request_id_from_header(self, middleware):
        custom_id = "custom-request-id-12345"
        scope, messages, receive, send = _call_asgi(middleware, headers={"X-Request-ID": custom_id})
        await middleware(scope, receive, send)
        response = _extract_response(messages)
        assert response.headers["x-request-id"] == custom_id

    async def test_body_size_limit_enforced(self, middleware):
        scope, messages, receive, send = _call_asgi(middleware, method="POST", headers={"content-length": "2048"})
        await middleware(scope, receive, send)
        response = _extract_response(messages)
        assert response.status_code == 413
        assert b"Request body too large" in response.body

    async def test_body_size_within_limit(self, middleware):
        scope, messages, receive, send = _call_asgi(middleware, method="POST", headers={"content-length": "512"})
        await middleware(scope, receive, send)
        response = _extract_response(messages)
        assert response.status_code == 200

    async def test_invalid_content_length_handled_gracefully(self, middleware):
        scope, messages, receive, send = _call_asgi(middleware, method="POST", headers={"content-length": "not-a-number"})
        await middleware(scope, receive, send)
        response = _extract_response(messages)
        assert response.status_code == 200

    async def test_content_type_validation_json(self, middleware):
        scope, messages, receive, send = _call_asgi(middleware, method="POST", headers={"content-type": "application/json", "content-length": "100"})
        await middleware(scope, receive, send)
        response = _extract_response(messages)
        assert response.status_code == 200

    async def test_content_type_validation_form_urlencoded(self, middleware):
        scope, messages, receive, send = _call_asgi(middleware, method="POST", headers={"content-type": "application/x-www-form-urlencoded", "content-length": "100"})
        await middleware(scope, receive, send)
        response = _extract_response(messages)
        assert response.status_code == 200

    async def test_content_type_validation_multipart(self, middleware):
        scope, messages, receive, send = _call_asgi(middleware, method="POST", headers={"content-type": "multipart/form-data; boundary=----WebKitFormBoundary", "content-length": "100"})
        await middleware(scope, receive, send)
        response = _extract_response(messages)
        assert response.status_code == 200

    async def test_content_type_invalid_with_body(self, middleware):
        scope, messages, receive, send = _call_asgi(middleware, method="POST", headers={"content-type": "text/xml", "content-length": "100"})
        await middleware(scope, receive, send)
        response = _extract_response(messages)
        assert response.status_code == 200

    async def test_content_type_validation_skipped_for_get(self, middleware):
        scope, messages, receive, send = _call_asgi(middleware, method="GET", headers={"content-type": "invalid/type"})
        await middleware(scope, receive, send)
        response = _extract_response(messages)
        assert response.status_code == 200

    async def test_content_type_enforcement_disabled(self, inner_app):
        middleware = RequestValidationMiddleware(inner_app, enforce_content_type=False)
        scope, messages, receive, send = _call_asgi(middleware, method="POST", headers={"content-type": "invalid/type", "content-length": "100"})
        await middleware(scope, receive, send)
        response = _extract_response(messages)
        assert response.status_code == 200

    async def test_suspicious_headers_newlines(self, middleware):
        headers_obj = Headers({"X-Custom-Header": "value\nInjected: header"})
        suspicious = middleware._detect_suspicious_headers(headers_obj)
        assert len(suspicious) > 0
        assert "newlines" in suspicious[0]

    async def test_suspicious_headers_carriage_return(self, middleware):
        headers_obj = Headers({"X-Malicious": "value\r\nSet-Cookie: evil=true"})
        suspicious = middleware._detect_suspicious_headers(headers_obj)
        assert len(suspicious) > 0

    async def test_suspicious_headers_oversized(self, middleware):
        long_value = "A" * 10000
        headers_obj = Headers({"X-Long-Header": long_value})
        suspicious = middleware._detect_suspicious_headers(headers_obj)
        assert len(suspicious) > 0
        assert "too long" in suspicious[0]

    async def test_suspicious_headers_null_bytes(self, middleware):
        headers_obj = Headers({"X-Null": "value\x00injection"})
        suspicious = middleware._detect_suspicious_headers(headers_obj)
        assert len(suspicious) > 0
        assert "null bytes" in suspicious[0]

    async def test_empty_body_no_content_type(self, middleware):
        scope, messages, receive, send = _call_asgi(middleware, method="POST", headers={"content-length": "0"})
        await middleware(scope, receive, send)
        response = _extract_response(messages)
        assert response.status_code == 200


class TestClientIPMiddleware:

    @pytest.fixture
    def inner_app(self):
        async def app(scope, receive, send):
            response = Response(status_code=200)
            await response(scope, receive, send)
        return app

    @pytest.fixture
    def middleware(self, inner_app):
        return ClientIPMiddleware(inner_app)

    async def _call_and_get_state(self, middleware, headers=None, client=("1.2.3.4", 12345)):
        scope, _, receive, send = _call_asgi(middleware, headers=headers or {}, client=client)
        await middleware(scope, receive, send)
        return scope["state"]["client_ip"]

    async def test_cloudflare_connecting_ip(self, middleware):
        ip = await self._call_and_get_state(middleware, headers={
            "CF-Connecting-IP": "1.2.3.4",
            "X-Real-IP": "5.6.7.8",
            "X-Forwarded-For": "9.10.11.12",
        })
        assert ip == "1.2.3.4"

    async def test_x_real_ip_header(self, middleware):
        ip = await self._call_and_get_state(middleware, headers={
            "X-Real-IP": "5.6.7.8",
            "X-Forwarded-For": "9.10.11.12",
        })
        assert ip == "5.6.7.8"

    async def test_x_forwarded_for_single_ip(self, middleware):
        ip = await self._call_and_get_state(middleware, headers={"X-Forwarded-For": "9.10.11.12"})
        assert ip == "9.10.11.12"

    async def test_x_forwarded_for_multiple_ips(self, middleware):
        ip = await self._call_and_get_state(middleware, headers={"X-Forwarded-For": "1.2.3.4, 5.6.7.8, 9.10.11.12"})
        assert ip == "1.2.3.4"

    async def test_direct_connection_ip(self, middleware):
        ip = await self._call_and_get_state(middleware, headers={}, client=("192.168.1.100", 54321))
        assert ip == "192.168.1.100"

    async def test_no_client_fallback(self, middleware):
        ip = await self._call_and_get_state(middleware, headers={}, client=None)
        assert ip == "0.0.0.0"
