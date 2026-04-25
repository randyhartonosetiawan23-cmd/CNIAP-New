from datetime import UTC, datetime, timedelta
from typing import Annotated, Any

from fastapi import APIRouter, Body, HTTPException, Request, status
from structlog import get_logger

from app.api import deps
from app.core.config import settings
from app.core.rate_limit import get_rate_limit_dependencies
from app.core.responses import StandardJSONResponse
from app.domains.identity.models.user_model import AdminUser
from app.domains.identity.schemas.login_schema import LoginRequest, MFAResponse
from app.domains.identity.schemas.token_schema import Token
from app.domains.identity.schemas.user_schema import UserPublic
from app.domains.identity.services.auth_service import auth_service
from app.domains.identity.services.session_service import session_service
from app.security import manager as security

logger = get_logger("api.auth")
router = APIRouter()

# [SECURITY] Login rate limiting - strict in production for brute-force protection
_login_dependencies = get_rate_limit_dependencies("auth")


@router.post(
    "/login/access-token",
    dependencies=_login_dependencies,
    response_model=Token | MFAResponse,
)
async def login_access_token(
    session: deps.SessionDep,
    login_data: Annotated[LoginRequest, Body()],
    request: Request,
) -> Any:
    """
    [SECURITY] Enhanced Login Endpoint (JSON Support + 2FA).

    Flow:
    1. Validate Credentials (Username/Password)
    2. Check Account Status (Lockout, Active)
    3. MFA Logic:
       - If MFA Enabled AND No OTP -> Return 200 { mfa_required: true }
       - If MFA Enabled AND OTP Provided -> Validate OTP
    4. Issue JWT Token
    """
    import pyotp  # Import locally to ensure availability

    from app.domains.identity.services.account_security_service import account_security
    from app.security.manager import verify_password

    # Get client IP for audit logging
    client_ip = request.client.host if request.client else "unknown"

    # [LOCKOUT] Check if account is locked BEFORE password verification
    if account_security.is_locked(login_data.username):
        remaining = account_security.get_lockout_remaining(login_data.username)
        raise HTTPException(
            status_code=status.HTTP_423_LOCKED,
            detail=(
                f"Account locked due to too many failed attempts. "
                f"Try again in {remaining} seconds."
            ),
        )

    # [OPTIMIZED] Direct index-only lookup based on format
    from sqlmodel import select

    if "@" in login_data.username:
        stmt = select(AdminUser).where(AdminUser.email == login_data.username)
    else:
        stmt = select(AdminUser).where(AdminUser.username == login_data.username)
    result = await session.execute(stmt)
    user = result.scalar_one_or_none()

    # User not found or no password set
    if not user or not user.hashed_password:
        # [PERF] Increment Redis rate limit counter
        await auth_service.increment_rate_limit(login_data.username, client_ip)
        # Record failed attempt even for non-existent users (prevent enumeration)
        await account_security.record_failed_attempt(
            session,
            login_data.username,
            client_ip,
            "user_not_found",
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials",
        )

    # [LOCKOUT] Verify password and record attempt
    if not verify_password(login_data.password, user.hashed_password):
        # [PERF] Increment Redis rate limit counter
        await auth_service.increment_rate_limit(login_data.username, client_ip)
        result = await account_security.record_failed_attempt(
            session,
            login_data.username,
            client_ip,
            "invalid_credentials",
        )
        # Also update user model for persistence (optional dual-layer)
        user.register_login_failure()
        await session.commit()

        if result.get("locked"):
            lockout_secs = result.get("lockout_seconds", 900)
            raise HTTPException(
                status_code=status.HTTP_423_LOCKED,
                detail=(
                    f"Account locked due to too many failed attempts. "
                    f"Try again in {lockout_secs} seconds."
                ),
            )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials",
        )

    # Check if user is active
    if not user.is_active:
        logger.warning("auth.login.inactive_user", username=user.username, ip=client_ip)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Inactive user",
        )

    # Check if user can login (not deleted, not locked at model level)
    if not user.can_login():
        logger.warning("auth.login.account_disabled", username=user.username, ip=client_ip)
        raise HTTPException(
            status_code=status.HTTP_423_LOCKED,
            detail="Account is locked or disabled",
        )

    # ==========================================================================
    # MFA / 2FA Logic
    # ==========================================================================

    if user.mfa_enabled:
        # Scenario A: MFA Required but OTP missing -> Return Challenge
        if not login_data.otp_code:
            # We don't issue a token yet, just tell frontend to prompt for OTP
            return MFAResponse(mfa_required=True, mfa_type="totp")

        # Scenario B: OTP Provided -> Validate
        # [SECURITY] Validate TOTP
        if not user.mfa_secret:
            # mfa_enabled=True but secret missing — data integrity issue.
            # Deny login to prevent silent MFA bypass. Admin must re-enroll user.
            logger.critical("auth.mfa.config_error_missing_secret", user_id=user.id)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="MFA configuration error. Please contact support to re-enroll.",
            )
        totp = pyotp.TOTP(user.mfa_secret)
        if not totp.verify(login_data.otp_code, valid_window=1):  # Allow 30s drift
            # OTP Failed
            await account_security.record_failed_attempt(
                session,
                login_data.username,
                client_ip,
                "invalid_mfa",
            )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authentication code",
            )

    # ==========================================================================
    # Success Path
    # ==========================================================================

    # [SECURITY] Check Password Expiry (Rotation Policy)
    # Check both flags for backward compatibility
    if user.must_rotate_password or user.require_password_change:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "Password expired (Forced). "
                "Please reset using /auth/password/reset-expired"
            ),
        )

    if settings.PASSWORD_ROTATION_ENABLED and user.password_changed_at:
        expiry_date = user.password_changed_at + timedelta(
            days=settings.PASSWORD_ROTATION_DAYS,
        )
        if datetime.now(UTC) > expiry_date:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    "Password expired (Time-based). "
                    "Please reset using /auth/password/reset-expired"
                ),
            )

    if not user.public_id:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="User public_id is missing",
        )

    # [LOCKOUT] Record successful login - resets counter
    await account_security.record_successful_login(
        session,
        login_data.username,
        client_ip,
    )
    # [PERF] Reset Redis rate limit and mark IP as trusted
    await auth_service.reset_rate_limit(login_data.username, client_ip)
    user.register_login_success(ip=client_ip)
    await session.commit()

    # Create server-side session
    user_agent = request.headers.get("user-agent")

    # If we reached here, MFA is verified (either not required or passed)
    is_mfa_verified = user.mfa_enabled

    admin_session = await session_service.create_session(
        session,
        user=user,
        ip_address=client_ip,
        user_agent=user_agent,
        mfa_verified=is_mfa_verified,
    )

    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)

    return Token(
        access_token=security.create_access_token(
            user.public_id,
            expires_delta=access_token_expires,
            jti=admin_session.token_id,  # Use session token_id as JWT jti
        ),
        token_type="bearer",  # nosec B106
    )


@router.post("/login/test-token")
async def test_token(current_user: deps.CurrentUserDep) -> Any:
    """
    Test access token.
    """
    perms = current_user.role_obj.permissions if current_user.role_obj else []
    user_data = UserPublic.model_validate(current_user).model_dump(mode="json")
    user_data["permissions"] = perms
    return StandardJSONResponse(content=user_data)


@router.get("/login/me")
async def read_users_me(current_user: deps.CurrentUserDep) -> Any:
    """
    Get current user.
    """
    perms = current_user.role_obj.permissions if current_user.role_obj else []
    user_data = UserPublic.model_validate(current_user).model_dump(mode="json")
    user_data["permissions"] = perms
    return StandardJSONResponse(content=user_data)
