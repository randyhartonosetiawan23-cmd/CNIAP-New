"""Identity Domain API Endpoints (Vertical Slice).
Replaces app/api/v1/endpoints/auth.py.
"""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlmodel import select

from app.api import deps
from app.core.config import settings
from app.core.rate_limit import get_rate_limit_dependencies
from app.domains.identity.models.session_model import AdminSession
from app.domains.identity.models.user_model import AdminUser
from app.domains.identity.schemas.auth_flow_schema import (
    LoginRequest,
    LoginResponse,
    MFARequiredResponse,
    PasswordChangeRequest,
    PasswordResetExpiredRequest,
)
from app.domains.identity.schemas.mfa_schema import (
    MFADisableRequest,
    MFAEnableRequest,
    MFARecoveryCodesResponse,
    MFASetupResponse,
)
from app.domains.identity.services.auth_service import auth_service
from app.domains.identity.services.auth_utils import get_client_ip
from app.domains.identity.services.mfa_service import mfa_service
from app.domains.identity.services.session_service import session_service
from app.domains.identity.services.user_service import user_service
from app.security import manager as security

router = APIRouter()


# ==============================================================================
# DEPENDENCIES (Strict Typing)
# ==============================================================================
SessionDep = Annotated[deps.SessionDep, "DbSession"]
CurrentUser = Annotated[AdminUser, Depends(deps.get_current_active_superuser)]
# Use standard CurrentUserDep which resolves to get_current_user
CurrentUserGeneral = deps.CurrentUserDep


# ==============================================================================
# AUTHENTICATION ENDPOINTS
# ==============================================================================


@router.post(
    "/login",
    response_model=LoginResponse | MFARequiredResponse,
    dependencies=get_rate_limit_dependencies("auth"),
)
@router.post(
    "/login/",
    response_model=LoginResponse | MFARequiredResponse,
    dependencies=get_rate_limit_dependencies("auth"),
    include_in_schema=False,
)
async def login(
    request: Request,
    login_data: LoginRequest,
    session: deps.SessionDep,
) -> LoginResponse | MFARequiredResponse:
    """Login endpoint (Vertical Slice).
    Delegates complex logic to AuthService.authenticate_user.
    """
    ip_address = get_client_ip(request)

    # Delegate to Service
    user = await auth_service.authenticate_user(
        session,
        username=login_data.username,
        password=login_data.password.get_secret_value(),
        ip_address=ip_address,
    )

    # MFA Check (if enabled but code missing)
    if user.mfa_enabled and not login_data.otp_code:
        import uuid

        # Pre-auth challenge token — uniquely identifies this MFA challenge window.
        # NOT a full session token; expires server-side after MFA is verified.
        mfa_challenge_token = f"mfa-challenge-{uuid.uuid4()}"
        return MFARequiredResponse(
            mfa_required=True,
            mfa_type="totp",
            session_token=mfa_challenge_token,  # nosec B106
            expires_at=auth_service.utcnow(),
        )

    # Verify MFA Code if provided
    mfa_verified = False
    if user.mfa_enabled and login_data.otp_code:
        # Verify provider
        import pyotp

        if not user.mfa_secret:
            raise HTTPException(status_code=400, detail="MFA config error")
        totp = pyotp.TOTP(user.mfa_secret)
        if not totp.verify(login_data.otp_code, valid_window=1):
            raise HTTPException(status_code=401, detail="Invalid MFA code")
        mfa_verified = True

    # Create Session & Token
    user_agent = request.headers.get("User-Agent")
    admin_session = await session_service.create_session(
        session,
        user=user,
        ip_address=ip_address,
        user_agent=user_agent,
        mfa_verified=mfa_verified,
    )

    # Generate JWT
    from datetime import timedelta

    access_token = security.create_access_token(
        user.public_id,
        expires_delta=timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
        extra_claims={"ver": user.token_version},
        jti=admin_session.token_id,
    )

    return LoginResponse(
        access_token=access_token,
        user=user,
        token_type="bearer",  # nosec B106
        session_id=str(admin_session.id),
    )


@router.get("/me")
async def get_current_user_profile(
    current_user: CurrentUserGeneral,
) -> LoginResponse:
    """Get current user profile."""
    return LoginResponse(access_token="", user=current_user, token_type="bearer")  # nosec B106


@router.post("/logout")
async def logout(
    request: Request,
    current_user: CurrentUserGeneral,
    session: deps.SessionDep,
) -> dict[str, Any]:
    """Logout current user."""
    ip_address = get_client_ip(request)

    # Invalidate tokens
    current_user.token_version = (current_user.token_version or 0) + 1
    session.add(current_user)

    # Audit
    await auth_service.log_audit(
        session,
        user_id=current_user.id,
        username=current_user.username,
        action="USER_LOGOUT",
        entity_type="session",
        ip_address=ip_address,
        success=True,
    )

    await session.commit()
    return {"success": True, "message": "Logged out"}


@router.post("/logout-all")
async def logout_all_sessions(
    request: Request,
    current_user: CurrentUserGeneral,
    session: deps.SessionDep,
) -> dict[str, Any]:
    """Logout from all devices."""
    ip_address = get_client_ip(request)

    # Invalidate all tokens
    current_user.token_version = (current_user.token_version or 0) + 1
    session.add(current_user)

    # Audit
    await auth_service.log_audit(
        session,
        user_id=current_user.id,
        username=current_user.username,
        action="USER_LOGOUT_ALL",
        entity_type="session",
        ip_address=ip_address,
        success=True,
        severity="warning",
    )

    await session.commit()
    return {"success": True, "message": "Logged out from all devices"}


@router.post("/verify-password")
async def verify_password_check(
    request: Request,
    current_user: CurrentUserGeneral,
    session: deps.SessionDep,
    body: PasswordChangeRequest,  # Reuse schema solely for 'current_password' field
) -> dict[str, Any]:
    """Verify password for Sudo Mode / Sensitive Actions.
    Does NOT issue new tokens.
    """
    ip_address = get_client_ip(request)
    password = body.current_password.get_secret_value()

    if not security.verify_password(password, current_user.hashed_password):
        await auth_service.log_audit(
            session,
            user_id=current_user.id,
            username=current_user.username,
            action="SUDO_VERIFY_FAILED",
            ip_address=ip_address,
            success=False,
            severity="warning",
        )
        raise HTTPException(status_code=401, detail="Invalid password")

    await auth_service.log_audit(
        session,
        user_id=current_user.id,
        username=current_user.username,
        action="SUDO_VERIFY_SUCCESS",
        ip_address=ip_address,
        success=True,
    )
    return {"success": True}


# ==============================================================================
# SESSION MANAGEMENT
# ==============================================================================


@router.get("/sessions")
async def list_my_sessions(
    current_user: CurrentUserGeneral,
    session: deps.SessionDep,
) -> dict[str, Any]:
    """List all active sessions."""
    stmt = (
        select(AdminSession)
        .where(AdminSession.user_id == current_user.id)
        .where(AdminSession.is_active)
        .order_by(AdminSession.last_activity_at.desc())  # type: ignore[attr-defined]
    )
    result = await session.execute(stmt)
    sessions = result.scalars().all()

    return {
        "sessions": [
            {
                "id": s.id,
                "token_id": s.token_id[:8] + "***",
                "ip_address": s.ip_address,
                "device_name": getattr(s, "device_name", None),
                "created_at": s.created_at.isoformat() if s.created_at else None,
                "last_activity_at": (
                    s.last_activity_at.isoformat() if s.last_activity_at else None
                ),
                "is_active": s.is_active,
            }
            for s in sessions
        ],
        "total": len(sessions),
    }


@router.delete("/sessions/{session_id}")
async def revoke_session(
    session_id: int,
    request: Request,
    current_user: CurrentUserGeneral,
    session: deps.SessionDep,
) -> dict[str, Any]:
    """Revoke specific session."""
    stmt = select(AdminSession).where(AdminSession.id == session_id)
    result = await session.execute(stmt)
    admin_session = result.scalars().first()

    if not admin_session:
        raise HTTPException(status_code=404, detail="Session not found")

    if admin_session.user_id != current_user.id and not current_user.is_superuser:
        raise HTTPException(
            status_code=403,
            detail="Cannot revoke another user's session",
        )

    admin_session.is_active = False
    admin_session.revoked_reason = "user_revoke"
    session.add(admin_session)

    await auth_service.log_audit(
        session,
        user_id=current_user.id,
        username=current_user.username,
        action="SESSION_REVOKE",
        entity_type="session",
        entity_id=str(session_id),
        ip_address=get_client_ip(request),
        success=True,
    )

    await session.commit()
    return {"success": True, "message": "Session revoked"}


# ==============================================================================
# PASSWORD MANAGEMENT
# ==============================================================================


@router.post("/password/change")
async def change_password(
    request: Request,
    current_user: CurrentUserGeneral,
    session: deps.SessionDep,
    body: PasswordChangeRequest,
) -> dict[str, Any]:
    """Change password."""
    current_password = body.current_password.get_secret_value()
    new_password = body.new_password.get_secret_value()
    ip_address = get_client_ip(request)

    if not security.verify_password(current_password, current_user.hashed_password):
        await auth_service.log_audit(
            session,
            user_id=current_user.id,
            username=current_user.username,
            action="PASSWORD_CHANGE_FAILED",
            ip_address=ip_address,
            success=False,
            severity="warning",
        )
        raise HTTPException(status_code=401, detail="Current password is incorrect")

    if len(new_password) < 12:
        raise HTTPException(
            status_code=400,
            detail="Password must be at least 12 characters",
        )

    # Update
    current_user.hashed_password = security.get_password_hash(new_password)
    current_user.token_version = (current_user.token_version or 0) + 1
    current_user.mark_password_changed()
    session.add(current_user)

    await auth_service.log_audit(
        session,
        user_id=current_user.id,
        username=current_user.username,
        action="PASSWORD_CHANGE",
        ip_address=ip_address,
        success=True,
    )
    await session.commit()

    # [UX] Issue new token so user isn't logged out
    # Create NEW Session
    admin_session = await session_service.create_session(
        session,
        user=current_user,
        ip_address=ip_address,
        user_agent=request.headers.get("User-Agent"),
        mfa_verified=True,  # Inherit trust from current active session
    )

    # Generate JWT
    from datetime import timedelta

    access_token = security.create_access_token(
        current_user.public_id,
        expires_delta=timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
        extra_claims={"ver": current_user.token_version},
        jti=admin_session.token_id,
    )

    return {
        "success": True,
        "message": "Password changed successfully",
        "access_token": access_token,
        "token_type": "bearer",
    }


@router.post("/change-password")
async def change_password_alias(
    request: Request,
    current_user: CurrentUserGeneral,
    session: deps.SessionDep,
    body: PasswordChangeRequest,
) -> dict[str, Any]:
    """[ALIAS] Change password."""
    return await change_password(request, current_user, session, body)


@router.post("/password/reset-expired")
async def reset_expired_password(
    request: Request,
    session: deps.SessionDep,
    body: PasswordResetExpiredRequest,
) -> dict[str, Any]:
    """Reset Expired Password."""
    username = body.username
    current_password = body.current_password.get_secret_value()
    new_password = body.new_password.get_secret_value()
    ip_address = get_client_ip(request)

    # Lookup
    user = await user_service.get_by_email(
        session,
        username,
    ) or await user_service.get_by_username(session, username)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")

    # Verify
    if not security.verify_password(current_password, user.hashed_password):
        await auth_service.log_audit(
            session,
            user_id=user.id,
            username=username,
            action="PASSWORD_RESET_FAILED",
            ip_address=ip_address,
            success=False,
            severity="warning",
        )
        raise HTTPException(status_code=401, detail="Invalid credentials")

    # Validate
    if len(new_password) < 12:
        raise HTTPException(
            status_code=400,
            detail="Password must be at least 12 characters",
        )

    if security.verify_password(new_password, user.hashed_password):
        raise HTTPException(
            status_code=400,
            detail="New password cannot be the same as old",
        )

    # Update
    user.hashed_password = security.get_password_hash(new_password)
    user.token_version = (user.token_version or 0) + 1
    user.mark_password_changed()
    # [COMPAT] Clear deprecated flag too
    user.require_password_change = False
    session.add(user)

    await auth_service.log_audit(
        session,
        user_id=user.id,
        username=username,
        action="PASSWORD_RESET_EXPIRED",
        ip_address=ip_address,
        success=True,
    )
    await session.commit()

    return {"success": True, "message": "Password reset successfully"}


# ==============================================================================
# MFA MANAGEMENT (Self-Service)
# ==============================================================================


@router.post("/mfa/setup")
async def mfa_setup(
    request: Request,
    current_user: CurrentUserGeneral,
    session: deps.SessionDep,
) -> MFASetupResponse:
    """Start MFA Setup.
    Generates a TEMPORARY secret (not saved yet) and returns QR URI.
    User must scan and verify to enable.
    """
    secret = mfa_service.generate_secret()
    uri = mfa_service.get_provisioning_uri(current_user, secret)

    return MFASetupResponse(secret=secret, qr_uri=uri)


@router.post("/mfa/enable")
async def mfa_enable(
    request: Request,
    current_user: CurrentUserGeneral,
    session: deps.SessionDep,
    body: MFAEnableRequest,
) -> dict[str, Any]:
    """Complete MFA Setup.
    Verifies OTP against the temporary secret provided.
    If valid: Enables MFA, Saves Secret, Returns Success.
    """
    ip_address = get_client_ip(request)

    success = await mfa_service.enable_mfa(
        session,
        current_user,
        body.secret,
        body.otp_code,
    )

    if not success:
        await auth_service.log_audit(
            session,
            user_id=current_user.id,
            username=current_user.username,
            action="MFA_ENABLE_FAILED",
            ip_address=ip_address,
            success=False,
            severity="warning",
        )
        raise HTTPException(status_code=400, detail="Invalid OTP code. Setup failed.")

    # Success
    await auth_service.log_audit(
        session,
        user_id=current_user.id,
        username=current_user.username,
        action="MFA_ENABLED",
        ip_address=ip_address,
        success=True,
    )
    await session.commit()

    return {"success": True, "message": "MFA Enabled Successfully"}


@router.post("/mfa/recovery-codes")
async def generate_recovery_codes(
    request: Request,
    current_user: CurrentUserGeneral,
    session: deps.SessionDep,
) -> MFARecoveryCodesResponse:
    """Generate (or regenerate) Backup Codes.
    Returns PLAINTEXT codes ONCE.
    """
    if not current_user.mfa_enabled:
        raise HTTPException(status_code=400, detail="MFA must be enabled first")

    plain_codes = await mfa_service.generate_recovery_codes(session, current_user)

    await auth_service.log_audit(
        session,
        user_id=current_user.id,
        username=current_user.username,
        action="MFA_RECOVERY_CODES_GENERATED",
        ip_address=get_client_ip(request),
        success=True,
    )
    await session.commit()

    return MFARecoveryCodesResponse(recovery_codes=plain_codes)


@router.delete("/mfa")
async def mfa_disable(
    request: Request,
    current_user: CurrentUserGeneral,
    session: deps.SessionDep,
    body: MFADisableRequest,
) -> dict[str, Any]:
    """Disable MFA for Current User.

    [SECURITY] Requirements (OWASP ASVS 2.8.4):
    - Requires re-verification via TOTP code OR recovery code
    - Invalidates all existing sessions (Zero Trust)
    - Logged in audit trail

    [ZERO TRUST] After successful MFA disable:
    - All tokens are invalidated via token_version increment
    - User must re-authenticate

    HTTP 400: If MFA not enabled or verification fails
    HTTP 200: Success with logout_required=True
    """
    ip_address = get_client_ip(request)

    if not current_user.mfa_enabled:
        raise HTTPException(status_code=400, detail="MFA is not enabled")

    success = await mfa_service.disable_mfa(
        session,
        current_user,
        body.verification_code,
    )

    if not success:
        await auth_service.log_audit(
            session,
            user_id=current_user.id,
            username=current_user.username,
            action="MFA_DISABLE_FAILED",
            ip_address=ip_address,
            success=False,
            severity="warning",
        )
        await session.commit()
        raise HTTPException(
            status_code=400,
            detail="Invalid verification code. Please use your TOTP code or a recovery code.",
        )

    # Log successful MFA disable
    await auth_service.log_audit(
        session,
        user_id=current_user.id,
        username=current_user.username,
        action="MFA_DISABLED",
        ip_address=ip_address,
        success=True,
        severity="info",
    )
    await session.commit()

    return {
        "success": True,
        "message": "MFA has been disabled. All sessions have been invalidated.",
        "logout_required": True,
    }
