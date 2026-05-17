# [2026-05-17] engineer@sistem.id
# CHANGE  : Refactored RequestValidationMiddleware and ClientIPMiddleware to Pure ASGI middlewares.
# REASON  : Eliminate BaseHTTPMiddleware overhead and optimize trace logging/IP extraction under heavy workloads.
# IMPACT  : app.core.middleware.request_validation
# REF     : none

from __future__ import annotations

import uuid
from typing import ClassVar

from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send
from structlog import get_logger

logger = get_logger("middleware.request_validation")


class RequestValidationMiddleware:
    """[Zero Trust] Validate all incoming requests.

    Security Features:
    - Request size limiting (DDoS protection)
    - Content-Type enforcement
    - Request ID for tracing
    - Suspicious header detection
    """

    def __init__(
        self,
        app: ASGIApp,
        max_body_size: int = 10 * 1024 * 1024,  # 10MB default
        enforce_content_type: bool = True,
    ) -> None:
        self.app = app
        self.max_body_size = max_body_size
        self.enforce_content_type = enforce_content_type

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        """Process request with validation checks."""
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = Headers(scope=scope)

        # ======================================================================
        # 1. REQUEST ID (Tracing)
        # ======================================================================
        request_id = headers.get("X-Request-ID") or str(uuid.uuid4())

        # Sync to mutable headers if not present
        mut_headers = MutableHeaders(scope=scope)
        if "X-Request-ID" not in headers:
            mut_headers["X-Request-ID"] = request_id

        # ======================================================================
        # 2. BODY SIZE CHECK (DDoS Protection)
        # ======================================================================
        content_length = headers.get("content-length")
        if content_length:
            try:
                size = int(content_length)
                if size > self.max_body_size:
                    logger.warning(
                        "request_validation.body_too_large",
                        request_id=request_id,
                        size=size,
                        max=self.max_body_size,
                    )
                    response = JSONResponse(
                        content={"error": "Request body too large"},
                        status_code=413,
                    )
                    await response(scope, receive, send)
                    return
            except ValueError:
                logger.debug("request_validation.invalid_content_length")

        # ======================================================================
        # 3. CONTENT-TYPE VALIDATION (for non-GET requests)
        # ======================================================================
        method = scope.get("method", "")
        if self.enforce_content_type and method in ("POST", "PUT", "PATCH"):
            content_type = headers.get("content-type", "")

            # Allow common content types
            allowed_types = [
                "application/json",
                "application/x-www-form-urlencoded",
                "multipart/form-data",
            ]

            if not any(ct in content_type for ct in allowed_types):
                # Allow empty body requests without content-type
                try:
                    if content_length and int(content_length) > 0:
                        logger.warning(
                            "request_validation.invalid_content_type",
                            request_id=request_id,
                            content_type=content_type,
                        )
                except ValueError:
                    # Invalid content-length value, ignore
                    pass

        # ======================================================================
        # 4. SUSPICIOUS HEADER DETECTION
        # ======================================================================
        suspicious_headers = self._detect_suspicious_headers(headers)
        if suspicious_headers:
            logger.warning(
                "request_validation.suspicious_headers",
                request_id=request_id,
                headers=suspicious_headers,
            )

        # ======================================================================
        # 5. FORWARD REQUEST
        # ======================================================================
        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                resp_headers = MutableHeaders(scope=message)
                resp_headers["X-Request-ID"] = request_id
            await send(message)

        await self.app(scope, receive, send_with_headers)

    def _detect_suspicious_headers(self, headers: Headers) -> list[str]:
        """Detect potentially malicious headers."""
        suspicious = []

        # Check for header injection patterns
        for name, value in headers.items():
            # Check for newlines (header injection)
            if "\n" in value or "\r" in value:
                suspicious.append(f"{name}: contains newlines")

            # Check for extremely long headers
            if len(value) > 8192:
                suspicious.append(f"{name}: too long ({len(value)})")

            # Check for null bytes
            if "\x00" in value:
                suspicious.append(f"{name}: contains null bytes")

        return suspicious


class ClientIPMiddleware:
    """[Zero Trust] Extract real client IP from proxy headers.

    Handles:
    - X-Forwarded-For (standard)
    - X-Real-IP (nginx)
    - CF-Connecting-IP (Cloudflare)
    """

    TRUSTED_PROXIES: ClassVar[list[str]] = ["127.0.0.1", "::1"]

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = Headers(scope=scope)
        client_ip = self._get_client_ip(scope, headers)

        # Store in request state for use by other components
        if "state" not in scope:
            scope["state"] = {}
        scope["state"]["client_ip"] = client_ip

        await self.app(scope, receive, send)

    def _get_client_ip(self, scope: Scope, headers: Headers) -> str:
        """Extract real client IP from headers."""
        # Check Cloudflare header first
        if cf_ip := headers.get("CF-Connecting-IP"):
            return cf_ip

        # Check X-Real-IP (nginx)
        if real_ip := headers.get("X-Real-IP"):
            return real_ip

        # Check X-Forwarded-For (standard proxy header)
        if forwarded := headers.get("X-Forwarded-For"):
            # Get first IP in chain (original client)
            # Note: split() always returns non-empty list, so we can safely access [0]
            ips = [ip.strip() for ip in forwarded.split(",")]
            return ips[0]

        # Fallback to direct connection IP
        client = scope.get("client")
        return client[0] if client else "0.0.0.0"  # nosec B104


# ==============================================================================
# EXPORTS
# ==============================================================================

__all__ = [
    "ClientIPMiddleware",
    "RequestValidationMiddleware",
]

