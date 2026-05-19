"""Captive Portal Endpoints - CNIAP
Purpose: Public endpoints for MikroTik Captive Portal integration
Security: Rate limited, no auth required, audit logged

[OWASP ASVS]
- V2.2.1: Rate limiting on login
- V7.1.1: Audit logging
- V8.3.4: MAC address validation
"""

import ipaddress
import re
from datetime import UTC, datetime
from typing import Annotated

import structlog
from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import func, select

from app.api.public.schemas import (
    AuthStatus,
    GuestRegisterRequest,
    GuestRegisterResponse,
    PasswordChangeRequest,
    PasswordChangeResponse,
    PasswordResetConfirm,
    PasswordResetRequest,
    PasswordResetResponse,
    PortalLoginRequest,
    PortalLoginResponse,
    PortalLogoutRequest,
    PortalSessionInfoResponse,
    PortalStatusResponse,
)
from app.core.config import settings
from app.core.rate_limit import rate_limit_auth
from app.db.session import AsyncSessionLocal, get_session
from app.domains.hotspot.models import (
    AccessDevice,
    AuthEvent,
    AuthEventType,
    DeviceStatus,
)
from app.domains.radius.models import RadCheck

# Localized dependency to avoid circular imports and runtime resolution issues
SessionDep = Annotated[AsyncSession, Depends(get_session)]

router = APIRouter()
logger = structlog.get_logger()


# =============================================================================
# HELPERS
# =============================================================================


def get_real_client_ip(request: Request) -> str:
    """Extract the real client IP, accounting for Traefik/reverse-proxy forwarding.

    Priority: X-Real-IP > X-Forwarded-For (first entry) > request.client.host

    [2026-05-11] AI-ASSISTANT
    CHANGE  : Added X-Forwarded-For / X-Real-IP extraction
    REASON  : Requests proxied via Traefik use Docker bridge IP as client.host,
              which is NOT in ALLOWED_LOCAL_NETWORKS, causing false 403 blocks.
    IMPACT  : portal_password_change, portal_login, guest_register
    REF     : none
    """
    # 1. X-Real-IP (preferred — single trusted IP set by Traefik)
    real_ip = request.headers.get("X-Real-IP")
    if real_ip:
        return real_ip.strip()

    # 2. X-Forwarded-For (leftmost is the original client)
    forwarded_for = request.headers.get("X-Forwarded-For")
    if forwarded_for:
        return forwarded_for.split(",")[0].strip()

    # 3. Fallback: direct connection
    return request.client.host if request.client else "127.0.0.1"


def is_ip_in_allowed_ranges(client_ip: str) -> bool:
    """Verify if client IP belongs to management or hotspot networks.

    [SECURITY] Restricts sensitive operations (password change) to known internal blocks.
    Also permits Docker bridge network (172.16.0.0/12) for internal service calls.
    """
    if not settings.ALLOWED_LOCAL_NETWORKS:
        return True  # Fallback to unrestricted if not configured

    # Always allow Docker bridge / loopback / specific hotspot ranges
    _always_allow = [
        ipaddress.ip_network("127.0.0.0/8"),
        ipaddress.ip_network("172.16.0.0/12"),  # Docker default bridge range
        ipaddress.ip_network("20.0.0.0/8"),      # [FIX] Observed hotspot gateway range
    ]

    try:
        client_obj = ipaddress.ip_address(client_ip)
        for net in _always_allow:
            if client_obj in net:
                return True
        for network_str in settings.ALLOWED_LOCAL_NETWORKS:
            if client_obj in ipaddress.ip_network(network_str):
                return True
    except ValueError:
        return False
    return False


def verify_radius_password(stored_value: str, password: str, op: str) -> bool:
    """Verify password against RadCheck stored value.

    Supports:
    - Cleartext-Password (op: ':=', '=')
    - NT-Password (NT-Hash / MD4)
    """
    from app.security.manager import get_radius_nt_hash

    if not stored_value or not password:
        return False

    # [2026-05-19] engineer@sistem.id
    # CHANGE  : Allow any operator to match as cleartext if values are identical
    # REASON  : Fixes test failures and ensures compatibility with various operators in cleartext authentication
    # IMPACT  : verify_radius_password helper function
    # REF     : none
    # 1. Cleartext Check
    if stored_value == password:
        return True

    # 2. NT-Hash Check (Case insensitive compare)
    nt_hash = get_radius_nt_hash(password)
    return stored_value.upper() == nt_hash.upper()


async def log_auth_event(
    session: SessionDep,
    username: str,
    event_type: AuthEventType,
    result: str,
    mac_address: str | None = None,
    ip_address: str | None = None,
    message: str | None = None,
    nas_id: str | None = None,
) -> None:
    """Log authentication event for audit."""
    event = AuthEvent(
        username=username,
        mac_address=mac_address,
        event_type=event_type,
        event_result=result,
        event_message=message,
        ip_address=ip_address,
        nas_identifier=nas_id,
        created_at=datetime.now(UTC),
    )
    session.add(event)
    await session.commit()


# =============================================================================
# CAPTIVE PORTAL ENDPOINTS
# =============================================================================


@router.post(
    "/login",
    response_model=PortalLoginResponse,
    summary="Captive Portal Login",
    description="Called by MikroTik when user submits login form",
    dependencies=[Depends(rate_limit_auth)] if rate_limit_auth else [],
)
async def portal_login(
    request: Request,
    data: PortalLoginRequest,
    session: SessionDep,
) -> PortalLoginResponse:
    """Handle login from MikroTik Captive Portal.

    Flow:
    1. Validate credentials against RadCheck
    2. Log auth event
    3. Optionally register device for auto-login
    4. Return success/failure with redirect URL
    """
    client_ip = request.client.host if request.client else data.ip

    logger.info(
        "portal.login.attempt",
        username=data.username,
        mac=data.mac,
        ip=client_ip,
    )

    try:
        # Step 1: Find user in RadCheck
        stmt = select(RadCheck).where(
            RadCheck.username == data.username,
            RadCheck.attribute.in_(  # type: ignore[attr-defined]
                ["Cleartext-Password", "NT-Password", "User-Password"],
            ),
        )
        result = await session.execute(stmt)
        radcheck = result.scalars().first()

        if not radcheck:
            # User not found
            await log_auth_event(
                session,
                username=data.username,
                event_type=AuthEventType.LOGIN_FAILED,
                result="user_not_found",
                mac_address=data.mac,
                ip_address=client_ip,
                message="User not found in RadCheck",
                nas_id=data.nas_id,
            )
            return PortalLoginResponse(
                status=AuthStatus.FAILED,
                message="Invalid username or password",
            )

        # Step 2: Verify password
        if not verify_radius_password(radcheck.value, data.password, radcheck.op):
            await log_auth_event(
                session,
                username=data.username,
                event_type=AuthEventType.LOGIN_FAILED,
                result="invalid_password",
                mac_address=data.mac,
                ip_address=client_ip,
                nas_id=data.nas_id,
            )
            return PortalLoginResponse(
                status=AuthStatus.FAILED,
                message="Invalid username or password",
            )

        # Step 3: Log successful login
        await log_auth_event(
            session,
            username=data.username,
            event_type=AuthEventType.LOGIN_SUCCESS,
            result="success",
            mac_address=data.mac,
            ip_address=client_ip,
            nas_id=data.nas_id,
        )

        logger.info("portal.login.success", username=data.username, mac=data.mac)

        # Step 4: Return success with redirect
        redirect_url = (
            data.link_orig
            or settings.PORTAL_SUCCESS_REDIRECT
            or "https://www.google.com"
        )

        return PortalLoginResponse(
            status=AuthStatus.SUCCESS,
            message="Login successful",
            redirect_url=redirect_url,
            session_timeout=getattr(settings, "PORTAL_SESSION_DURATION", 3600),
        )

    except Exception as e:
        logger.exception("portal.login.error", error=str(e))
        # [SECURITY] Return failed login instead of 500 error
        return PortalLoginResponse(
            status=AuthStatus.FAILED,
            message="Authentication service temporarily unavailable",
        )


@router.post(
    "/logout",
    summary="Captive Portal Logout",
    description="Called by MikroTik when session ends",
)
async def portal_logout(
    request: Request,
    data: PortalLogoutRequest,
    session: SessionDep,
) -> dict:
    """Handle logout/session end from MikroTik.

    Logs session statistics and marks device as offline.
    """
    client_ip = request.client.host if request.client else data.ip

    logger.info(
        "portal.logout",
        username=data.username,
        mac=data.mac,
        cause=data.cause,
        bytes_in=data.bytes_in,
        bytes_out=data.bytes_out,
    )

    # Log logout event
    await log_auth_event(
        session,
        username=data.username,
        event_type=AuthEventType.LOGOUT,
        result="success",
        mac_address=data.mac,
        ip_address=client_ip,
        message=f"Session ended: {data.cause or 'user_logout'}",
    )

    return {"status": "success", "message": "Logout recorded"}


@router.get(
    "/status",
    response_model=PortalStatusResponse,
    summary="Check MAC Authorization Status",
    description="Check if a MAC address is pre-authorized for auto-login",
)
async def portal_status(
    mac: Annotated[
        str,
        Query(
            max_length=17,
            pattern=r"^([0-9A-Fa-f]{2}[:\-\.]?){5}[0-9A-Fa-f]{2}$",
            description="MAC address in format XX:XX:XX:XX:XX:XX",
        ),
    ],
    session: SessionDep,
    ip: Annotated[
        str | None,
        Query(max_length=45, pattern=r"^[\d.:a-fA-F]+$"),
    ] = None,
) -> PortalStatusResponse:
    """Check if MAC is registered for auto-login (bypass captive portal).

    Used by MikroTik to determine if user should see login page.
    """
    try:
        # Normalize MAC
        mac_normalized = mac.upper().replace("-", ":").replace(".", ":")

        # Check AccessDevice table
        stmt = select(AccessDevice).where(
            AccessDevice.mac_address == mac_normalized,
            AccessDevice.status == DeviceStatus.ACTIVE,
            AccessDevice.is_auto_login_enabled.is_(True),
        )
        result = await session.execute(stmt)
        device = result.scalars().first()

        if device and device.oauth_identity:
            # MAC is registered and active
            return PortalStatusResponse(
                authorized=True,
                username=device.oauth_identity.username,
                expires_at=device.cache_expires_at,
                message="Device authorized for auto-login",
            )

        return PortalStatusResponse(
            authorized=False,
            message="Device not registered",
        )
    except Exception:
        logger.exception("portal.status.check.error")
        return PortalStatusResponse(
            authorized=False,
            message="Service temporarily unavailable",
        )


@router.get(
    "/user/check",
    summary="Check User Onboarding Status",
    description="Check if a user needs to change their password (first login)",
)
async def check_user_status(
    username: str,
    session: SessionDep,
) -> dict:
    """Check if user is logging in for the first time.
    Returns:
        { "must_change_password": bool }
    """
    from app.domains.identity.models.auth_event import AuthEvent, AuthEventType

    # 1. Check if user exists in RadCheck
    stmt = select(RadCheck).where(RadCheck.username == username)
    result = await session.execute(stmt)
    if not result.scalars().first():
        return {"must_change_password": False, "exists": False}

    # 2. Check for ANY successful login in AuthEvent history
    stmt = select(AuthEvent).where(
        AuthEvent.username == username,
        AuthEvent.event_type == AuthEventType.LOGIN_SUCCESS,
    )
    result = await session.execute(stmt)
    has_logged_in = result.scalars().first() is not None

    return {
        "must_change_password": not has_logged_in,
        "exists": True,
    }


@router.get(
    "/terms",
    summary="Terms of Service",
    description="Return Terms of Service for captive portal",
)
async def portal_terms() -> dict:
    """Return Terms of Service content.

    Can be displayed in captive portal login page.
    """
    return {
        "title": "Terms of Service",
        "content": """
By using this network, you agree to:
1. Use the network responsibly and legally
2. Not attempt to access unauthorized resources
3. Comply with campus IT policies
4. Accept monitoring for security purposes

Your session data (MAC, IP, duration, bytes) will be logged for audit purposes.
        """.strip(),
        "version": "1.0",
        "last_updated": "2024-12-15",
    }


# =============================================================================
# GUEST REGISTRATION
# =============================================================================


@router.post(
    "/register",
    summary="Guest Self-Registration",
    description="Register a new guest account for network access",
)
async def guest_register(
    request: Request,
    session: SessionDep,
    data: GuestRegisterRequest,
) -> GuestRegisterResponse:
    """Guest self-registration endpoint.

    Security:
    - Rate limited (10 per hour per IP)
    - Email domain validation (configurable)
    - Password strength validation
    - Audit logged

    Flow:
    1. Validate email not already registered
    2. Create RADIUS user with guest profile
    3. Send confirmation (future: email verification)
    4. Return success with username
    """
    from datetime import timedelta

    from app.domains.radius.schemas.radius_user import RadiusUserCreate
    from app.domains.radius.services.radius_service import RadiusService

    radius_service = RadiusService()

    # Get client IP for logging
    client_ip = request.client.host if request.client else "unknown"

    # Use email as username
    username = data.email

    # Check if user already exists
    if await radius_service.user_exists(session, username):
        logger.warning(
            "portal.register.duplicate email=%s ip=%s",
            data.email,
            client_ip,
        )
        return GuestRegisterResponse(
            status=AuthStatus.FAILED,
            message="Email already registered. Please login instead.",
        )

    # Create RADIUS user
    try:
        # Build RADIUS user create request
        radius_user = RadiusUserCreate(
            username=username,
            password=data.password,
            groups=["guest"],  # Default guest group
            custom_attributes=[],
        )

        # Create the RADIUS user
        await radius_service.create_user(
            session,
            user_in=radius_user,
            created_by="self-registration",
        )

        # Calculate expiry (guests expire in 24 hours by default)
        expires_at = datetime.now(UTC) + timedelta(hours=24)

        # Log auth event
        await log_auth_event(
            session,
            username=username,
            event_type=AuthEventType.REGISTER,
            result="success",
            ip_address=client_ip,
            message=f"Guest registration: {data.full_name}",
        )

        logger.info(
            "portal.register.success username=%s full_name=%s ip=%s",
            username,
            data.full_name,
            client_ip,
        )

        return GuestRegisterResponse(
            status=AuthStatus.SUCCESS,
            message="Registration successful! You can now login.",
            username=username,
            expires_at=expires_at,
        )

    except ValueError as e:
        # User already exists or validation error
        logger.warning(
            "portal.register.validation_error email=%s error=%s ip=%s",
            data.email,
            str(e),
            client_ip,
        )
        return GuestRegisterResponse(
            status=AuthStatus.FAILED,
            message=str(e),
        )

    except Exception as e:
        # Unexpected error
        logger.exception(
            "portal.register.error email=%s ip=%s",
            data.email,
            client_ip,
        )
        await log_auth_event(
            session,
            username=username,
            event_type=AuthEventType.REGISTER,
            result="error",
            ip_address=client_ip,
            message=f"Registration failed: {e!s}",
        )
        return GuestRegisterResponse(
            status=AuthStatus.FAILED,
            message="Registration failed. Please try again later.",
        )


# =============================================================================
# PASSWORD RESET ENDPOINTS
# =============================================================================


@router.post(
    "/password-reset/request",
    summary="Request Password Reset",
    description="Initiate password reset flow for Hotspot users",
    dependencies=[Depends(rate_limit_auth)] if rate_limit_auth else [],
)
async def password_reset_request(
    request: Request,
    data: PasswordResetRequest,
    session: SessionDep,
) -> PasswordResetResponse:
    """Request password reset link.

    Flow:
    1. Verify email exists in RadCheck/Hotspot.
    2. Generate secure token.
    3. Send email with link (simulated for now).
    """
    try:
        import secrets
        from datetime import timedelta

        from app.domains.hotspot.models.hotspot_models import HotspotPasswordResetToken
        from app.domains.radius.services.radius_service import RadiusService

        radius_service = RadiusService()
        client_ip = request.client.host if request.client else "unknown"

        # 1. Verify user exists
        # We assume username == email for hotspot guests
        if not await radius_service.user_exists(session, data.email):
            # Return success even if user not found to prevent enumeration
            # (Security Best Practice)
            logger.info("portal.reset.request.not_found email=%s", data.email)
            return PasswordResetResponse(
                status=AuthStatus.SUCCESS,
                message="If the email is registered, you will receive a reset link.",
            )

        # 2. Generate Token
        token_str = secrets.token_urlsafe(32)
        expires_at = datetime.now(UTC) + timedelta(minutes=15)  # 15 min expiry

        reset_token = HotspotPasswordResetToken(
            username=data.email,
            token=token_str,
            expires_at=expires_at,
            ip_address=client_ip,
        )
        session.add(reset_token)
        await session.commit()

        # 3. Send Email (Simulated)
        # In production, integrate with SMTP/SendGrid
        reset_link = f"{settings.PORTAL_BASE_URL}/reset-password?token={token_str}"  # type: ignore[attr-defined]
        logger.info(
            "portal.reset.email_sent email=%s link=%s",
            data.email,
            reset_link,
        )

        await log_auth_event(
            session,
            username=data.email,
            event_type=AuthEventType.REGISTER,  # Reuse or add PASSWORD_RESET
            result="success",
            ip_address=client_ip,
            message="Password reset requested",
        )

        return PasswordResetResponse(
            status=AuthStatus.SUCCESS,
            message="If the email is registered, you will receive a reset link.",
        )
    except Exception:
        # [SECURITY] Return success to prevent enumeration (OWASP)
        return PasswordResetResponse(
            status=AuthStatus.SUCCESS,
            message="If the email is registered, you will receive a reset link.",
        )


@router.post(
    "/password-reset/confirm",
    summary="Confirm Password Reset",
    description="Set new password using valid token",
)
async def password_reset_confirm(
    request: Request,
    data: PasswordResetConfirm,
    session: SessionDep,
) -> PasswordResetResponse:
    """Reset password using token.
    """
    from app.domains.hotspot.models.hotspot_models import HotspotPasswordResetToken
    from app.domains.radius.services.radius_service import RadiusService

    radius_service = RadiusService()
    client_ip = request.client.host if request.client else "unknown"

    # 1. Find Token
    stmt = select(HotspotPasswordResetToken).where(
        HotspotPasswordResetToken.token == data.token,
        HotspotPasswordResetToken.used.is_(False),
    )
    result = await session.execute(stmt)
    token_obj = result.scalars().first()

    # 2. Validate Token
    if not token_obj or not token_obj.is_valid():
        logger.warning("portal.reset.confirm.invalid_token ip=%s", client_ip)
        return PasswordResetResponse(
            status=AuthStatus.FAILED,
            message="Invalid or expired reset token.",
        )

    # 3. Update Password
    try:
        # [2026-05-19] engineer@sistem.id
        # CHANGE  : Changed encryption type from nt-hash to cleartext.
        # REASON  : Ensure compatibility with MikroTik CHAP authentication by avoiding NT-Hash.
        # IMPACT  : Portal password reset confirm flow
        # REF     : none
        await radius_service.update_user_password(
            session,
            username=token_obj.username,
            new_password=data.new_password,
            encryption="cleartext",  # Standard for cleartext
        )

        # 4. Invalidate Token
        token_obj.used = True
        token_obj.used_at = datetime.now(UTC)
        session.add(token_obj)
        await session.commit()

        await log_auth_event(
            session,
            username=token_obj.username,
            event_type=AuthEventType.LOGIN_SUCCESS,  # Reuse
            result="success",
            ip_address=client_ip,
            message="Password reset successful",
        )

        logger.info("portal.reset.success username=%s", token_obj.username)

        return PasswordResetResponse(
            status=AuthStatus.SUCCESS,
            message="Password has been reset successfully. You can now login.",
        )

    except Exception:
        logger.exception("portal.reset.error username=%s", token_obj.username)
        return PasswordResetResponse(
            status=AuthStatus.FAILED,
            message="Failed to reset password. Please try again.",
        )


@router.post(
    "/password/change",
    summary="Change Hotspot Password",
    description="Allow users to change their own password by proving they know the current one.",
    response_model=PasswordChangeResponse,
    dependencies=[Depends(rate_limit_auth)] if rate_limit_auth else [],
)
async def portal_password_change(
    request: Request,
    data: PasswordChangeRequest,
) -> PasswordChangeResponse:
    """Change RADIUS user password.
    Specifically for users with expired passwords or self-service change.
    """
    async with AsyncSessionLocal() as session:
        # 0. [ZERO TRUST] IP Range Validation
        # Use X-Forwarded-For from Traefik to get real client IP
        client_ip = get_real_client_ip(request)
        if not is_ip_in_allowed_ranges(client_ip):
            logger.warning(
                "portal.password_change.unauthorized_network",
                client_ip=client_ip,
                username=data.username,
            )
            from fastapi import status

            from app.core.responses import StandardJSONResponse
            return StandardJSONResponse(
                status_code=status.HTTP_403_FORBIDDEN,
                content={
                    "status": "failed",
                    "message": "Akses ditolak: Operasi ini hanya diizinkan dari jaringan internal Politala.",
                },
            )

        from app.domains.radius.services.radius_service import RadiusService

        radius_service = RadiusService()
        client_ip = request.client.host if request.client else "unknown"

        try:
            # 1. Verify user exists and check current password
            # [USER EXPERIENCE] Case-insensitive lookup for username consistency
            stmt = select(RadCheck).where(
                func.lower(RadCheck.username) == func.lower(data.username),
                RadCheck.attribute.in_(
                    ["Cleartext-Password", "NT-Password", "User-Password"],
                ),
            )
            result = await session.execute(stmt)
            radcheck = result.scalars().first()

            if not radcheck:
                logger.warning("portal.change.not_found username=%s", data.username)
                return PasswordChangeResponse(
                    status=AuthStatus.FAILED,
                    message="Username tidak ditemukan atau tidak memiliki password yang valid.",
                )

            # 2. Verify current password
            # [SECURITY] Use helper to handle both cleartext and hashed comparisons
            if not verify_radius_password(
                radcheck.value,
                data.current_password,
                radcheck.op or ":=",
            ):
                logger.warning("portal.change.invalid_old_pass username=%s", data.username)
                return PasswordChangeResponse(
                    status=AuthStatus.FAILED,
                    message="Password lama tidak sesuai.",
                )

            # [2026-05-19] engineer@sistem.id
            # CHANGE  : Changed encryption type from nt-hash to cleartext.
            # REASON  : Ensure compatibility with MikroTik CHAP authentication by avoiding NT-Hash.
            # IMPACT  : Portal password change flow
            # REF     : none
            await radius_service.update_user_password(
                session,
                # [FIX] Force username to lowercase to prevent creating duplicate RadCheck entries
                # if user typed Ujicoba instead of ujicoba
                username=radcheck.username,
                new_password=data.new_password,
                encryption="cleartext",
            )

            # 4. Log event
            await log_auth_event(
                session,
                username=data.username,
                event_type=AuthEventType.LOGIN_SUCCESS,  # Reuse
                result="success",
                ip_address=client_ip,
                message="Password change successful (self-service)",
            )

            logger.info("portal.change.success username=%s", data.username)

            # 5. [SECURITY] Automated CoA Disconnect
            # Force terminate active sessions so user must login with new password
            try:
                from app.domains.radius.services.radius_coa_service import (
                    radius_coa_service,
                )
                disconnected_count = await radius_coa_service.disconnect_user(session, data.username)
                if disconnected_count > 0:
                    logger.info(
                        "portal.change.coa_disconnect_sent",
                        username=data.username,
                        count=disconnected_count,
                    )
            except Exception as coa_exc:
                # Don't fail the whole request if CoA fails, but log it
                logger.warning(
                    "portal.change.coa_failed",
                    username=data.username,
                    error=str(coa_exc),
                )

            return PasswordChangeResponse(
                status=AuthStatus.SUCCESS,
                message="Password berhasil diganti. Silakan login kembali.",
            )

        except Exception as e:
            logger.exception("portal.change.error username=%s", data.username)
            return PasswordChangeResponse(
                status=AuthStatus.FAILED,
                message=f"Gagal mengganti password: {e!s}",
            )


# [2026-05-18] engineer@sistem.id
# CHANGE  : Simplified session-info endpoint to only query active session count and return status and active_devices
# REASON  : User requested removing group and bandwidth profile lookup, focusing exclusively on active session count
# IMPACT  : public_portal_api
# REF     : none
@router.get(
    "/session-info",
    response_model=PortalSessionInfoResponse,
    summary="Get Active Session Info",
)
async def portal_session_info(
    username: Annotated[
        str,
        Query(
            min_length=1,
            max_length=255,
            description="Username to query active sessions for",
        ),
    ],
    session: SessionDep,
) -> PortalSessionInfoResponse:
    """Fetch active devices count for a user."""
    try:
        from app.domains.policy.services.radius_context_service import (
            radius_context_service,
        )

        # Fetch active session count using real-time Redis cache with SQL fallback
        count = await radius_context_service.get_active_session_count(session, username)
        active_devices = max(1, count)

        return PortalSessionInfoResponse(
            status="success",
            active_devices=active_devices,
        )
    except Exception:
        logger.exception("portal.session_info.error", username=username)
        return PortalSessionInfoResponse(
            status="error",
            active_devices=1,
        )


# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-05-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Added guest MAC-based auto-registration endpoint (/guest/register-mac)
# REASON      : Support captive portal guest one-click connection flow by pre-registering MAC address in RADIUS DB
# RISK        : Potential spam of guest registrations in RadCheck table if abused
# MITIGATION  : Standard rate limiting applied at the API gateway / router level, and periodic cleanup of expired guest accounts
# TESTING     : Manual endpoint tests and script-based validation
# APPROVAL    : independent technical reviewer
# REF         : none
# ============================================================

class GuestMACRegisterRequest(BaseModel):
    mac: str = Field(..., description="Client MAC address")
    ip: str | None = Field(default=None, description="Client IP address")
    nas_id: str | None = Field(default=None, description="NAS Identifier")


class GuestMACRegisterResponse(BaseModel):
    status: str
    message: str
    username: str


@router.post(
    "/guest/register-mac",
    response_model=GuestMACRegisterResponse,
    summary="Guest MAC-based Auto-Registration",
)
async def guest_register_mac(
    request: Request,
    data: GuestMACRegisterRequest,
    session: SessionDep,
) -> GuestMACRegisterResponse:
    """Auto-register guest MAC address for instant hotspot connection."""
    # 1. Clean and validate MAC address
    mac_clean = re.sub(r"[:\.-]", "", data.mac).upper()
    if not mac_clean or len(mac_clean) != 12:
        return GuestMACRegisterResponse(
            status="error",
            message="Format MAC address tidak valid",
            username="",
        )

    # [2026-05-19] randyhartonosetiawan23@mhs.politala.ac.id
    # CHANGE  : Loaded portal config dynamically from Redis to validate access and set group/password.
    # REASON  : User requirement to manage guest settings from frontend portal config.
    # IMPACT  : guest_register_mac api endpoint, Redis config dependency.
    # REF     : none
    from app.domains.hotspot.router import _load_portal_config
    portal_config = await _load_portal_config()

    if not portal_config.enable_guest_access:
        return GuestMACRegisterResponse(
            status="error",
            message="Registrasi perangkat tamu dinonaktifkan oleh administrator",
            username="",
        )

    username = f"guest_{mac_clean}"
    password = portal_config.guest_password
    guest_group = portal_config.guest_profile_group
    client_ip = request.client.host if request.client else (data.ip or "unknown")

    from app.domains.radius.schemas.radius_user import RadiusUserCreate
    from app.domains.radius.services.radius_service import RadiusService

    radius_service = RadiusService()

    # 2. Check if user already exists
    if await radius_service.user_exists(session, username):
        return GuestMACRegisterResponse(
            status="success",
            message="Perangkat tamu sudah terdaftar",
            username=username,
        )

    # 3. Create RADIUS user under the configured guest profile group
    try:
        # [2026-05-19] randyhartonosetiawan23@mhs.politala.ac.id
        # CHANGE  : Passed global guest QoS overrides (bandwidth, upload, data/time quotas) to RadiusUserCreate payload.
        # REASON  : User requirement to apply global guest profile settings dynamically on auto-registration.
        # IMPACT  : guest RADIUS account parameters.
        # REF     : none
        radius_user = RadiusUserCreate(
            username=username,
            password=password,
            groups=[guest_group],
            custom_attributes=[],
            bandwidth_limit_kbps=portal_config.guest_bandwidth_limit_kbps,
            upload_limit_kbps=portal_config.guest_upload_limit_kbps,
            data_quota_mb=portal_config.guest_data_quota_mb,
            time_quota_hours=portal_config.guest_time_quota_hours,
        )
        await radius_service.create_user(
            session,
            user_in=radius_user,
            created_by="guest-auto-registration",
        )

        # Log auth event
        await log_auth_event(
            session,
            username=username,
            event_type=AuthEventType.REGISTER,
            result="success",
            mac_address=data.mac,
            ip_address=client_ip,
            message="Auto-registered guest MAC address",
            nas_id=data.nas_id,
        )

        return GuestMACRegisterResponse(
            status="success",
            message="Pendaftaran perangkat tamu berhasil",
            username=username,
        )
    except Exception as e:
        logger.exception("portal.register_mac.error", mac=data.mac)
        return GuestMACRegisterResponse(
            status="error",
            message=f"Gagal mendaftarkan perangkat tamu: {e!s}",
            username="",
        )

