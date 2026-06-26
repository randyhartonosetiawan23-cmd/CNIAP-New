"""Test edge cases for ClientIPMiddleware ASGI implementation."""

from app.core.middleware.request_validation import ClientIPMiddleware
from starlette.datastructures import Headers


def _make_scope(client=None):
    return {"type": "http", "headers": [], "client": client}


async def test_client_ip_x_forwarded_for_empty_string_falls_through():
    """X-Forwarded-For with empty string is falsy -> falls through to client."""
    app = _null_asgi_app
    middleware = ClientIPMiddleware(app)
    scope = _make_scope(("10.0.0.1", 12345))
    headers = Headers({"X-Forwarded-For": ""})
    ip = middleware._get_client_ip(scope, headers)
    assert ip == "10.0.0.1"


async def test_client_ip_no_headers_fallback_to_client():
    """No forwarding headers should fallback to client IP."""
    app = _null_asgi_app
    middleware = ClientIPMiddleware(app)
    scope = _make_scope(("10.0.0.1", 12345))
    headers = Headers({})
    ip = middleware._get_client_ip(scope, headers)
    assert ip == "10.0.0.1"


async def test_client_ip_no_client_fallback():
    """No client and no headers should fallback to 0.0.0.0."""
    app = _null_asgi_app
    middleware = ClientIPMiddleware(app)
    scope = _make_scope(None)
    headers = Headers({})
    ip = middleware._get_client_ip(scope, headers)
    assert ip == "0.0.0.0"


async def _null_asgi_app(scope, receive, send):
    pass
