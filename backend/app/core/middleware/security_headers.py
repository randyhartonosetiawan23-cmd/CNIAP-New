# [2026-05-17] engineer@sistem.id
# CHANGE  : Refactored SecurityHeadersMiddleware to Pure ASGI middleware.
# REASON  : Eliminate BaseHTTPMiddleware context lease leakage under heavy network automation streaming.
# IMPACT  : app.core.middleware.security_headers
# REF     : none

from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send
from structlog import get_logger

from app.core.config import settings

logger = get_logger("core.middleware")


class SecurityHeadersMiddleware:
    """[OWASP ASVS V14.4] Secure Headers Pure ASGI Implementation.

    Hardens the application against:
    - Clickjacking (X-Frame-Options, CSP frame-ancestors)
    - MIME Sniffing (X-Content-Type-Options)
    - XSS (X-XSS-Protection / CSP)
    - Man-in-the-Middle (HSTS)
    - Information Disclosure (Cache-Control, Server header removal)
    - Cross-Origin Attacks (CORP, COEP, COOP)
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)

                # 1. HSTS (HTTP Strict Transport Security) [OWASP ASVS V9.1]
                # Force HTTPS for 1 year, include subdomains.
                if settings.effective_ssl_redirect:
                    hsts_value = f"max-age={settings.SECURE_HSTS_SECONDS}"
                    if settings.SECURE_HSTS_INCLUDE_SUBDOMAINS:
                        hsts_value += "; includeSubDomains"
                    if settings.SECURE_HSTS_PRELOAD:
                        hsts_value += "; preload"
                    headers["Strict-Transport-Security"] = hsts_value

                # 2. Prevent MIME Sniffing [OWASP ASVS V14.4.1]
                headers["X-Content-Type-Options"] = "nosniff"

                # 3. Prevent Clickjacking [OWASP ASVS V14.4.3]
                headers["X-Frame-Options"] = "DENY"

                # 4. XSS Protection (Legacy browsers) [OWASP ASVS V14.4.5]
                headers["X-XSS-Protection"] = "1; mode=block"

                # 5. Referrer Policy [OWASP ASVS V14.4.6]
                headers["Referrer-Policy"] = "strict-origin-when-cross-origin"

                # 6. Content Security Policy [OWASP ASVS V14.4.7]
                if settings.SECURITY_HEADERS_ENABLED:
                    headers["Content-Security-Policy"] = settings.CSP_POLICY

                # 7. Permissions Policy (Feature Policy replacement)
                headers["Permissions-Policy"] = (
                    "geolocation=(), microphone=(), camera=(), payment=(), usb=(), "
                    "accelerometer=(), gyroscope=(), magnetometer=()"
                )

                # 8. Cross-Origin Policies [OWASP ASVS V14.5] - Isolate resources
                headers["Cross-Origin-Opener-Policy"] = "same-origin"
                headers["Cross-Origin-Resource-Policy"] = "same-origin"
                # COEP: credentialless allows SharedArrayBuffer while loading cross-origin
                # resources (images/scripts) safely without CORP headers.
                headers["Cross-Origin-Embedder-Policy"] = "credentialless"

                # 9. PDF/Flash Cross-Domain Access [OWASP ASVS V14.4.4]
                headers["X-Permitted-Cross-Domain-Policies"] = "none"

                # 10. Cache-Control for API Responses [OWASP ASVS V14.4.2]
                # Prevent caching of sensitive data
                path = scope.get("path", "")
                if path.startswith("/api/"):
                    headers["Cache-Control"] = (
                        "no-store, no-cache, must-revalidate, private"
                    )
                    headers["Pragma"] = "no-cache"
                    headers["Expires"] = "0"

                # 11. Remove Server Header (Information Disclosure Prevention)
                if "server" in headers:
                    del headers["server"]

            await send(message)

        await self.app(scope, receive, send_with_headers)

