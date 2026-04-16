from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status

from app.api import deps
from app.domains.billing.schemas.billing import (
    BandwidthProfileCreate,
    BandwidthProfilePublic,
    BandwidthProfileUpdate,
    InternetPlanCreate,
    InternetPlanPublic,
    InternetPlanUpdate,
    VoucherBatchPublic,
    VoucherGenerateRequest,
    VoucherPublic,
)
from app.domains.billing.services.billing_service import (
    bandwidth_profile_service,
    internet_plan_service,
    voucher_service,
)
from app.domains.identity.models.auth_types_model import Permission

router = APIRouter()


# ==============================================================================
# BANDWIDTH PROFILES
# ==============================================================================
@router.get(
    "/bandwidth-profiles",
    dependencies=[Depends(deps.PermissionChecker(Permission.BILLING_READ))],
)
async def read_bandwidth_profiles(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> list[BandwidthProfilePublic]:
    profiles = await bandwidth_profile_service.get_multi(
        session,
        skip=skip,
        limit=limit,
    )
    return [BandwidthProfilePublic.model_validate(p) for p in profiles]


@router.post(
    "/bandwidth-profiles",
    dependencies=[Depends(deps.PermissionChecker(Permission.BILLING_WRITE))],
    status_code=status.HTTP_201_CREATED,
)
async def create_bandwidth_profile(
    *,
    session: deps.SessionDep,
    profile_in: BandwidthProfileCreate,
    current_user: deps.CurrentUserDep,
) -> BandwidthProfilePublic:
    profile = await bandwidth_profile_service.create(
        session,
        obj_in=profile_in,
        created_by=current_user.username,
    )
    return BandwidthProfilePublic.model_validate(profile)


@router.get(
    "/bandwidth-profiles/{profile_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.BILLING_READ))],
)
async def read_bandwidth_profile(
    profile_id: int,
    session: deps.SessionDep,
) -> BandwidthProfilePublic:
    profile = await bandwidth_profile_service.get(session, id=profile_id)
    if not profile:
        raise HTTPException(status_code=404, detail="Bandwidth Profile not found")
    return BandwidthProfilePublic.model_validate(profile)


@router.patch(
    "/bandwidth-profiles/{profile_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.BILLING_WRITE))],
)
async def update_bandwidth_profile(
    *,
    session: deps.SessionDep,
    profile_id: int,
    profile_in: BandwidthProfileUpdate,
    current_user: deps.CurrentUserDep,
) -> BandwidthProfilePublic:
    profile = await bandwidth_profile_service.get(session, id=profile_id)
    if not profile:
        raise HTTPException(status_code=404, detail="Bandwidth Profile not found")
    updated = await bandwidth_profile_service.update(
        session,
        db_obj=profile,
        obj_in=profile_in,
        updated_by=current_user.username,
    )
    return BandwidthProfilePublic.model_validate(updated)


@router.delete(
    "/bandwidth-profiles/{profile_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.BILLING_WRITE))],
)
async def delete_bandwidth_profile(
    *,
    session: deps.SessionDep,
    profile_id: int,
) -> BandwidthProfilePublic:
    profile = await bandwidth_profile_service.get(session, id=profile_id)
    if not profile:
        raise HTTPException(status_code=404, detail="Bandwidth Profile not found")
    deleted = await bandwidth_profile_service.remove(session, id=profile_id)
    return BandwidthProfilePublic.model_validate(deleted)


# ==============================================================================
# INTERNET PLANS
# ==============================================================================
@router.get(
    "/internet-plans",
    dependencies=[Depends(deps.PermissionChecker(Permission.BILLING_READ))],
)
async def read_internet_plans(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> list[InternetPlanPublic]:
    plans = await internet_plan_service.get_multi(session, skip=skip, limit=limit)
    return [InternetPlanPublic.model_validate(p) for p in plans]


@router.post(
    "/internet-plans",
    dependencies=[Depends(deps.PermissionChecker(Permission.BILLING_WRITE))],
    status_code=status.HTTP_201_CREATED,
)
async def create_internet_plan(
    *,
    session: deps.SessionDep,
    plan_in: InternetPlanCreate,
    current_user: deps.CurrentUserDep,
) -> InternetPlanPublic:
    plan = await internet_plan_service.create(
        session,
        obj_in=plan_in,
        created_by=current_user.username,
    )
    return InternetPlanPublic.model_validate(plan)


@router.get(
    "/internet-plans/{plan_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.BILLING_READ))],
)
async def read_internet_plan(
    plan_id: int,
    session: deps.SessionDep,
) -> InternetPlanPublic:
    plan = await internet_plan_service.get(session, id=plan_id)
    if not plan:
        raise HTTPException(status_code=404, detail="Internet Plan not found")
    return InternetPlanPublic.model_validate(plan)


@router.patch(
    "/internet-plans/{plan_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.BILLING_WRITE))],
)
async def update_internet_plan(
    *,
    session: deps.SessionDep,
    plan_id: int,
    plan_in: InternetPlanUpdate,
    current_user: deps.CurrentUserDep,
) -> InternetPlanPublic:
    plan = await internet_plan_service.get(session, id=plan_id)
    if not plan:
        raise HTTPException(status_code=404, detail="Internet Plan not found")
    updated = await internet_plan_service.update(
        session,
        db_obj=plan,
        obj_in=plan_in,
        updated_by=current_user.username,
    )
    return InternetPlanPublic.model_validate(updated)


@router.delete(
    "/internet-plans/{plan_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.BILLING_WRITE))],
)
async def delete_internet_plan(
    *,
    session: deps.SessionDep,
    plan_id: int,
) -> InternetPlanPublic:
    plan = await internet_plan_service.get(session, id=plan_id)
    if not plan:
        raise HTTPException(status_code=404, detail="Internet Plan not found")
    deleted = await internet_plan_service.remove(session, id=plan_id)
    return InternetPlanPublic.model_validate(deleted)


# ==============================================================================
# VOUCHERS
# ==============================================================================
@router.post(
    "/vouchers/generate",
    dependencies=[Depends(deps.PermissionChecker(Permission.VOUCHER_GENERATE))],
)
async def generate_vouchers(
    *,
    session: deps.SessionDep,
    request: VoucherGenerateRequest,
    current_user: deps.CurrentUserDep,
) -> VoucherBatchPublic:
    """
    Generate batch of vouchers.
    """
    batch = await voucher_service.generate_batch(
        session,
        request=request,
        generated_by=current_user.username,
    )
    return VoucherBatchPublic.model_validate(batch)


@router.post(
    "/vouchers/generate-bulk",
    summary="Generate Bulk Vouchers (Background)",
    dependencies=[Depends(deps.PermissionChecker(Permission.VOUCHER_GENERATE))],
)
async def generate_bulk_vouchers(
    *,
    plan_id: int,
    quantity: int,
    prefix: str = "V",
    current_user: deps.CurrentUserDep,
) -> dict:
    """
    Generate large batch of vouchers via background task.

    - **plan_id**: Internet plan ID
    - **quantity**: Number of vouchers (up to 10,000)
    - **prefix**: Code prefix (default: V)

    Returns task_id to check status.
    """
    import uuid

    from app.tasks.generation import generate_bulk_vouchers as bulk_task

    if quantity < 1 or quantity > 10000:
        raise HTTPException(
            status_code=400,
            detail="Quantity must be between 1 and 10,000",
        )

    batch_id = str(uuid.uuid4())

    # Queue background task
    task = await bulk_task.kiq(
        batch_id=batch_id,
        quantity=quantity,
        plan_id=plan_id,
        prefix=prefix,
        created_by=current_user.username,
    )

    return {
        "status": "queued",
        "batch_id": batch_id,
        "task_id": task.task_id,
        "quantity": quantity,
        "plan_id": plan_id,
        "message": f"Generating {quantity} vouchers in background",
    }


@router.get(
    "/vouchers",
    summary="List Vouchers",
    dependencies=[Depends(deps.PermissionChecker(Permission.BILLING_READ))],
)
async def list_vouchers(
    session: deps.SessionDep,
    batch_id: int | None = None,
    status: str | None = None,
    plan_id: int | None = None,
    limit: int = 100,
    offset: int = 0,
) -> dict:
    """
    List vouchers with optional filters.

    - **batch_id**: Filter by batch
    - **status**: Filter by status (generated, active, expired, blocked)
    - **plan_id**: Filter by internet plan
    """
    from app.domains.billing.models.billing import VoucherStatus as VS

    status_enum = VS(status) if status else None
    vouchers = await voucher_service.list_vouchers(
        session,
        batch_id=batch_id,
        status=status_enum,
        plan_id=plan_id,
        limit=limit,
        offset=offset,
    )
    return {
        "status": "success",
        "count": len(vouchers),
        "data": [VoucherPublic.model_validate(v) for v in vouchers],
    }


@router.post(
    "/vouchers/{voucher_id}/revoke",
    summary="Revoke Voucher",
    dependencies=[Depends(deps.PermissionChecker(Permission.VOUCHER_GENERATE))],
)
async def revoke_voucher(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    voucher_id: int,
    reason: str | None = None,
) -> dict:
    """
    Revoke/block a voucher.

    The voucher will be blocked and cannot be used for login.
    """
    voucher = await voucher_service.revoke_voucher(
        session,
        voucher_id=voucher_id,
        reason=reason,
        revoked_by=current_user.username,
    )
    if not voucher:
        raise HTTPException(status_code=404, detail="Voucher not found")

    return {
        "status": "success",
        "message": f"Voucher {voucher.code} has been revoked",
        "data": VoucherPublic.model_validate(voucher),
    }


@router.post(
    "/vouchers/{voucher_id}/reactivate",
    summary="Reactivate Voucher",
    dependencies=[Depends(deps.PermissionChecker(Permission.VOUCHER_GENERATE))],
)
async def reactivate_voucher(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    voucher_id: int,
) -> dict:
    """
    Reactivate a blocked voucher.

    Restores the voucher to its previous status.
    """
    try:
        voucher = await voucher_service.reactivate_voucher(
            session,
            voucher_id=voucher_id,
            reactivated_by=current_user.username,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e

    if not voucher:
        raise HTTPException(status_code=404, detail="Voucher not found")

    return {
        "status": "success",
        "message": f"Voucher {voucher.code} has been reactivated",
        "data": VoucherPublic.model_validate(voucher),
    }


# ==============================================================================
# QUOTA MANAGEMENT
# ==============================================================================


@router.get(
    "/vouchers/{code}/quota",
    summary="Check Voucher Quota",
    dependencies=[Depends(deps.PermissionChecker(Permission.BILLING_READ))],
)
async def check_voucher_quota(
    code: str,
    session: deps.SessionDep,
) -> dict[str, Any]:
    """
    Check quota status for a voucher.

    Returns:
    - Data usage vs limit
    - Time usage vs limit
    - Daily usage vs limit
    - Expiration status
    """
    from app.domains.billing.services.quota_service import quota_service

    result = await quota_service.check_voucher_quota(session, voucher_code=code)
    if not result:
        raise HTTPException(status_code=404, detail="Voucher not found")
    return result


@router.get(
    "/users/{username}/usage",
    summary="Get User Usage Summary",
    dependencies=[Depends(deps.PermissionChecker(Permission.BILLING_READ))],
)
async def get_user_usage(
    username: str,
    session: deps.SessionDep,
    days: int = 30,
) -> dict[str, Any]:
    """
    Get usage summary for a RADIUS user.

    Returns total data transferred and session time for the specified period.
    """
    from app.domains.billing.services.quota_service import quota_service

    return await quota_service.get_user_usage(session, username=username, days=days)


# ==============================================================================
# QR CODE GENERATION
# ==============================================================================
@router.get(
    "/vouchers/{voucher_id}/qr",
    summary="Get Voucher QR Code",
    dependencies=[Depends(deps.PermissionChecker(Permission.BILLING_READ))],
    responses={
        200: {
            "content": {"image/png": {}},
            "description": "QR Code image for the voucher",
        },
    },
)
async def get_voucher_qr(
    voucher_id: int,
    session: deps.SessionDep,
    size: int = 200,
) -> Any:
    """
    Generate QR code image for a voucher.

    The QR code contains the voucher code for easy scanning.

    - **voucher_id**: Voucher ID
    - **size**: QR code size in pixels (default: 200, max: 500)
    """
    import io

    import qrcode
    from fastapi.responses import StreamingResponse

    # Limit size
    size = min(max(size, 50), 500)

    # Get voucher
    voucher = await voucher_service.get_voucher_by_id(session, voucher_id)
    if not voucher:
        raise HTTPException(status_code=404, detail="Voucher not found")

    # Generate QR code
    qr = qrcode.QRCode(
        version=1,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=10,
        border=2,
    )
    qr.add_data(voucher.code)
    qr.make(fit=True)

    img = qr.make_image(fill_color="black", back_color="white")

    # Resize if needed
    if img.size[0] != size:
        img = img.resize((size, size))

    # Return as PNG stream
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)

    return StreamingResponse(
        buf,
        media_type="image/png",
        headers={
            "Content-Disposition": f'inline; filename="voucher-{voucher.code}.png"',
            "Cache-Control": "public, max-age=86400",
        },
    )


@router.get(
    "/vouchers/code/{code}/qr",
    summary="Get Voucher QR Code by Code",
    responses={
        200: {
            "content": {"image/png": {}},
            "description": "QR Code image for the voucher",
        },
    },
)
async def get_voucher_qr_by_code(
    code: str,
    session: deps.SessionDep,
    size: int = 200,
) -> Any:
    """
    Generate QR code image for a voucher using voucher code.

    This is a public endpoint for printing vouchers.

    - **code**: Voucher code string
    - **size**: QR code size in pixels (default: 200, max: 500)
    """
    import io

    import qrcode
    from fastapi.responses import StreamingResponse

    # Limit size
    size = min(max(size, 50), 500)

    # Verify voucher exists
    voucher = await voucher_service.get_voucher_by_code(session, code)
    if not voucher:
        raise HTTPException(status_code=404, detail="Voucher not found")

    # Generate QR code
    qr = qrcode.QRCode(
        version=1,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=10,
        border=2,
    )
    qr.add_data(code)
    qr.make(fit=True)

    img = qr.make_image(fill_color="black", back_color="white")

    # Resize if needed
    if img.size[0] != size:
        img = img.resize((size, size))

    # Return as PNG stream
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)

    return StreamingResponse(
        buf,
        media_type="image/png",
        headers={
            "Content-Disposition": f'inline; filename="voucher-{code}.png"',
            "Cache-Control": "public, max-age=86400",
        },
    )
