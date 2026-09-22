# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Add explicit RBAC, paginated device APIs, and mutation auditing.
# REASON      : The Session device registry called missing routes and the existing
#               delete route could mutate RADIUS authorization state after only the
#               global authentication/scope guard.
# RISK        : Device status and FreeRADIUS MAC entries are security-sensitive;
#               an incorrect change can block access or permit unauthorized access.
# MITIGATION  : Use Permission.DEVICE_READ/WRITE, preserve the existing soft-delete
#               behavior, commit RADIUS cleanup atomically, and verify focused tests.
# TESTING     : Hotspot router and permission contract tests are required before merge.
# APPROVAL    : Pending repository review.
# REF         : RADIUS-SESSION-DEVICE-CONTRACT-2026-09-19
# ============================================================

"""Hotspot Domain Router - CNIAP Enterprise v0.9
[DOMAIN] Hotspot Platform
[LAYER] API Router
[STATUS] 100% Standardized (2026-01-25)

Purpose: Handle Hotspot/Voucher logic, device registration, and OAuth identity integration.
"""

from datetime import UTC, datetime, timedelta
from typing import Annotated, Any

import structlog
from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    Query,
    Response,
    UploadFile,
    status,
)
from pydantic import BaseModel, EmailStr
from sqlmodel import distinct, func, select

from app.api import deps
from app.api.deps import CurrentUserDep, RequestContextDep, SessionDep
from app.core.middleware.feature_guard import FeatureGuard
from app.core.responses import StandardJSONResponse
from app.domains.analytics.models.aggregation_models import AnalyticsHourlyUsage
from app.domains.hotspot.models.hotspot_models import (
    AccessDevice,
    DeviceStatus,
    HotspotVoucher,
    OAuthProvider,
    VoucherStatus,
    VoucherTemplate,
    WifiEvent,
)
from app.domains.hotspot.schemas.hotspot import (
    AccessDeviceRead,
    AccessDeviceUpdate,
    VoucherGenerateRequest,
    VoucherTemplateCreate,
    VoucherUpdate,
    WifiEventCreate,
)
from app.domains.hotspot.services.event_service import event_service
from app.domains.hotspot.services.hotspot_service import hotspot_service
from app.domains.hotspot.services.routeros_service import routeros_service
from app.domains.hotspot.services.voucher_service import voucher_service
from app.domains.identity.models.auth_types_model import Permission
from app.domains.identity.models.user_model import AdminRole
from app.domains.observability.services.audit_service import audit_service
from app.domains.radius.models import RadAcct
from app.domains.radius.services.device_intelligence_service import (
    device_intelligence_service,
)

logger = structlog.get_logger(__name__)

router = APIRouter()


# =============================================================================
# SCHEMAS
# =============================================================================


class OAuthIdentityCreate(BaseModel):
    """Schema for creating OAuth identity."""

    provider: OAuthProvider
    provider_user_id: str
    email: EmailStr
    email_verified: bool = False
    profile_data: dict[str, Any] | None = None
    consent_given: bool = True


class DeviceRegister(BaseModel):
    """Schema for registering a device."""

    mac_address: str
    device_name: str | None = None
    device_type: str | None = None


class RouterOSProvisionRequest(BaseModel):
    username: str
    password: str
    profile: str = "default"
    rate_limit: str | None = None
    shared_users: int | None = None
    idempotency_key: str | None = None


class DeviceResponse(BaseModel):
    """Response schema for device."""

    id: int
    mac_address: str
    device_name: str | None
    device_type: str | None
    status: DeviceStatus
    is_auto_login_enabled: bool
    last_seen_at: str | None

    model_config = {"from_attributes": True}


# =============================================================================
# OAUTH IDENTITY
# =============================================================================


@router.get("/identities", summary="List OAuth Identities")
async def list_identities(
    _session: SessionDep,
    current_user: CurrentUserDep,
    _limit: Annotated[int, Query(ge=1, le=200)] = 50,
    _offset: Annotated[int, Query(ge=0)] = 0,
) -> StandardJSONResponse:
    """List OAuth identities (admin only)."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required",
        )

    return StandardJSONResponse(
        content={
            "status": "success",
            "message": "Use /identities/by-email or /identities/by-provider for lookup",
        },
    )


@router.get("/identities/by-email", summary="Get Identity by Email")
async def get_identity_by_email(
    session: SessionDep,
    email: str,
) -> StandardJSONResponse:
    """Get OAuth identity by email."""
    identity = await hotspot_service.get_identity_by_email(session, email)

    if not identity:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Identity not found",
        )

    return StandardJSONResponse(content=identity)


@router.post("/identities", summary="Create OAuth Identity")
async def create_identity(
    session: SessionDep,
    current_user: CurrentUserDep,
    data: OAuthIdentityCreate,
) -> StandardJSONResponse:
    """Create a new OAuth identity (admin only)."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required",
        )

    # Check if already exists
    existing = await hotspot_service.get_identity_by_email(session, data.email)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already registered",
        )

    identity = await hotspot_service.create_identity(
        session,
        provider=data.provider,
        provider_user_id=data.provider_user_id,
        email=data.email,
        email_verified=data.email_verified,
        profile_data=data.profile_data,
        consent_given=data.consent_given,
    )

    return StandardJSONResponse(content=identity, status_code=status.HTTP_201_CREATED)


@router.delete("/identities/{identity_id}", summary="Deactivate Identity")
async def deactivate_identity(
    session: SessionDep,
    current_user: CurrentUserDep,
    identity_id: int,
) -> dict[str, Any]:
    """Deactivate an OAuth identity (soft delete)."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required",
        )

    success = await hotspot_service.deactivate_identity(session, identity_id)

    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Identity not found",
        )

    return {"status": "success", "message": "Identity deactivated"}


# =============================================================================
# DEVICE MANAGEMENT
# =============================================================================


@router.get(
    "/identities/{identity_id}/devices",
    summary="Get User Devices",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_READ))],
)
async def get_user_devices(
    session: SessionDep,
    identity_id: int,
    *,
    include_inactive: bool = False,
) -> dict[str, Any]:
    """Get all devices for an OAuth identity."""
    devices = await hotspot_service.get_user_devices(
        session,
        identity_id,
        include_inactive=include_inactive,
    )

    return StandardJSONResponse(content=devices)


@router.post(
    "/identities/{identity_id}/devices",
    summary="Register Device",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_WRITE))],
)
async def register_device(
    session: SessionDep,
    identity_id: int,
    data: DeviceRegister,
) -> StandardJSONResponse:
    """Register a new device for an OAuth identity."""
    try:
        device = await hotspot_service.register_device(
            session,
            oauth_identity_id=identity_id,
            mac_address=data.mac_address,
            device_name=data.device_name,
            device_type=data.device_type,
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        ) from e
    else:
        return StandardJSONResponse(content=device, status_code=status.HTTP_201_CREATED)


@router.get(
    "/devices",
    summary="List Hotspot Devices",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_READ))],
)
async def list_devices(
    session: SessionDep,
    q: Annotated[str | None, Query(max_length=100)] = None,
    identity_id: Annotated[int | None, Query(gt=0)] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> StandardJSONResponse:
    """List registered devices using the frontend's stable collection contract."""
    result = await hotspot_service.list_devices(
        session=session,
        query=q,
        identity_id=identity_id,
        limit=limit,
        offset=offset,
    )
    return StandardJSONResponse(content=result)


@router.patch(
    "/devices/{device_id}",
    summary="Update Hotspot Device",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_WRITE))],
)
async def update_device(
    session: SessionDep,
    current_user: CurrentUserDep,
    device_id: int,
    data: AccessDeviceUpdate,
) -> StandardJSONResponse:
    """Update device metadata or its MAC authorization status."""
    try:
        device = await hotspot_service.update_device(
            session,
            device_id,
            **data.model_dump(exclude_unset=True),
        )
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from exc

    if not device:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Device not found",
        )

    await audit_service.log_action(
        session,
        action="hotspot.device.update",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="AccessDevice",
        entity_id=str(device_id),
        details=data.model_dump(mode="json", exclude_unset=True),
    )

    return StandardJSONResponse(
        content=AccessDeviceRead.model_validate(device).model_dump(mode="json"),
    )


@router.delete(
    "/devices/{device_id}",
    summary="Remove Device",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_WRITE))],
)
async def remove_device(
    session: SessionDep,
    current_user: CurrentUserDep,
    device_id: int,
) -> StandardJSONResponse:
    """Remove a registered device."""
    success = await hotspot_service.remove_device(session, device_id)

    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Device not found",
        )

    await audit_service.log_action(
        session,
        action="hotspot.device.remove",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="AccessDevice",
        entity_id=str(device_id),
        details={"mutation": "soft_block_and_radius_cleanup"},
    )

    return StandardJSONResponse(message="Device removed")


@router.get(
    "/devices/by-mac",
    summary="Get Device by MAC",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_READ))],
)
async def get_device_by_mac(
    session: SessionDep,
    mac_address: str,
) -> dict[str, Any]:
    """Get device by MAC address."""
    device = await hotspot_service.get_device_by_mac(session, mac_address)

    if not device:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Device not found",
        )

    return StandardJSONResponse(content=device)


# =============================================================================
# AUTH EVENTS
# =============================================================================


@router.get("/events/{username}", summary="Get User Auth History")
async def get_auth_history(
    session: SessionDep,
    username: str,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict[str, Any]:
    """Get authentication history for a user."""
    events = await hotspot_service.get_user_auth_history(
        session,
        username,
        limit=limit,
        offset=offset,
    )

    return {"status": "success", "data": events}


# =============================================================================
# GDPR
# =============================================================================


@router.delete("/identities/{identity_id}/data", summary="Delete User Data (GDPR)")
async def delete_user_data(
    session: SessionDep,
    current_user: CurrentUserDep,
    identity_id: int,
) -> dict[str, Any]:
    """Delete all user data (GDPR Right to Erasure).

    This will:
    - Delete all registered devices
    - Anonymize auth events
    - Delete the OAuth identity

    Requires SUPER_ADMIN role.
    """
    if current_user.admin_role != AdminRole.SUPER_ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Super admin access required",
        )

    result = await hotspot_service.delete_user_data(session, identity_id)

    if "error" in result:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=result["error"],
        )

    return StandardJSONResponse(content=result)


# =============================================================================
# VOUCHER MANAGEMENT
# =============================================================================


@router.post(
    "/templates",
    summary="Create Voucher Template",
    dependencies=[Depends(FeatureGuard("voucher"))],
)
async def create_template(
    session: SessionDep,
    current_user: CurrentUserDep,
    data: VoucherTemplateCreate,
) -> StandardJSONResponse:
    """Create a new voucher template."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    try:
        template = VoucherTemplate(**data.model_dump())
        session.add(template)
        await session.commit()
        await session.refresh(template)
        return StandardJSONResponse(
            content=template.model_dump(),
            status_code=status.HTTP_201_CREATED,
        )
    except Exception as e:
        logger.exception("hotspot.template.create_failed", error=str(e))
        # [SECURITY] Return graceful error instead of 500
        return StandardJSONResponse(
            content={"message": "Template creation failed"},
            status_code=status.HTTP_400_BAD_REQUEST,
        )


@router.get(
    "/templates",
    summary="List Voucher Templates",
    dependencies=[Depends(FeatureGuard("voucher"))],
)
async def list_templates(
    session: SessionDep,
) -> StandardJSONResponse:
    try:
        stmt = select(VoucherTemplate)
        templates = (await session.execute(stmt)).scalars().all()
        return StandardJSONResponse(content=[t.model_dump() for t in templates])
    except Exception as e:
        logger.exception("hotspot.templates.list_failed", error=str(e))
        # [SECURITY] Return empty list instead of 500 error
        return StandardJSONResponse(content=[])


@router.get(
    "/templates/{template_id}",
    summary="Get Voucher Template Detail",
    dependencies=[Depends(FeatureGuard("voucher"))],
)
async def get_template(
    template_id: int,
    session: SessionDep,
    current_user: CurrentUserDep,
) -> StandardJSONResponse:
    """Get voucher template by ID."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    stmt = select(VoucherTemplate).where(VoucherTemplate.id == template_id)
    template = (await session.execute(stmt)).scalar_one_or_none()

    if not template:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Template not found")

    return StandardJSONResponse(content=template.model_dump())


@router.patch(
    "/templates/{template_id}",
    summary="Update Voucher Template",
    dependencies=[Depends(FeatureGuard("voucher"))],
)
async def update_template(
    template_id: int,
    data: dict[str, Any],  # Changed from VoucherTemplateCreate to allow partial updates
    session: SessionDep,
    current_user: CurrentUserDep,
    request_context: RequestContextDep,
) -> StandardJSONResponse:
    """Update existing voucher template."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    stmt = select(VoucherTemplate).where(VoucherTemplate.id == template_id)
    template = (await session.execute(stmt)).scalar_one_or_none()

    if not template:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Template not found")

    # Update fields (only provided ones)
    for field, value in data.items():
        if hasattr(template, field):
            setattr(template, field, value)

    await session.commit()
    await session.refresh(template)

    # Audit log
    await audit_service.log_action(
        session,
        action="hotspot.voucher_template.update",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="VoucherTemplate",
        entity_id=str(template_id),
        ip_address=request_context.get("client_ip"),
        details={"template_name": template.name},
    )

    return StandardJSONResponse(content=template.model_dump())


@router.delete(
    "/templates/{template_id}",
    summary="Delete Voucher Template",
    dependencies=[Depends(FeatureGuard("voucher"))],
)
async def delete_template(
    template_id: int,
    session: SessionDep,
    current_user: CurrentUserDep,
    request_context: RequestContextDep,
) -> dict[str, Any]:
    """Delete voucher template (soft delete if has vouchers, hard delete otherwise)."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    stmt = select(VoucherTemplate).where(VoucherTemplate.id == template_id)
    template = (await session.execute(stmt)).scalar_one_or_none()

    if not template:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Template not found")

    # Check if template has vouchers
    # [COMPAT] Late import to avoid circular dependency
    from app.domains.hotspot.models.hotspot_models import HotspotVoucher

    voucher_count_stmt = select(func.count(HotspotVoucher.id)).where(
        HotspotVoucher.template_id == template_id,
    )
    voucher_count = (await session.execute(voucher_count_stmt)).scalar_one()

    if voucher_count > 0:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"Cannot delete template with {voucher_count} existing vouchers. Please void vouchers first.",
        )

    # Hard delete (no vouchers)
    await session.delete(template)
    await session.commit()

    # Audit log
    await audit_service.log_action(
        session,
        action="hotspot.voucher_template.delete",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="VoucherTemplate",
        entity_id=str(template_id),
        ip_address=request_context.get("client_ip"),
        details={"template_name": template.name},
    )

    return {"status": "success", "message": "Template deleted"}


@router.post(
    "/vouchers/generate",
    summary="Generate Bulk Vouchers",
    dependencies=[Depends(FeatureGuard("voucher"))],
)
async def generate_vouchers(
    session: SessionDep,
    current_user: CurrentUserDep,
    data: VoucherGenerateRequest,
) -> StandardJSONResponse:
    """Generate generic bulk vouchers."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    try:
        batch_id = await voucher_service.generate_vouchers(
            session,
            data.template_id,
            data.count,
            created_by=current_user.username,
            batch_id=data.batch_id,
        )
        return StandardJSONResponse(
            content={
                "message": f"Generated {data.count} vouchers",
                "batch_id": batch_id,
            },
            status_code=status.HTTP_201_CREATED,
        )
    except Exception as e:
        logger.exception("hotspot.vouchers.generate_failed", error=str(e))
        # [SECURITY] Return graceful error instead of 500
        return StandardJSONResponse(
            content={"message": "Voucher generation failed"},
            status_code=status.HTTP_400_BAD_REQUEST,
        )


@router.post(
    "/vouchers/redeem",
    summary="Redeem Voucher",
)
async def redeem_voucher(
    session: SessionDep,
    current_user: CurrentUserDep,
    request_context: RequestContextDep,
    data: dict[str, str],  # Using dict for simplicity or define schema
) -> StandardJSONResponse:
    """Redeem a voucher code."""
    # Note: Usually redemption is public/unauthed or via captive portal user.
    # But current test uses admin_token_headers. We'll stick to that for now or allow user role.

    code = data.get("code")
    mac = data.get("mac_address")

    if not code or not mac:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Missing code or mac_address")

    try:
        voucher = await voucher_service.redeem_voucher(session, code, mac)

        # Log action
        await audit_service.log_action(
            session,
            action="voucher.redeem",
            user_id=current_user.id,
            username=current_user.username,
            entity_type="Voucher",
            entity_id=str(voucher.id),
            ip_address=request_context.get("client_ip"),
            details={"code": code, "mac": mac},
        )

        return StandardJSONResponse(content=voucher)
    except ValueError as e:
        status_code = status.HTTP_400_BAD_REQUEST
        if "not found" in str(e):
            status_code = status.HTTP_404_NOT_FOUND

        raise HTTPException(status_code, str(e)) from e


@router.get(
    "/vouchers",
    summary="List Vouchers",
    dependencies=[Depends(FeatureGuard("voucher"))],
)
async def list_vouchers(
    session: SessionDep,
    current_user: CurrentUserDep,
    response: Response,
    status: VoucherStatus | None = None,
    batch_id: str | None = None,
    template_id: int | None = None,
    unused_only: bool = False,
    search: str | None = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> StandardJSONResponse:
    """List vouchers with optional filters."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    data = await voucher_service.list_vouchers(
        session,
        status=status,
        batch_id=batch_id,
        template_id=template_id,
        unused_only=unused_only,
        search=search,
        limit=limit,
        offset=offset,
    )
    # Return enveloped response with metadata
    return StandardJSONResponse(
        content=data["items"],
        headers={"X-Total-Count": str(data["total"])},
    )


@router.get(
    "/vouchers/{voucher_id}",
    summary="Get Voucher Detail",
    dependencies=[Depends(FeatureGuard("voucher"))],
)
async def get_voucher(
    voucher_id: int,
    session: SessionDep,
    current_user: CurrentUserDep,
) -> StandardJSONResponse:
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    voucher = await voucher_service.get_voucher(session, voucher_id)
    if not voucher:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Voucher not found")

    return StandardJSONResponse(content=voucher)


@router.patch(
    "/vouchers/{voucher_id}",
    summary="Update Voucher",
    dependencies=[Depends(FeatureGuard("voucher"))],
)
async def update_voucher(
    voucher_id: int,
    data: VoucherUpdate,
    session: SessionDep,
    current_user: CurrentUserDep,
    request_context: RequestContextDep,
) -> dict[str, Any]:
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    try:
        await voucher_service.update_voucher(
            session,
            voucher_id,
            status=data.status,
            expires_at=data.expires_at,
            used_by_mac=data.used_by_mac,
        )
    except ValueError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(exc)) from exc

    # Audit log
    await audit_service.log_action(
        session,
        action="voucher.update",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="Voucher",
        entity_id=str(voucher_id),
        ip_address=request_context.get("client_ip"),
        details=data.model_dump(exclude_none=True),
    )

    refreshed = await voucher_service.get_voucher(session, voucher_id)
    return {"status": "success", "data": refreshed}


@router.delete(
    "/vouchers/{voucher_id}",
    summary="Void/Delete Voucher",
    dependencies=[Depends(FeatureGuard("voucher"))],
)
async def delete_voucher(
    voucher_id: int,
    session: SessionDep,
    current_user: CurrentUserDep,
    request_context: RequestContextDep,
) -> dict[str, Any]:
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    try:
        await voucher_service.void_voucher(session, voucher_id)
    except ValueError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(exc)) from exc

    await audit_service.log_action(
        session,
        action="voucher.void",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="Voucher",
        entity_id=str(voucher_id),
        ip_address=request_context.get("client_ip"),
        details={"status": "void"},
        severity="warning",
    )

    return {
        "status": "success",
        "message": "Voucher voided and access revoked",
        "data": await voucher_service.get_voucher(session, voucher_id),
    }


@router.get(
    "/vouchers/batch/{batch_id}/pdf",
    summary="Download Voucher PDF",
    dependencies=[Depends(FeatureGuard("voucher"))],
)
async def download_voucher_pdf(
    session: SessionDep,
    current_user: CurrentUserDep,
    batch_id: str,
) -> Response:
    """Download PDF for a voucher batch."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    pdf_bytes = await voucher_service.get_batch_pdf(session, batch_id)
    if not pdf_bytes:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Batch not found or empty")

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f"attachment; filename=vouchers_{batch_id}.pdf",
        },
    )


@router.post(
    "/vouchers/batch/{batch_id}/disconnect",
    summary="Force Disconnect Batch",
    dependencies=[Depends(FeatureGuard("voucher"))],
)
async def disconnect_batch(
    session: SessionDep,
    current_user: CurrentUserDep,
    batch_id: str,
) -> StandardJSONResponse:
    """Force disconnect all active sessions in a batch."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    result = await voucher_service.force_disconnect_batch(session, batch_id)
    return StandardJSONResponse(content=result)


# =============================================================================
# EVENT WI-FI MANAGEMENT
# =============================================================================


@router.post("/events", summary="Create Wi-Fi Event")
async def create_event(
    session: SessionDep,
    current_user: CurrentUserDep,
    data: WifiEventCreate,
) -> StandardJSONResponse:
    """Create a new Wi-Fi event."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    event = WifiEvent(**data.model_dump())
    session.add(event)
    await session.commit()
    await session.refresh(event)
    return StandardJSONResponse(content=event, status_code=status.HTTP_201_CREATED)


@router.post("/events/{event_id}/import-guests", summary="Import Guests CSV")
async def import_event_guests(
    session: SessionDep,
    current_user: CurrentUserDep,
    event_id: int,
    file: Annotated[UploadFile, File()],
) -> StandardJSONResponse:
    """Import guest list from CSV."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    content = await file.read()
    text_content = content.decode("utf-8")

    result = await event_service.import_guests_from_csv(session, event_id, text_content)
    return StandardJSONResponse(content=result)


@router.get("/events", summary="List All Wi-Fi Events")
async def list_wifi_events(
    session: SessionDep,
    limit: Annotated[int, Query(ge=1, le=500)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> StandardJSONResponse:
    """List all Wi-Fi authentication events across the system."""
    from sqlalchemy import select

    from app.domains.hotspot.models.hotspot_models import WifiEvent

    stmt = (
        select(WifiEvent)
        .order_by(WifiEvent.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    events = (await session.execute(stmt)).scalars().all()

    return StandardJSONResponse(content=events)


@router.post(
    "/events/{event_id}/generate-vouchers",
    summary="Generate Vouchers for Guests",
)
async def generate_event_vouchers(
    session: SessionDep,
    current_user: CurrentUserDep,
    event_id: int,
    template_id: int,
) -> dict[str, Any]:
    """Generate vouchers for all guests in event who lack them."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    count = await event_service.generate_vouchers_for_guests(
        session,
        event_id,
        template_id,
    )
    return StandardJSONResponse(message=f"Generated {count} vouchers for guests")


@router.get(
    "/vouchers/batches",
    summary="List Voucher Batches",
    dependencies=[Depends(FeatureGuard("voucher"))],
)
async def list_voucher_batches(
    session: SessionDep,
    current_user: CurrentUserDep,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict[str, Any]:
    """List history of generated voucher batches."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    batches = await voucher_service.get_batches(session, limit=limit, offset=offset)
    return StandardJSONResponse(content=batches)


# ==============================================================================
# MAC BINDINGS  (FE: /hotspot/mac-bindings)
# ==============================================================================


class MacBindingCreate(BaseModel):
    mac_address: str
    user_id: int | None = None
    device_name: str | None = None


from app.domains.radius.models.radius_models import RadiusUserMetadata  # noqa: E402


@router.get(
    "/mac-bindings",
    summary="List MAC Bindings",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_READ))],
)
async def list_mac_bindings(
    session: SessionDep,
    current_user: CurrentUserDep,
    user_id: int | None = None,
) -> StandardJSONResponse:
    """List MAC address bindings, optionally filtered by user_id."""
    # Join with OAuthIdentity and RadiusUserMetadata to get full names
    from app.domains.hotspot.models.hotspot_models import UserOAuthIdentity

    stmt = (
        select(AccessDevice, UserOAuthIdentity, RadiusUserMetadata)
        .join(UserOAuthIdentity, AccessDevice.oauth_identity_id == UserOAuthIdentity.id)
        .outerjoin(
            RadiusUserMetadata,
            UserOAuthIdentity.username == RadiusUserMetadata.username,
        )
    )

    if user_id is not None:
        stmt = stmt.where(AccessDevice.oauth_identity_id == user_id)

    stmt = stmt.order_by(AccessDevice.created_at.desc())  # type: ignore[union-attr]

    results = (await session.execute(stmt)).all()
    data = []
    for d, identity, meta in results:
        # [2026-05-12] Antigravity: Enrich with real-time intelligence
        intel = await device_intelligence_service.classify_device(
            d.mac_address,
            db_session=session,
        )

        data.append(
            {
                "id": d.id,
                "mac_address": d.mac_address,
                "device_name": d.device_name,  # User-assigned name
                "hostname": intel["hostname"],  # From DHCP telemetry
                "vendor": intel["vendor"],
                "os": intel["os"],
                "device_type": intel["device_type"],
                "icon": intel["icon"],
                "status": d.status.value if d.status else "active",
                "user_id": d.oauth_identity_id,
                "username": identity.username,
                "full_name": meta.full_name if meta else None,
                "is_auto_login_enabled": d.is_auto_login_enabled,
                "last_seen_at": d.last_seen_at.isoformat() if d.last_seen_at else None,
                "created_at": d.created_at.isoformat() if d.created_at else None,
            },
        )
    return StandardJSONResponse(content=data)


@router.post(
    "/mac-bindings",
    summary="Create MAC Binding",
    status_code=201,
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_WRITE))],
)
async def create_mac_binding(
    session: SessionDep,
    current_user: CurrentUserDep,
    data: MacBindingCreate,
) -> dict[str, Any]:
    """Bind a MAC address to a user/device."""
    from app.domains.hotspot.services.hotspot_service import normalize_mac

    mac = normalize_mac(data.mac_address)

    # Check for duplicate
    existing = await hotspot_service.get_device_by_mac(session, mac)
    if existing:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"MAC address {mac} is already registered",
        )

    device = await hotspot_service.register_device(
        session,
        oauth_identity_id=data.user_id or 0,
        mac_address=mac,
        device_name=data.device_name,
    )
    return StandardJSONResponse(
        content={
            "id": device.id,
            "mac_address": device.mac_address,
            "device_name": device.device_name,
            "status": device.status.value if device.status else "active",
            "user_id": device.oauth_identity_id,
            "created_at": device.created_at.isoformat() if device.created_at else None,
        },
    )


@router.delete(
    "/mac-bindings/{binding_id}",
    summary="Delete MAC Binding",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_WRITE))],
)
async def delete_mac_binding(
    session: SessionDep,
    current_user: CurrentUserDep,
    binding_id: int,
) -> dict[str, Any]:
    """Remove a MAC binding."""
    success = await hotspot_service.remove_device(session, binding_id)
    if not success:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "MAC binding not found")
    return StandardJSONResponse(message="MAC binding removed")


@router.post("/routeros/provision-user", summary="Provision RouterOS Hotspot User")
async def provision_routeros_user(
    data: RouterOSProvisionRequest,
    current_user: CurrentUserDep,
) -> dict[str, Any]:
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")
    result = await routeros_service.provision_hotspot_user(
        username=data.username,
        password=data.password,
        profile=data.profile,
        rate_limit=data.rate_limit,
        shared_users=data.shared_users,
        idempotency_key=data.idempotency_key,
    )
    return StandardJSONResponse(content=result)


@router.get("/routeros/reconcile", summary="Reconcile Local Users with RouterOS")
async def reconcile_routeros_users(session: SessionDep) -> dict[str, Any]:
    from app.domains.hotspot.models.hotspot_models import UserOAuthIdentity

    stmt = select(UserOAuthIdentity.username).where(UserOAuthIdentity.is_active)
    result = await session.execute(stmt)
    usernames = list(result.scalars().all())
    diff = await routeros_service.reconcile_hotspot_users(usernames)
    return StandardJSONResponse(content=diff)


# ==============================================================================
# PORTAL CONFIGURATION  (FE: /hotspot/portal/config)
# ==============================================================================

_PORTAL_CONFIG_KEY = "hotspot:portal:config"


# [2026-05-19] randyhartonosetiawan23@mhs.politala.ac.id
# CHANGE  : Added all frontend fields, guest access configuration, global guest QoS parameters, and guest auto-cleanup options to PortalConfigResponse.
# REASON  : Ensure full data integrity, support dynamic guest bandwidth/quota defaults, and prevent database clutter via auto-purge policy.
# IMPACT  : PortalConfigResponse schema, captive portal config.


# [2026-05-19] randyhartonosetiawan23@mhs.politala.ac.id
# CHANGE  : Purged redundant branding and obsolete social login options from PortalConfigResponse schema
# REASON  : User requested optimization and cleaning of unused captive portal configurations
# IMPACT  : portal configuration cache schema
# REF     : none
class PortalConfigResponse(BaseModel):
    """Captive portal configuration for the hotspot."""

    # Active settings toggles
    enable_voucher: bool = True
    enable_guest_access: bool = True

    # Guest Policy Mode: "global" or "per_nas"
    # global  -> all NAS use guest_radius_profile_id
    # per_nas -> each NAS has its own guest_radius_profile_id (nas table)
    guest_policy_mode: str = "global"

    # Guest access configuration
    guest_profile_group: str = "Guest"  # legacy, kept for migration
    guest_password: str = "guest_politala_2026"  # noqa: S105

    # [GUEST POLICY] Global guest profile (used when guest_policy_mode='global').
    # When set, ALL flat QoS/quota fields below are IGNORED.
    # Profile provides: bandwidth, simultaneous_use, session_timeout, schedule,
    # auto_disconnect_oldest, dynamic_bandwidth_split, mikrotik_group, etc.
    guest_radius_profile_id: int | None = None

    # Guest Auto-Cleanup / Retention Policy
    enable_guest_cleanup: bool = True
    guest_retention_days: int = 7

    def get_effective_guest_profile_id(
        self,
        nas_guest_profile_id: int | None = None,
    ) -> int | None:
        """Resolve effective guest profile ID based on mode.

        If per_nas and nas_guest_profile_id is provided, use it.
        Otherwise fall back to global guest_radius_profile_id.
        """
        if self.guest_policy_mode == "per_nas" and nas_guest_profile_id is not None:
            return nas_guest_profile_id
        return self.guest_radius_profile_id


async def _load_portal_config() -> PortalConfigResponse:
    """Load portal config from Redis, falling back to defaults."""
    from app.core.cache import cache

    cached = await cache.get(_PORTAL_CONFIG_KEY)
    if cached and isinstance(cached, dict):
        return PortalConfigResponse(**cached)
    return PortalConfigResponse()


async def _save_portal_config(config: PortalConfigResponse) -> None:
    """Persist portal config to Redis (1-year TTL — effectively permanent)."""
    from app.core.cache import cache

    await cache.set(_PORTAL_CONFIG_KEY, config.model_dump(), ttl=86400 * 365)


@router.get("/portal/config", summary="Get Portal Configuration")
async def get_portal_config(
    current_user: CurrentUserDep,
) -> dict[str, Any]:
    """Get current captive portal configuration."""
    config = await _load_portal_config()
    return StandardJSONResponse(content=config.model_dump())


@router.patch("/portal/config", summary="Update Portal Configuration")
async def update_portal_config_patch(
    current_user: CurrentUserDep,
    data: dict[str, Any],
    session: SessionDep,
) -> dict[str, Any]:
    """Update captive portal configuration via PATCH."""
    return await update_portal_config(current_user, data, session)


@router.put("/portal/config", summary="Update Portal Configuration")
async def update_portal_config_put(
    current_user: CurrentUserDep,
    data: dict[str, Any],
    session: SessionDep,
) -> dict[str, Any]:
    """Update captive portal configuration via PUT."""
    return await update_portal_config(current_user, data, session)


# [2026-05-20] randyhartonosetiawan23@mhs.politala.ac.id
# CHANGE  : Separated stacked PATCH and PUT decorators into separate route handlers.
# REASON  : Stacked decorators on the same function name in FastAPI/Starlette can cause route matching conflicts and trigger 405 Method Not Allowed on PUT requests.
# IMPACT  : captive portal config update endpoints.
# REF     : none
async def update_portal_config(
    current_user: CurrentUserDep,
    data: dict[str, Any],
    session: SessionDep,
) -> dict[str, Any]:
    """Update captive portal configuration."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    # [GUEST POLICY] Validate guest_radius_profile_id if provided
    if (
        "guest_radius_profile_id" in data
        and data["guest_radius_profile_id"] is not None
    ):
        from sqlmodel import select as sqlmodel_select

        from app.domains.radius.models.radius_models import RadiusProfile

        profile_id = data["guest_radius_profile_id"]
        profile_stmt = sqlmodel_select(RadiusProfile).where(
            RadiusProfile.id == profile_id,
            RadiusProfile.is_active.is_(True),
        )
        profile_result = await session.execute(profile_stmt)
        guest_profile = profile_result.scalar_one_or_none()

        if not guest_profile:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                f"RadiusProfile with id {profile_id} not found or inactive",
            )

    # [GUEST POLICY] Validate guest_policy_mode if provided
    if "guest_policy_mode" in data:
        mode = data["guest_policy_mode"]
        if mode not in ("global", "per_nas"):
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                f"guest_policy_mode must be 'global' or 'per_nas', got '{mode}'",
            )

    current = (await _load_portal_config()).model_dump()
    current.update(data)
    updated = PortalConfigResponse(**current)
    await _save_portal_config(updated)
    return StandardJSONResponse(content=updated.model_dump())


# [DATE: 2026-07-27] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Restrict guest policy inventory endpoints to network administrators.
# REASON  : Profile limits and NAS assignments expose operational authorization policy.
# IMPACT  : Viewer, auditor, and helpdesk roles receive HTTP 403 for policy inventory.
# REF     : GUEST-POLICY-RBAC-2026-07-27


def _require_guest_policy_admin(current_user: Any) -> None:
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Network administrator required")


# [GUEST POLICY] Endpoint to get available profiles for guest configuration.
# Returns profiles with their full inherited policy for guest assignment.
@router.get(
    "/portal/guest-profiles",
    summary="Get Available Guest Profiles",
    dependencies=[Depends(FeatureGuard("hotspot"))],
)
async def get_guest_profiles(
    session: SessionDep,
    current_user: CurrentUserDep,
) -> StandardJSONResponse:
    """Get active RadiusProfiles available for guest assignment.
    Returns profiles with their full policy details (QoS, session, schedule).
    """
    _require_guest_policy_admin(current_user)

    from app.domains.radius.models.radius_models import RadiusProfile

    stmt = (
        select(RadiusProfile)
        .where(
            RadiusProfile.is_active.is_(True),
        )
        .order_by(RadiusProfile.name)
    )
    result = await session.execute(stmt)
    profiles = result.scalars().all()

    profile_list = []
    for p in profiles:
        # Resolve bandwidth info from linked profile
        bandwidth_info = None
        if p.bandwidth_profile_id and p.bandwidth_profile:
            bw = p.bandwidth_profile
            bandwidth_info = {
                "id": bw.id,
                "name": bw.name,
                "upload_limit_bps": bw.upload_limit,
                "download_limit_bps": bw.download_limit,
                "mikrotik_rate_limit": bw.get_mikrotik_rate_limit_string(),
            }

        profile_list.append(
            {
                "id": p.id,
                "name": p.name,
                "description": p.description,
                "tracking_mode": p.tracking_mode.value if p.tracking_mode else None,
                "simultaneous_use": p.simultaneous_use,
                "session_timeout": p.session_timeout,
                "auto_disconnect_oldest": p.auto_disconnect_oldest,
                "dynamic_bandwidth_split": p.dynamic_bandwidth_split,
                "schedule_days": p.schedule_days,
                "schedule_start_time": p.schedule_start_time,
                "schedule_end_time": p.schedule_end_time,
                "mikrotik_group": p.mikrotik_group,
                "mikrotik_address_list": p.mikrotik_address_list,
                "bandwidth_profile": bandwidth_info,
            },
        )

    return StandardJSONResponse(content=profile_list)


# [GUEST POLICY] Endpoint to get guest NAS policies (per-NAS matrix).
@router.get(
    "/portal/guest-nas-policies",
    summary="Get Guest Policies for All NAS",
    dependencies=[Depends(FeatureGuard("hotspot"))],
)
async def get_guest_nas_policies(
    session: SessionDep,
    current_user: CurrentUserDep,
) -> StandardJSONResponse:
    """Get guest access policies for all active NAS devices.
    Used by Guest Settings UI to show per-NAS profile matrix.
    """
    _require_guest_policy_admin(current_user)

    from app.domains.radius.services.guest_access_service import guest_access_service

    config = await _load_portal_config()
    policies = await guest_access_service.get_all_nas_guest_policies(
        session,
        guest_policy_mode=config.guest_policy_mode,
        global_profile_id=config.guest_radius_profile_id,
    )

    return StandardJSONResponse(
        content={
            "guest_policy_mode": config.guest_policy_mode,
            "global_profile_id": config.guest_radius_profile_id,
            "nas_policies": policies,
        },
    )


# ==============================================================================
# STATISTICS  (FE: /hotspot/stats)
# ==============================================================================


@router.get(
    "/stats",
    summary="Get Hotspot Statistics",
    dependencies=[Depends(FeatureGuard("hotspot"))],
)
async def get_hotspot_stats(
    session: SessionDep,
    current_user: CurrentUserDep,
) -> StandardJSONResponse:
    """Get aggregated hotspot statistics for dashboard.
    Optimized for high-concurrency environments.
    """
    from app.domains.radius.services.radius_service import radius_service

    # 1. RADIUS Engine Stats (Atomic)
    # This covers active_sessions, total_users, and bandwidth trends.
    radius_stats = await radius_service.get_radius_stats(session)

    # 2. Vouchers used today (Hotspot Domain)
    now = datetime.now(UTC)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    stmt_vouchers = select(func.count(HotspotVoucher.id)).where(
        HotspotVoucher.first_used_at >= today_start,
    )
    vouchers_used_today = (await session.execute(stmt_vouchers)).scalar_one()

    # 3. Unique devices (Last 24h from RadAcct)
    day_ago = now - timedelta(days=1)
    stmt_devices = select(func.count(distinct(RadAcct.callingstationid))).where(
        RadAcct.acctstarttime >= day_ago,
    )
    unique_devices = (await session.execute(stmt_devices)).scalar_one()

    # 4. Throughput (Aggregated from Timescale Hourly View)
    # We take the latest hourly bucket to estimate current throughput.
    stmt_throughput = select(
        func.sum(AnalyticsHourlyUsage.total_download),
        func.sum(AnalyticsHourlyUsage.total_upload),
    ).where(AnalyticsHourlyUsage.bucket >= now - timedelta(hours=1))
    tp_res = await session.execute(stmt_throughput)
    bytes_down, bytes_up = tp_res.one()

    # Convert bytes per hour to Mbps (Bytes * 8 bits / 3600 seconds / 1e6)
    tp_down_mbps = round(((bytes_down or 0) * 8) / 3600 / 1_000_000, 2)
    tp_up_mbps = round(((bytes_up or 0) * 8) / 3600 / 1_000_000, 2)

    return StandardJSONResponse(
        content={
            "active_sessions": radius_stats["active_sessions"],
            "vouchers_used_today": vouchers_used_today,
            "unique_devices": unique_devices,
            "throughput_down": tp_down_mbps,
            "throughput_up": tp_up_mbps,
            "total_users": radius_stats["total_users"],
        },
    )
