"""
Identity-Aware Proxy (IAP) Authentication Endpoint.

[OWASP A07] Identification and Authentication Failures - MITIGATED
[ZERO TRUST] "Never Trust, Always Verify" for Infrastructure Access.

This endpoint is designed to be used by Reverse Proxies (Traefik/Nginx)
as a ForwardAuth middleware. It validates the user's session before
allowing access to protected internal services (Zabbix, RabbitMQ, PgAdmin).
"""

import urllib.parse
from typing import TYPE_CHECKING, Annotated, Any

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from fastapi.responses import RedirectResponse
from structlog import get_logger

from app.api.deps import (
    get_current_active_superuser,
    get_current_user,
    validate_request_context,
)
from app.db.session import get_session

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("api.proxy")

router = APIRouter(prefix="/proxy", tags=["Infrastructure Proxy"])


@router.get("/check")
async def check_proxy_access(
    request: Request,
    session: Annotated[AsyncSession, Depends(get_session)],
    x_forwarded_uri: Annotated[str | None, Header(alias="X-Forwarded-Uri")] = None,
    x_forwarded_for: Annotated[str | None, Header(alias="X-Forwarded-For")] = None,
) -> Any:
    """
    [GATEKEEPER] Validate access for internal infrastructure tools.

    This endpoint returns:
    - 200 OK: If user is authenticated AND is a Superuser.
    - 302 Redirect: To login page if authentication fails (browser requests).
    - 401/403: For API/CLI requests that fail validation.
    """

    # 1. [SECURITY] Extract Token from Header or Cookie
    # Traefik forwards these automatically
    token = None
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        token = auth_header[7:]
    else:
        token = request.cookies.get("access_token")

    # 2. [UX] Determine if request is from a browser (prefers HTML)
    accept_header = request.headers.get("Accept", "")
    is_browser = "text/html" in accept_header

    try:
        if not token:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token missing")

        # 3. [GATEKEEPER] Validate User & Role
        # We manually invoke the dependency logic to handle the exception locally
        context = await validate_request_context(request)
        user = await get_current_user(
            session=session,
            token=token,
            request_context=context,
        )
        await get_current_active_superuser(current_user=user)

        # [AUDIT] Log successful access
        logger.info(
            "proxy.access_granted",
            user=user.username,
            user_id=str(user.id),
            target_uri=x_forwarded_uri or "unknown",
            client_ip=x_forwarded_for or "unknown",
        )

        return {
            "status": "authorized",
            "user": user.username,
            "role": "superuser",
            "target": x_forwarded_uri,
        }

    except HTTPException as e:
        # 4. [UX] Redirect browser requests to login page
        if is_browser and e.status_code in [
            status.HTTP_401_UNAUTHORIZED,
            status.HTTP_403_FORBIDDEN,
        ]:
            logger.warning(
                "proxy.access_denied_redirect",
                status=e.status_code,
                target_uri=x_forwarded_uri,
                reason=str(e.detail),
            )

            # [UX] Construct absolute URL using proxy headers to avoid internal hostname leakage.
            original_scheme = request.headers.get("X-Forwarded-Proto", "https")
            original_host = (
                request.headers.get("X-Forwarded-Host")
                or request.headers.get("Host")
                or "acc.politala.ac.id"
            )

            # Reconstruct the exact absolute URL the user originally requested
            redirect_target = (
                f"{original_scheme}://{original_host}{x_forwarded_uri or '/'}"
            )

            # [FIX 2026] Prevent Infinite Redirect Loop on MagicDNS Subdomains
            # VPN subdomains do not host the React frontend, so we must force them to the Intranet Portal.
            host = original_host
            scheme = original_scheme
            if host and (".acc.vpn.politala.ac.id" in host or "overseer." in host):
                host = "cniap.acc.vpn.politala.ac.id"
                scheme = "https"

            # The frontend is served under /cniap/
            encoded_redirect = urllib.parse.quote(redirect_target, safe="")
            login_url = f"{scheme}://{host}/cniap/login?redirect={encoded_redirect}"

            return RedirectResponse(
                url=login_url,
                status_code=status.HTTP_302_FOUND,
            )

        # 5. [SECURITY] Keep raw errors for non-browser requests (API/CLI)
        logger.warning(
            "proxy.access_denied",
            status=e.status_code,
            target_uri=x_forwarded_uri,
            reason=str(e.detail),
        )
        raise
    except Exception as e:
        logger.exception("proxy.unexpected_error", error=str(e))
        if is_browser:
            fallback_host = request.headers.get(
                "X-Forwarded-Host",
                "acc.politala.ac.id",
            )
            if (
                ".acc.vpn.politala.ac.id" in fallback_host
                or "overseer." in fallback_host
            ):
                fallback_host = "cniap.acc.vpn.politala.ac.id"
            else:
                fallback_host = "acc.politala.ac.id"
            return RedirectResponse(
                url=f"https://{fallback_host}/cniap/login",
                status_code=status.HTTP_302_FOUND,
            )

        raise HTTPException(
            status.HTTP_500_INTERNAL_SERVER_ERROR,
            "Internal server error during proxy check",
        ) from e
