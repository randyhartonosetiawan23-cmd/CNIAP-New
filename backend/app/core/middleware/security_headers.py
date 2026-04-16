from typing import TYPE_CHECKING

from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from structlog import get_logger

from app.core.config import settings

if TYPE_CHECKING:
    from fastapi import Request, Response

logger = get_logger("core.middleware")


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """
    [OWASP ASVS V14.4] Secure Headers Implementation.

    Hardens the application against:
    - Clickjacking (X-Frame-Options, CSP frame-ancestors)
    - MIME Sniffing (X-Content-Type-Options)
    - XSS (X-XSS-Protection / CSP)
    - Man-in-the-Middle (HSTS)
    - Information Disclosure (Cache-Control, Server header removal)
    - Cross-Origin Attacks (CORP, COEP, COOP)
    """

    async def dispatch(
        self,
        request: Request,
        call_next: RequestResponseEndpoint,
    ) -> Response:
        response = await call_next(request)

        # 1. HSTS (HTTP Strict Transport Security) [OWASP ASVS V9.1]
        # Force HTTPS for 1 year, include subdomains.
        if settings.effective_ssl_redirect:
            hsts_value = f"max-age={settings.SECURE_HSTS_SECONDS}"
            if settings.SECURE_HSTS_INCLUDE_SUBDOMAINS:
                hsts_value += "; includeSubDomains"
            if settings.SECURE_HSTS_PRELOAD:
                hsts_value += "; preload"
            response.headers["Strict-Transport-Security"] = hsts_value

        # 2. Prevent MIME Sniffing [OWASP ASVS V14.4.1]
        response.headers["X-Content-Type-Options"] = "nosniff"

        # 3. Prevent Clickjacking [OWASP ASVS V14.4.3]
        response.headers["X-Frame-Options"] = "DENY"

        # 4. XSS Protection (Legacy browsers) [OWASP ASVS V14.4.5]
        response.headers["X-XSS-Protection"] = "1; mode=block"

        # 5. Referrer Policy [OWASP ASVS V14.4.6]
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"

        # 6. Content Security Policy [OWASP ASVS V14.4.7]
        if settings.SECURITY_HEADERS_ENABLED:
            response.headers["Content-Security-Policy"] = settings.CSP_POLICY

        # 7. Permissions Policy (Feature Policy replacement)
        response.headers["Permissions-Policy"] = (
            "geolocation=(), microphone=(), camera=(), payment=(), usb=(), "
            "accelerometer=(), gyroscope=(), magnetometer=()"
        )

        # 8. Cross-Origin Policies [OWASP ASVS V14.5] - Isolate resources
        response.headers["Cross-Origin-Opener-Policy"] = "same-origin"
        response.headers["Cross-Origin-Resource-Policy"] = "same-origin"
        # COEP: credentialless allows SharedArrayBuffer while loading cross-origin
        # resources (images/scripts) safely without CORP headers.
        response.headers["Cross-Origin-Embedder-Policy"] = "credentialless"

        # 9. PDF/Flash Cross-Domain Access [OWASP ASVS V14.4.4]
        response.headers["X-Permitted-Cross-Domain-Policies"] = "none"

        # 10. Cache-Control for API Responses [OWASP ASVS V14.4.2]
        # Prevent caching of sensitive data
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = (
                "no-store, no-cache, must-revalidate, private"
            )
            response.headers["Pragma"] = "no-cache"
            response.headers["Expires"] = "0"

        # 11. Remove Server Header (Information Disclosure Prevention)
        if "Server" in response.headers:
            del response.headers["Server"]

        return response
