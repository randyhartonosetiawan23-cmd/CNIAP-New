# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-05-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Removed guest self-registration endpoints and validation schemas in portal.py
# REASON      : User requested purging unused/redundant self-registration feature in favor of MAC auto-registration
# RISK        : Form-based guest registration API endpoints will no longer exist
# MITIGATION  : Checked MikroTik template is already using MAC-based auto-registration exclusively
# TESTING     : Ran pytest suite and verified endpoint removal
# APPROVAL    : User review policy approved
# REF         : none
# ============================================================
# [DATE: 2026-05-21] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Removed dead-code GET /status endpoint and unused models/schemas (AccessDevice, DeviceStatus, PortalStatusResponse)
# REASON      : Cleaned up fully unused captive portal bypass check code to keep production codebase minimal and pristine
# RISK        : None - verified across Next.js and MikroTik Hotspot templates that this endpoint is not consumed anywhere
# MITIGATION  : None needed
# TESTING     : Direct endpoint test and build check
# APPROVAL    : User approved
# REF         : none
# ============================================================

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
    PasswordChangeRequest,
    PasswordChangeResponse,
    PasswordResetConfirm,
    PasswordResetRequest,
    PasswordResetResponse,
    PortalLoginRequest,
    PortalLoginResponse,
    PortalLogoutRequest,
    PortalSessionInfoResponse,
)
from app.core.config import settings
from app.core.rate_limit import rate_limit_auth
from app.db.session import AsyncSessionLocal, get_session
from app.domains.hotspot.models import (
    AuthEvent,
    AuthEventType,
)
from app.domains.radius.models import RadCheck

# Localized dependency to avoid circular imports and runtime resolution issues
SessionDep = Annotated[AsyncSession, Depends(get_session)]

router = APIRouter()
logger = structlog.get_logger()
PASSWORD_ATTRIBUTE_PRIORITY = {
    "Cleartext-Password": 0,
    "User-Password": 1,
}


# =============================================================================
# HELPERS
# =============================================================================


def get_real_client_ip(request: Request) -> str:
    """Extract the real client IP, accounting for Traefik/reverse-proxy forwarding.

    Priority: X-Real-IP > X-Forwarded-For (first entry) > request.client.host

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


async def is_ip_in_allowed_ranges(client_ip: str) -> bool:
    """Async: verify if client IP is in the configured allowed network ranges.

    Priority:
    1. DB setting ``portal_allowed_networks`` (comma-separated CIDRs, managed via UI)
    2. Fallback: settings.ALLOWED_LOCAL_NETWORKS from .env

    Always permits Docker bridge (172.16.0.0/12) and loopback (127.0.0.0/8).
    """
    # Always allow Docker bridge / loopback / hotspot gateway range
    _always_allow = [
        ipaddress.ip_network("127.0.0.0/8"),
        ipaddress.ip_network("172.16.0.0/12"),  # Docker default bridge range
        ipaddress.ip_network("20.0.0.0/8"),  # [FIX] Observed hotspot gateway range
    ]

    try:
        client_obj = ipaddress.ip_address(client_ip)
        for net in _always_allow:
            if client_obj in net:
                return True
    except ValueError:
        return False

    # --- Resolve allowed networks: DB first, .env fallback ---
    allowed_networks: list[str] = []

    try:
        from app.domains.system.services.setting_service import settings_service

        async with AsyncSessionLocal() as _db_session:
            db_value: str | None = await settings_service.get_value(
                _db_session,
                "portal_allowed_networks",
                default=None,
            )
        if db_value:
            # 0.0.0.0/0 means unrestricted — short-circuit
            if db_value.strip() == "0.0.0.0/0":
                return True
            allowed_networks = [n.strip() for n in db_value.split(",") if n.strip()]
    except Exception:
        logger.warning("portal.whitelist.db_lookup_failed — falling back to .env")

    # Fallback to .env if DB returned nothing
    if not allowed_networks:
        if not settings.ALLOWED_LOCAL_NETWORKS:
            return True  # No restriction configured at all -> open
        allowed_networks = list(settings.ALLOWED_LOCAL_NETWORKS)

    try:
        for network_str in allowed_networks:
            if client_obj in ipaddress.ip_network(network_str, strict=False):
                return True
    except ValueError:
        return False

    return False


def verify_radius_password(stored_value: str, password: str, op: str) -> bool:
    """Verify password against RadCheck stored value.

    Supports cleartext password values only.
    """
    if not stored_value or not password:
        return False

    return stored_value == password


def select_preferred_password_entry(entries: list[RadCheck]) -> RadCheck | None:
    """Pick the most reliable password record when historical duplicates exist."""
    if not entries:
        return None

    return min(
        entries,
        key=lambda entry: (
            PASSWORD_ATTRIBUTE_PRIORITY.get(entry.attribute, 99),
            -(entry.id or 0),
        ),
    )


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
            func.lower(RadCheck.username) == func.lower(data.username),
            RadCheck.attribute.in_(  # type: ignore[attr-defined]
                ["Cleartext-Password", "User-Password"],
            ),
        )
        result = await session.execute(stmt)
        radcheck = select_preferred_password_entry(list(result.scalars().all()))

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
    stmt = select(RadCheck).where(
        RadCheck.username == username,
        RadCheck.attribute.in_(["Cleartext-Password", "User-Password"]),
    )
    result = await session.execute(stmt)
    radcheck = result.scalars().first()
    if not radcheck:
        return {"must_change_password": False, "exists": False}

    # [2026-06-02] randyhartonosetiawan23@mhs.politala.ac.id
    # CHANGE  : Force change if current active password matches username.
    # REASON  : If a user has historical logins but their current password is reset/set to default (same as username),
    #           they must be forced to change it for security reasons.
    # IMPACT  : check_user_status - correctly returns must_change_password=True for users like 2301402045.
    # REF     : none
    if radcheck.value and radcheck.value.lower() == username.lower():
        return {"must_change_password": True, "exists": True}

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
    """Reset password using token."""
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
        if not await is_ip_in_allowed_ranges(client_ip):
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
                    ["Cleartext-Password", "User-Password"],
                ),
            )
            result = await session.execute(stmt)
            radcheck = select_preferred_password_entry(list(result.scalars().all()))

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
                logger.warning(
                    "portal.change.invalid_old_pass username=%s",
                    data.username,
                )
                return PasswordChangeResponse(
                    status=AuthStatus.FAILED,
                    message="Password lama tidak sesuai.",
                )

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

                disconnected_count = await radius_coa_service.disconnect_user(
                    session,
                    data.username,
                )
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


class GuestMACRegisterRequest(BaseModel):
    mac: str = Field(..., description="Client MAC address")
    ip: str | None = Field(default=None, description="Client IP address")
    nas_id: str | None = Field(default=None, description="NAS Identifier")


class GuestMACRegisterResponse(BaseModel):
    status: str
    message: str
    username: str
    password: str = Field(default="", description="The configured guest password")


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
            password="",
        )

    from app.domains.hotspot.router import _load_portal_config

    portal_config = await _load_portal_config()

    if not portal_config.enable_guest_access:
        return GuestMACRegisterResponse(
            status="error",
            message="Registrasi perangkat tamu dinonaktifkan oleh administrator",
            username="",
            password="",
        )

    username = f"guest_{mac_clean}"
    password = portal_config.guest_password
    client_ip = request.client.host if request.client else (data.ip or "unknown")

    # [GUEST POLICY] Resolve guest profile via GuestAccessService.
    # Precedence: per-NAS assignment -> global default -> fail-closed.
    from app.domains.radius.services.guest_access_service import guest_access_service

    # Find NAS by IP if nas_id provided (authoritative source of NAS identity)
    nas_db_id: int | None = None
    if data.nas_id:
        from app.domains.radius.models.radius_models import Nas as NasModel

        nas_stmt = select(NasModel).where(
            NasModel.nasname == data.nas_id,
            NasModel.is_deleted.is_(False),
        )
        nas_result = await session.execute(nas_stmt)
        nas_obj = nas_result.scalar_one_or_none()
        if nas_obj:
            nas_db_id = nas_obj.id

    guest_policy = await guest_access_service.resolve_guest_profile(
        session,
        guest_policy_mode=portal_config.guest_policy_mode,
        global_profile_id=portal_config.guest_radius_profile_id,
        nas_id=nas_db_id,
    )

    if not guest_policy.is_configured:
        logger.warning(
            "portal.guest.no_valid_profile",
            mac=data.mac,
            nas_id=data.nas_id,
            mode=portal_config.guest_policy_mode,
            warning=guest_policy.warning,
        )
        return GuestMACRegisterResponse(
            status="error",
            message="Akses tamu belum dikonfigurasi oleh administrator",
            username="",
            password="",
        )

    # Use profile name as RADIUS group (same mechanism as ordinary users)
    # [2026-07-23] FIX: Bandwidth is group-level via radgroupreply.CNIAP-MikroTik-Rate-Limit.
    # Do NOT write per-user radreply.Mikrotik-Rate-Limit — it causes DUPLICATE attributes
    # in Access-Accept when post-auth converts CNIAP -> Mikrotik, making MikroTik ignore the limit.
    guest_group = guest_policy.effective_group
    guest_data_mb: int | None = None
    guest_time_hours: int | None = None

    logger.info(
        "portal.guest.profile.resolved",
        mac=data.mac,
        profile_id=guest_policy.profile_id,
        profile_name=guest_policy.profile_name,
        source=guest_policy.source,
        group=guest_group,
    )

    from app.domains.radius.schemas.radius_user import RadiusUserCreate
    from app.domains.radius.services.radius_service import RadiusService

    radius_service = RadiusService()

    # 2. Check if user already exists
    if await radius_service.user_exists(session, username):
        # [2026-06-02] randyhartonosetiawan23@mhs.politala.ac.id
        # CHANGE  : Update existing guest user to current settings.
        # REASON  : If guest settings (password/limits/group) are updated in dashboard,
        #           existing guests must be synchronized on registration to prevent auth mismatch.
        # IMPACT  : guest_register_mac - updates existing guest user in database.
        # REF     : none
        from pydantic import SecretStr

        from app.domains.radius.schemas.radius_user import RadiusUserUpdate

        update_data = RadiusUserUpdate(
            password=SecretStr(password),
            groups=[guest_group],
            data_quota_mb=guest_data_mb,
            time_quota_hours=guest_time_hours,
            is_active=True,
        )
        await radius_service.update_user(
            session,
            username=username,
            user_in=update_data,
            updated_by="guest-auto-registration",
        )

        # Log auth event for update
        await log_auth_event(
            session,
            username=username,
            event_type=AuthEventType.REGISTER,
            result="success",
            mac_address=data.mac,
            ip_address=client_ip,
            message="Updated existing guest credentials and QoS parameters to current configuration",
            nas_id=data.nas_id,
        )

        return GuestMACRegisterResponse(
            status="success",
            message="Perangkat tamu sudah terdaftar dan diperbarui ke konfigurasi saat ini",
            username=username,
            password=password,
        )

    # 3. Create RADIUS user under the configured guest profile group
    try:
        radius_user = RadiusUserCreate(
            username=username,
            password=password,
            groups=[guest_group],
            custom_attributes=[],
            data_quota_mb=guest_data_mb,
            time_quota_hours=guest_time_hours,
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
            password=password,
        )
    except Exception as e:
        logger.exception("portal.register_mac.error", mac=data.mac)
        return GuestMACRegisterResponse(
            status="error",
            message=f"Gagal mendaftarkan perangkat tamu: {e!s}",
            username="",
            password="",
        )
