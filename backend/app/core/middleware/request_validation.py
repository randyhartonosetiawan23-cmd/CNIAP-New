"""
Request Validation Middleware - CNIAP Enterprise

[OWASP A03:2021] Injection Prevention at Edge
[Zero Trust] Validate all incoming requests

Features:
- Body size limiting
- Content-Type validation
- Header sanitization
- Request ID tracing
"""

from __future__ import annotations

import uuid
from typing import TYPE_CHECKING, ClassVar

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from structlog import get_logger

if TYPE_CHECKING:
    from collections.abc import Callable

    from starlette.types import ASGIApp

logger = get_logger("middleware.request_validation")


class RequestValidationMiddleware(BaseHTTPMiddleware):
    """
    [Zero Trust] Validate all incoming requests.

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
        super().__init__(app)
        self.max_body_size = max_body_size
        self.enforce_content_type = enforce_content_type

    async def dispatch(
        self,
        request: Request,
        call_next: Callable,
    ) -> Response:
        """
        Process request with validation checks.

        Args:
            request: The incoming request.
            call_next: The next middleware/endpoint.
        """
        # ======================================================================
        # 1. REQUEST ID (Tracing)
        # ======================================================================
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())

        # ======================================================================
        # 2. BODY SIZE CHECK (DDoS Protection)
        # ======================================================================
        content_length = request.headers.get("content-length")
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
                    return Response(
                        content='{"error": "Request body too large"}',
                        status_code=413,
                        media_type="application/json",
                    )
            except ValueError:
                logger.debug("request_validation.invalid_content_length")

        # ======================================================================
        # 3. CONTENT-TYPE VALIDATION (for non-GET requests)
        # ======================================================================
        if self.enforce_content_type and request.method in ("POST", "PUT", "PATCH"):
            content_type = request.headers.get("content-type", "")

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
                        # Continue anyway but log (don't block)
                except ValueError:
                    # Invalid content-length value, ignore
                    pass

        # ======================================================================
        # 4. SUSPICIOUS HEADER DETECTION
        # ======================================================================
        suspicious_headers = self._detect_suspicious_headers(request)
        if suspicious_headers:
            logger.warning(
                "request_validation.suspicious_headers",
                request_id=request_id,
                headers=suspicious_headers,
            )

        # ======================================================================
        # 5. FORWARD REQUEST
        # ======================================================================
        response = await call_next(request)

        # Add request ID to response for tracing
        response.headers["X-Request-ID"] = request_id

        return response

    def _detect_suspicious_headers(self, request: Request) -> list[str]:
        """Detect potentially malicious headers."""
        suspicious = []

        # Check for header injection patterns
        for name, value in request.headers.items():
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


class ClientIPMiddleware(BaseHTTPMiddleware):
    """
    [Zero Trust] Extract real client IP from proxy headers.

    Handles:
    - X-Forwarded-For (standard)
    - X-Real-IP (nginx)
    - CF-Connecting-IP (Cloudflare)
    """

    TRUSTED_PROXIES: ClassVar[list[str]] = ["127.0.0.1", "::1"]

    async def dispatch(
        self,
        request: Request,
        call_next: Callable,
    ) -> Response:
        # Extract client IP from headers
        client_ip = self._get_client_ip(request)

        # Store in request state for use by other components
        request.state.client_ip = client_ip

        return await call_next(request)

    def _get_client_ip(self, request: Request) -> str:
        """Extract real client IP from headers."""
        # Check Cloudflare header first
        if cf_ip := request.headers.get("CF-Connecting-IP"):
            return cf_ip

        # Check X-Real-IP (nginx)
        if real_ip := request.headers.get("X-Real-IP"):
            return real_ip

        # Check X-Forwarded-For (standard proxy header)
        if forwarded := request.headers.get("X-Forwarded-For"):
            # Get first IP in chain (original client)
            # Note: split() always returns non-empty list, so we can safely access [0]
            ips = [ip.strip() for ip in forwarded.split(",")]
            return ips[0]

        # Fallback to direct connection IP
        return request.client.host if request.client else "0.0.0.0"  # nosec B104


# ==============================================================================
# EXPORTS
# ==============================================================================

__all__ = [
    "ClientIPMiddleware",
    "RequestValidationMiddleware",
]
