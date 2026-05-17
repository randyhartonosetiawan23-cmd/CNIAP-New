# [2026-05-17] engineer@sistem.id
# CHANGE  : Refactored RequestIDMiddleware and MTLSMiddleware to Pure ASGI middlewares.
# REASON  : Eliminate BaseHTTPMiddleware thread pool overhead and context-switching bottlenecks for request tracing and mutual TLS gates.
# IMPACT  : app.core.security_middleware
# REF     : none

from __future__ import annotations

import uuid

from fastapi import Request
from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import Response
from starlette.types import ASGIApp, Message, Receive, Scope, Send
from structlog import get_logger

from app.core.config import settings

logger = get_logger("middleware.security")


class RequestIDMiddleware:
    """[ZERO-TRUST] Request ID correlation middleware.

    Adds a unique X-Request-ID header to all requests for:
    - Distributed tracing across services
    - Log correlation in structured logs
    - Debugging and incident response

    The Request ID is either:
    1. Taken from incoming request header (trusted proxy)
    2. Generated as UUIDv4 if not present
    """

    def __init__(self, app: ASGIApp) -> None:
        """Initialize the middleware.

        Args:
            app (ASGIApp): The ASGI application instance.

        """
        self.app = app
        self.header_name = settings.REQUEST_ID_HEADER

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        """Process the request and attach a Request ID."""
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = Headers(scope=scope)
        request_id = headers.get(self.header_name)

        if not request_id:
            request_id = str(uuid.uuid4())

        # Sync to mutable request headers so subsequent code can find it
        mut_headers = MutableHeaders(scope=scope)
        if self.header_name not in headers:
            mut_headers[self.header_name] = request_id

        # Store in request state for access in route handlers
        if "state" not in scope:
            scope["state"] = {}
        scope["state"]["request_id"] = request_id

        # Bind to structlog context for all logs in this request
        logger.bind(request_id=request_id)

        # Process request
        async def send_with_id(message: Message) -> None:
            if message["type"] == "http.response.start":
                if settings.REQUEST_ID_INCLUDE_IN_RESPONSE:
                    resp_headers = MutableHeaders(scope=message)
                    resp_headers[self.header_name] = request_id
            await send(message)

        await self.app(scope, receive, send_with_id)


class MTLSMiddleware:
    """[ZERO-TRUST] Mutual TLS Enforcement Middleware.

    Verifies that a valid client certificate was presented and verified
    by the reverse proxy (Nginx/Traefik) or TLS termination point.

    Headers checked (Standard X-Forwarded-Client-Cert patterns):
    - X-Client-Cert-Present: "true"
    - X-Client-Cert-Verified: "SUCCESS"
    - X-Client-Cert-Subject-DN: "CN=service-name,..."
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app
        self.enabled = settings.ENABLE_MTLS
        self.verify_mode = settings.MTLS_VERIFY_MODE

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        # 1. Skip if disabled or optional mode with no cert
        if not self.enabled:
            await self.app(scope, receive, send)
            return

        headers = Headers(scope=scope)

        # 2. Check header presence (Gatekeeper)
        cert_present = (
            headers.get("X-Client-Cert-Present", "false").lower() == "true"
        )
        cert_verified = headers.get("X-Client-Cert-Verified", "FAILED")

        client = scope.get("client")
        client_host = client[0] if client else "unknown"

        # 3. Enforcement Logic
        if self.verify_mode == "required":
            if not cert_present:
                logger.warning("mtls.missing_cert", ip=client_host)
                response = Response("mTLS Certificate Required", status_code=403)
                await response(scope, receive, send)
                return

            if cert_verified != "SUCCESS":
                logger.warning(
                    "mtls.invalid_cert_status",
                    status=cert_verified,
                    ip=client_host,
                )
                response = Response("mTLS Certificate Verification Failed", status_code=403)
                await response(scope, receive, send)
                return

        # 4. Optional Logic (Log but allow if missing)
        elif self.verify_mode == "optional":
            if cert_present and cert_verified != "SUCCESS":
                logger.warning(
                    "mtls.optional_verification_failed",
                    ip=client_host,
                )

        await self.app(scope, receive, send)


def get_request_id(request: Request) -> str:
    """Helper to get Request ID from request state.

    Usage in routes:
        request_id = get_request_id(request)
        logger.info("processing", request_id=request_id)
    """
    return getattr(request.state, "request_id", "unknown")

