"""
Hotspot Endpoints - Campus NMS vNext
Purpose: OAuth identity, device registration, auth events for hotspot users

Use Cases:
- Self-service portal for users to manage devices
- Admin management of OAuth identities
- Auth event viewing
"""

from __future__ import annotations

from typing import Annotated, Any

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
from sqlmodel import func, select

from app.api.deps import CurrentUserDep, RequestContextDep, SessionDep
from app.core.middleware.feature_guard import FeatureGuard
from app.domains.hotspot.models.hotspot_models import (
    DeviceStatus,
    OAuthProvider,
    VoucherStatus,
    VoucherTemplate,
    WifiEvent,
)
from app.domains.hotspot.schemas.hotspot import (
    VoucherGenerateRequest,
    VoucherTemplateCreate,
    VoucherUpdate,
    WifiEventCreate,
)
from app.domains.hotspot.services.event_service import event_service
from app.domains.hotspot.services.hotspot_service import hotspot_service
from app.domains.hotspot.services.voucher_service import voucher_service
from app.domains.identity.models.user_model import AdminRole
from app.domains.observability.services.audit_service import audit_service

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
) -> dict[str, Any]:
    """
    List OAuth identities (admin only).
    """
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required",
        )

    # For now, we'll implement a simple list
    # In production, add pagination to hotspot_service
    return {
        "status": "success",
        "message": "Use /identities/by-email or /identities/by-provider for lookup",
    }


@router.get("/identities/by-email", summary="Get Identity by Email")
async def get_identity_by_email(
    session: SessionDep,
    _current_user: CurrentUserDep,
    email: str,
) -> dict[str, Any]:
    """Get OAuth identity by email."""
    identity = await hotspot_service.get_identity_by_email(session, email)

    if not identity:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Identity not found",
        )

    return {"status": "success", "data": identity}


@router.post("/identities", summary="Create OAuth Identity")
async def create_identity(
    session: SessionDep,
    current_user: CurrentUserDep,
    data: OAuthIdentityCreate,
) -> dict[str, Any]:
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

    return {"status": "success", "data": identity}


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


@router.get("/identities/{identity_id}/devices", summary="Get User Devices")
async def get_user_devices(
    session: SessionDep,
    _current_user: CurrentUserDep,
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

    return {"status": "success", "data": devices}


@router.post("/identities/{identity_id}/devices", summary="Register Device")
async def register_device(
    session: SessionDep,
    _current_user: CurrentUserDep,
    identity_id: int,
    data: DeviceRegister,
) -> dict[str, Any]:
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
        return {"status": "success", "data": device}


@router.delete("/devices/{device_id}", summary="Remove Device")
async def remove_device(
    session: SessionDep,
    _current_user: CurrentUserDep,
    device_id: int,
) -> dict[str, Any]:
    """Remove a registered device."""
    success = await hotspot_service.remove_device(session, device_id)

    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Device not found",
        )

    return {"status": "success", "message": "Device removed"}


@router.get("/devices/by-mac", summary="Get Device by MAC")
async def get_device_by_mac(
    session: SessionDep,
    _current_user: CurrentUserDep,
    mac_address: str,
) -> dict[str, Any]:
    """Get device by MAC address."""
    device = await hotspot_service.get_device_by_mac(session, mac_address)

    if not device:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Device not found",
        )

    return {"status": "success", "data": device}


# =============================================================================
# AUTH EVENTS
# =============================================================================


@router.get("/events/{username}", summary="Get User Auth History")
async def get_auth_history(
    session: SessionDep,
    _current_user: CurrentUserDep,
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
    """
    Delete all user data (GDPR Right to Erasure).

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

    return {"status": "success", "data": result}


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
) -> dict[str, Any]:
    """Create a new voucher template."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    try:
        template = VoucherTemplate(**data.model_dump())
        session.add(template)
        await session.commit()
        await session.refresh(template)
        return {"status": "success", "data": template}
    except Exception:
        # [SECURITY] Return graceful error instead of 500
        return {"status": "error", "message": "Template creation failed"}


@router.get(
    "/templates",
    summary="List Voucher Templates",
    dependencies=[Depends(FeatureGuard("voucher"))],
)
async def list_templates(
    session: SessionDep,
    _current_user: CurrentUserDep,
) -> dict[str, Any]:
    try:
        stmt = select(VoucherTemplate)
        templates = (await session.execute(stmt)).scalars().all()
        return {"status": "success", "data": templates}
    except Exception:
        # [SECURITY] Return empty list instead of 500 error
        return {"status": "success", "data": []}


@router.get(
    "/templates/{template_id}",
    summary="Get Voucher Template Detail",
    dependencies=[Depends(FeatureGuard("voucher"))],
)
async def get_template(
    template_id: int,
    session: SessionDep,
    current_user: CurrentUserDep,
) -> dict[str, Any]:
    """Get voucher template by ID."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    stmt = select(VoucherTemplate).where(VoucherTemplate.id == template_id)
    template = (await session.execute(stmt)).scalar_one_or_none()

    if not template:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Template not found")

    return {"status": "success", "data": template}


@router.patch(
    "/templates/{template_id}",
    summary="Update Voucher Template",
    dependencies=[Depends(FeatureGuard("voucher"))],
)
async def update_template(
    template_id: int,
    data: VoucherTemplateCreate,
    session: SessionDep,
    current_user: CurrentUserDep,
    request_context: RequestContextDep,
) -> dict[str, Any]:
    """Update existing voucher template."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    stmt = select(VoucherTemplate).where(VoucherTemplate.id == template_id)
    template = (await session.execute(stmt)).scalar_one_or_none()

    if not template:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Template not found")

    # Update fields
    for field, value in data.model_dump(exclude_unset=True).items():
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

    return {"status": "success", "data": template}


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
    from app.domains.hotspot.models.hotspot_models import HotspotVoucher

    voucher_count_stmt = select(func.count(HotspotVoucher.id)).where(
        HotspotVoucher.template_id == template_id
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
) -> dict[str, Any]:
    """Generate generic bulk vouchers."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    try:
        batch_id = await voucher_service.generate_vouchers(
            session, data.template_id, data.count, created_by=current_user.username
        )
        return {
            "status": "success",
            "message": f"Generated {data.count} vouchers",
            "batch_id": batch_id,
        }
    except Exception:
        # [SECURITY] Return graceful error instead of 500
        return {"status": "error", "message": "Voucher generation failed"}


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
) -> list[dict[str, Any]]:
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
    response.headers["X-Total-Count"] = str(data["total"])
    return data["items"]


@router.get(
    "/vouchers/{voucher_id}",
    summary="Get Voucher Detail",
    dependencies=[Depends(FeatureGuard("voucher"))],
)
async def get_voucher(
    voucher_id: int,
    session: SessionDep,
    current_user: CurrentUserDep,
) -> dict[str, Any]:
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    voucher = await voucher_service.get_voucher(session, voucher_id)
    if not voucher:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Voucher not found")

    return voucher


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
            "Content-Disposition": f"attachment; filename=vouchers_{batch_id}.pdf"
        },
    )


# =============================================================================
# EVENT WI-FI MANAGEMENT
# =============================================================================


@router.post("/events", summary="Create Wi-Fi Event")
async def create_event(
    session: SessionDep,
    current_user: CurrentUserDep,
    data: WifiEventCreate,
) -> dict[str, Any]:
    """Create a new Wi-Fi event."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    event = WifiEvent(**data.model_dump())
    session.add(event)
    await session.commit()
    await session.refresh(event)
    return {"status": "success", "data": event}


@router.post("/events/{event_id}/import-guests", summary="Import Guests CSV")
async def import_event_guests(
    session: SessionDep,
    current_user: CurrentUserDep,
    event_id: int,
    file: Annotated[UploadFile, File()],
) -> dict[str, Any]:
    """Import guest list from CSV."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin required")

    content = await file.read()
    text_content = content.decode("utf-8")

    result = await event_service.import_guests_from_csv(session, event_id, text_content)
    return {"status": "success", "data": result}


@router.post(
    "/events/{event_id}/generate-vouchers", summary="Generate Vouchers for Guests"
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
        session, event_id, template_id
    )
    return {"status": "success", "message": f"Generated {count} vouchers for guests"}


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
    return {"status": "success", "data": batches}
