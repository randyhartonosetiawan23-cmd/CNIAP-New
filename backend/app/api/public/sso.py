"""
OAuth SSO Endpoints - CNIAP
Purpose: Public endpoints for Google/Microsoft OAuth authentication
Security: CSRF protection via state, secure token handling

[OWASP ASVS]
- V2.7.1: OAuth provider verification
- V3.5.1: CSRF protection (state parameter)
- V8.1.1: Secure credential handling
"""

import hashlib
import hmac
import secrets
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Annotated
from urllib.parse import urlencode

from fastapi import APIRouter, HTTPException, Query, Request, status
from fastapi.responses import RedirectResponse
from structlog import get_logger

from app.api.public.schemas import (
    AuthStatus,
    OAuthCompleteResponse,
    OAuthInitResponse,
    OAuthUserInfo,
)
from app.core.config import settings
from app.domains.hotspot.models import (
    AuthEvent,
    AuthEventType,
    OAuthProvider,
    UserOAuthIdentity,
)
from app.domains.radius.models import RadCheck

from app.api.deps import SessionDep

if TYPE_CHECKING:
    pass

router = APIRouter()
logger = get_logger("api.public.sso")


# =============================================================================
# CONFIGURATION
# =============================================================================

# Google OAuth endpoints
GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"  # nosec B105
GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo"

# State token settings
STATE_TOKEN_EXPIRY = 600  # 10 minutes


# =============================================================================
# HELPERS
# =============================================================================


def generate_state_token(client_ip: str) -> str:
    """
    Generate a secure state token for CSRF protection.

    Includes timestamp and IP binding for additional security.
    """
    timestamp = int(datetime.now(UTC).timestamp())
    random_part = secrets.token_urlsafe(16)

    # Create HMAC for verification
    data = f"{timestamp}:{client_ip}:{random_part}"
    secret = settings.PORTAL_HMAC_SECRET.get_secret_value()
    signature = hmac.new(
        secret.encode(),
        data.encode(),
        hashlib.sha256,
    ).hexdigest()[:16]

    return f"{timestamp}:{random_part}:{signature}"


def verify_state_token(state: str, client_ip: str) -> bool:
    """Verify state token is valid and not expired."""
    try:
        parts = state.split(":")
        if len(parts) != 3:
            return False

        timestamp_str, random_part, signature = parts
        timestamp = int(timestamp_str)

        # Check expiry
        now = int(datetime.now(UTC).timestamp())
        if now - timestamp > STATE_TOKEN_EXPIRY:
            logger.warning("oauth.state_token_expired", age_seconds=now - timestamp)
            return False

        # Verify signature
        data = f"{timestamp}:{client_ip}:{random_part}"
        secret = settings.PORTAL_HMAC_SECRET.get_secret_value()
        expected_sig = hmac.new(
            secret.encode(),
            data.encode(),
            hashlib.sha256,
        ).hexdigest()[:16]

        if not hmac.compare_digest(signature, expected_sig):
            logger.warning("State token signature mismatch")
            return False

        return True

    except Exception as e:
        logger.exception("oauth.state_verification.error", error=str(e))
        return False


def generate_radius_username(provider: str, email: str) -> str:
    """
    Generate internal RADIUS username from OAuth identity.

    Format: oauth_{provider_prefix}_{email_hash}@{domain}
    Example: oauth_g_a1b2c3d4@mhs.politala.ac.id
    """
    email_hash = hashlib.sha256(email.lower().encode()).hexdigest()[:8]
    domain = email.rsplit("@", maxsplit=1)[-1] if "@" in email else "hotspot.local"
    provider_prefix = provider[0].lower()  # g=google, m=microsoft

    return f"oauth_{provider_prefix}_{email_hash}@{domain}"


# =============================================================================
# GOOGLE OAUTH ENDPOINTS
# =============================================================================


@router.get(
    "/google/init",
    response_model=OAuthInitResponse,
    summary="Start Google OAuth Flow",
    description="Redirects user to Google for authentication",
)
async def google_oauth_init(
    request: Request,
    redirect: Annotated[str | None, Query(max_length=2048)] = None,
) -> OAuthInitResponse:
    """
    Initialize Google OAuth flow.

    Returns URL to redirect user to Google's consent page.
    """
    client_id = getattr(settings, "GOOGLE_CLIENT_ID", None)
    redirect_uri = getattr(settings, "GOOGLE_REDIRECT_URI", None)

    if not client_id or not redirect_uri:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google OAuth not configured",
        )

    client_ip = request.client.host if request.client else "unknown"
    state = generate_state_token(client_ip)

    # Store redirect URL in state if provided (for post-auth redirect)
    # In production, store in Redis with state as key

    params = {
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "access_type": "online",
        "prompt": "select_account",
    }

    auth_url = f"{GOOGLE_AUTH_URL}?{urlencode(params)}"

    logger.info("oauth.init", ip=client_ip, state_prefix=state[:20])

    return OAuthInitResponse(
        redirect_url=auth_url,
        state=state,
    )


@router.get(
    "/google/init/redirect",
    summary="Start Google OAuth (Redirect)",
    description="Directly redirects browser to Google",
)
async def google_oauth_init_redirect(
    request: Request,
) -> RedirectResponse:
    """
    Convenience endpoint that directly redirects to Google.

    Use this in captive portal "Login with Google" button.
    """
    result = await google_oauth_init(request)
    return RedirectResponse(url=result.redirect_url, status_code=302)


@router.get(
    "/google/complete",
    summary="Google OAuth Callback",
    description="Handles redirect from Google after user authenticates",
)
async def google_oauth_complete(
    request: Request,
    session: SessionDep,
    code: Annotated[str | None, Query()] = None,
    state: Annotated[str | None, Query()] = None,
    error: Annotated[str | None, Query()] = None,
    error_description: Annotated[str | None, Query()] = None,
) -> OAuthCompleteResponse:
    """
    Handle Google OAuth callback.

    Flow:
    1. Verify state token (CSRF protection)
    2. Exchange code for tokens
    3. Get user info from Google
    4. Create/update OAuth identity
    5. Create RADIUS user if needed
    6. Return session info
    """
    client_ip = request.client.host if request.client else "unknown"

    # Handle OAuth errors
    if error:
        logger.warning("oauth.error", error=error, description=error_description)
        return OAuthCompleteResponse(
            status=AuthStatus.FAILED,
            message=error_description or error,
        )

    if not code or not state:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing code or state parameter",
        )

    # Step 1: Verify state token
    if not verify_state_token(state, client_ip):
        logger.warning("oauth.invalid_state_token", ip=client_ip)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired state token",
        )

    # Step 2: Exchange code for tokens
    try:
        import httpx

        client_id = getattr(settings, "GOOGLE_CLIENT_ID", "")
        client_secret = getattr(settings, "GOOGLE_CLIENT_SECRET", "")
        redirect_uri = getattr(settings, "GOOGLE_REDIRECT_URI", "")

        async with httpx.AsyncClient() as client:
            token_response = await client.post(
                GOOGLE_TOKEN_URL,
                data={
                    "code": code,
                    "client_id": client_id,
                    "client_secret": client_secret,
                    "redirect_uri": redirect_uri,
                    "grant_type": "authorization_code",
                },
            )

            if token_response.status_code != 200:
                logger.error(
                    "oauth.token_exchange.failed",
                    error_text=token_response.text,
                )
                return OAuthCompleteResponse(
                    status=AuthStatus.FAILED,
                    message="Failed to exchange authorization code",
                )

            tokens = token_response.json()
            access_token = tokens.get("access_token")

            # Step 3: Get user info
            userinfo_response = await client.get(
                GOOGLE_USERINFO_URL,
                headers={"Authorization": f"Bearer {access_token}"},
            )

            if userinfo_response.status_code != 200:
                logger.error("oauth.userinfo.failed", error_text=userinfo_response.text)
                return OAuthCompleteResponse(
                    status=AuthStatus.FAILED,
                    message="Failed to get user information",
                )

            userinfo = userinfo_response.json()

    except Exception as e:
        logger.exception("oauth.token_exchange.error", error=str(e))
        return OAuthCompleteResponse(
            status=AuthStatus.FAILED,
            message="Authentication service error",
        )

    # Extract user info
    user = OAuthUserInfo(
        provider="google",
        provider_user_id=userinfo.get("sub", ""),
        email=userinfo.get("email", ""),
        email_verified=userinfo.get("email_verified", False),
        name=userinfo.get("name"),
        picture=userinfo.get("picture"),
        locale=userinfo.get("locale"),
    )

    logger.info("oauth.success", email=user.email, verified=user.email_verified)

    # Step 4: Create/update OAuth identity
    try:
        # Check if identity exists
        from sqlmodel import select

        stmt = select(UserOAuthIdentity).where(
            UserOAuthIdentity.provider == OAuthProvider.GOOGLE,
            UserOAuthIdentity.provider_user_id == user.provider_user_id,
        )
        result = await session.execute(stmt)
        identity = result.scalars().first()

        radius_username = generate_radius_username("google", user.email)

        if identity:
            # Update existing identity
            identity.last_login_at = datetime.now(UTC)
            identity.last_login_ip = client_ip
            identity.email_verified = user.email_verified
            identity.profile_data = {
                "name": user.name,
                "picture": user.picture,
                "locale": user.locale,
            }
            session.add(identity)
        else:
            # Create new identity
            identity = UserOAuthIdentity(
                username=radius_username,
                provider=OAuthProvider.GOOGLE,
                provider_user_id=user.provider_user_id,
                email=user.email,
                email_verified=user.email_verified,
                profile_data={
                    "name": user.name,
                    "picture": user.picture,
                    "locale": user.locale,
                },
                consent_given=True,
                consent_given_at=datetime.now(UTC),
                last_login_at=datetime.now(UTC),
                last_login_ip=client_ip,
            )
            session.add(identity)

            # Step 5: Create RADIUS user (radcheck entry)
            # Generate a random password since OAuth users don't use password auth
            random_password = secrets.token_urlsafe(32)
            radcheck = RadCheck(
                username=radius_username,
                attribute="Cleartext-Password",
                op=":=",
                value=random_password,
            )
            session.add(radcheck)

            logger.info("oauth.identity_created", username=radius_username)

        # Log auth event
        auth_event = AuthEvent(
            username=radius_username,
            event_type=(
                AuthEventType.OAUTH_LINKED
                if not identity.id
                else AuthEventType.LOGIN_SUCCESS
            ),
            event_result="success",
            event_message=f"Google OAuth: {user.email}",
            ip_address=client_ip,
            oauth_provider=OAuthProvider.GOOGLE,
            created_at=datetime.now(UTC),
        )
        session.add(auth_event)

        await session.commit()

    except Exception as e:
        logger.exception("oauth.identity_creation.error", error=str(e))
        await session.rollback()
        return OAuthCompleteResponse(
            status=AuthStatus.FAILED,
            message="Failed to create user session",
        )

    # Success - redirect to portal success page
    redirect_url = getattr(
        settings,
        "PORTAL_SUCCESS_REDIRECT",
        "https://www.google.com",
    )

    return OAuthCompleteResponse(
        status=AuthStatus.SUCCESS,
        message="Authentication successful",
        redirect_url=redirect_url,
        user=user,
    )
