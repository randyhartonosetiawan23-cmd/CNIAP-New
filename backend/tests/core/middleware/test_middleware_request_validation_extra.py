"""Additional edge case tests for ClientIPMiddleware ASGI implementation."""

import pytest
from app.core.middleware.request_validation import ClientIPMiddleware
from fastapi import Response


def _call_asgi(middleware, headers=None, client=("1.2.3.4", 12345)):
    scope = {
        "type": "http",
        "method": "GET",
        "path": "/api/v1/test",
        "headers": [(k.lower().encode(), v.encode()) for k, v in (headers or {}).items()],
        "client": client,
    }

    async def receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    async def send(message):
        pass

    return scope, receive, send


class TestClientIPMiddlewareEdgeCases:

    @pytest.fixture
    def middleware(self):
        async def app(scope, receive, send):
            response = Response(status_code=200)
            await response(scope, receive, send)
        return ClientIPMiddleware(app)

    async def test_x_forwarded_for_empty_after_split(self, middleware):
        """X-Forwarded-For empty string is falsy -> falls through to client."""
        scope, receive, send = _call_asgi(middleware, headers={"X-Forwarded-For": ""}, client=("192.168.1.1", 54321))
        await middleware(scope, receive, send)
        assert scope["state"]["client_ip"] == "192.168.1.1"

    async def test_x_forwarded_for_whitespace_only(self, middleware):
        """X-Forwarded-For with only whitespace and commas."""
        scope, receive, send = _call_asgi(middleware, headers={"X-Forwarded-For": "   ,  ,   "}, client=("10.0.0.1", 12345))
        await middleware(scope, receive, send)
        ip = scope["state"]["client_ip"]
        assert ip in ["", "10.0.0.1"]
