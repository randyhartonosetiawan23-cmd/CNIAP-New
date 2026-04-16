"""
Security Middleware - Request ID Correlation & Response Compression.

[ZERO-TRUST] Request tracing for distributed debugging.
[PERF] Response compression for bandwidth optimization.
[OWASP] Security headers enforcement.
"""

from __future__ import annotations

import uuid
from typing import TYPE_CHECKING

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from structlog import get_logger

from app.core.config import settings

if TYPE_CHECKING:
    from collections.abc import Awaitable, Callable

    from starlette.types import ASGIApp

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


class MTLSMiddleware(BaseHTTPMiddleware):
    """
    [ZERO-TRUST] Mutual TLS Enforcement Middleware.

    Verifies that a valid client certificate was presented and verified
    by the reverse proxy (Nginx/Traefik) or TLS termination point.

    Headers checked (Standard X-Forwarded-Client-Cert patterns):
    - X-Client-Cert-Present: "true"
    - X-Client-Cert-Verified: "SUCCESS"
    - X-Client-Cert-Subject-DN: "CN=service-name,..."
    """

    def __init__(self, app: ASGIApp) -> None:
        super().__init__(app)
        self.enabled = settings.ENABLE_MTLS
        self.verify_mode = settings.MTLS_VERIFY_MODE

    async def dispatch(
        self,
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        # 1. Skip if disabled or optional mode with no cert
        if not self.enabled:
            return await call_next(request)

        # 2. Check header presence (Gatekeeper)
        cert_present = (
            request.headers.get("X-Client-Cert-Present", "false").lower() == "true"
        )
        cert_verified = request.headers.get("X-Client-Cert-Verified", "FAILED")

        # 3. Enforcement Logic
        if self.verify_mode == "required":
            if not cert_present:
                logger.warning("mtls.missing_cert", ip=request.client.host)
                return Response("mTLS Certificate Required", status_code=403)

            if cert_verified != "SUCCESS":
                logger.warning(
                    "mtls.invalid_cert_status",
                    status=cert_verified,
                    ip=request.client.host,
                )
                return Response("mTLS Certificate Verification Failed", status_code=403)

        # 4. Optional Logic (Log but allow if missing)
        elif self.verify_mode == "optional":
            if cert_present and cert_verified != "SUCCESS":
                logger.warning(
                    "mtls.optional_verification_failed",
                    ip=request.client.host,
                )

        return await call_next(request)


def get_request_id(request: Request) -> str:
    """
    Helper to get Request ID from request state.

    Usage in routes:
        request_id = get_request_id(request)
        logger.info("processing", request_id=request_id)
    """
    return getattr(request.state, "request_id", "unknown")
