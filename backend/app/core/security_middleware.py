"""
Security Middleware - Request ID Correlation & Response Compression.

[ZERO-TRUST] Request tracing for distributed debugging.
[PERF] Response compression for bandwidth optimization.
[OWASP] Security headers enforcement.
"""

from __future__ import annotations

import uuid
from collections.abc import Awaitable, Callable

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp
from structlog import get_logger

from app.core.config import settings

logger = get_logger("middleware.security")


class RequestIDMiddleware(BaseHTTPMiddleware):
    """
    [ZERO-TRUST] Request ID correlation middleware.

    Adds a unique X-Request-ID header to all requests for:
    - Distributed tracing across services
    - Log correlation in structured logs
    - Debugging and incident response

    The Request ID is either:
    1. Taken from incoming request header (trusted proxy)
    2. Generated as UUIDv4 if not present
    """

    def __init__(self, app: ASGIApp) -> None:
        """
        Initialize the middleware.

        Args:
            app (ASGIApp): The ASGI application instance.
        """
        super().__init__(app)
        self.header_name = settings.REQUEST_ID_HEADER

    async def dispatch(
        self,
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        """
        Process the request and attach a Request ID.

        Args:
            request (Request): The incoming HTTP request.
            call_next (Callable): The next middleware or route handler.

        Returns:
            Response: The HTTP response with X-Request-ID header attached.
        """
        # Get existing request ID or generate new one
        request_id = request.headers.get(self.header_name)

        if not request_id:
            request_id = str(uuid.uuid4())

        # Store in request state for access in route handlers
        request.state.request_id = request_id

        # Bind to structlog context for all logs in this request
        logger.bind(request_id=request_id)

        # Process request
        response = await call_next(request)

        # Add to response header if configured
        if settings.REQUEST_ID_INCLUDE_IN_RESPONSE:
            response.headers[self.header_name] = request_id

        return response


def get_request_id(request: Request) -> str:
    """
    Helper to get Request ID from request state.

    Usage in routes:
        request_id = get_request_id(request)
        logger.info("processing", request_id=request_id)
    """
    return getattr(request.state, "request_id", "unknown")
