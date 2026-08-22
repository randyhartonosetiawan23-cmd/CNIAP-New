import uuid
from typing import Any

import structlog
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlmodel import select

from app.api import deps
from app.common.schemas.messages_schema import CoAAction, CoAGenericRequest, CoARequest
from app.core.db import get_async_session
from app.core.messaging import send_to_go_engine, wait_for_result
from app.domains.identity.models.auth_types_model import Permission
from app.domains.radius.models.coa_audit import CoAAudit, CoAStatus
from app.domains.radius.models.radius_models import RadAcct
from app.domains.radius.services.nas_service import nas_service

router = APIRouter()

# --- SCHEMAS ---


class CoABaseRequest(BaseModel):
    username: str = Field(..., description="Target Radius Username")
    nas_ip: str | None = Field(
        default=None,
        description="Target NAS IP. If None, auto-detected from active session.",
    )


class CoABandwidthRequest(CoABaseRequest):
    max_down_kbps: int = Field(..., gt=0, description="Max Download in Kbps")
    max_up_kbps: int = Field(..., gt=0, description="Max Upload in Kbps")


class CoAVlanRequest(CoABaseRequest):
    vlan_id: int = Field(..., gt=0, le=4094, description="New VLAN ID")


class DisconnectRequest(CoABaseRequest):
    pass


# --- LOGIC HELPER ---


async def _resolve_nas_context(
    session: deps.SessionDep,
    username: str,
    nas_ip_input: str | None,
) -> tuple[str, str]:
    """Resolve NAS IP and Secret.
    Returns: (nas_ip_str, secret_str)
    Raises: HTTPException
    """
    nas_ip = nas_ip_input

    # 1. Auto-detect NAS IP from active session if missing
    if not nas_ip:
        stmt = (
            select(RadAcct)
            .where(RadAcct.username == username)
            .where(RadAcct.acctstoptime.is_(None))  # type: ignore[union-attr]
            .order_by(RadAcct.acctstarttime.desc())  # type: ignore[union-attr]  # Latest
        )
        result = await session.execute(stmt)
        active_session = result.scalars().first()

        if not active_session:
            detail = (
                f"No active session found for user '{username}'. Please specify NAS IP."
            )
            raise HTTPException(status_code=404, detail=detail)

        nas_ip = active_session.nasipaddress

    # 2. Lookup NAS Secret
    nas = await nas_service.get_by_nasname(session, nasname=nas_ip)
    if not nas:
        raise HTTPException(
            status_code=404,
            detail=f"NAS '{nas_ip}' not found in registry.",
        )

    return nas_ip, nas.secret


# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : _audit_dispatch() wraps send_to_go_engine with durable
#               audit-before-dispatch using idempotency keys.
# REASON      : Three live endpoints dispatched CoA/PoD without any audit
#               trail; duplicates caused double NAS actions.
# RISK        : Dispatch fails closed when audit insert fails; duplicate
#               key returns 409 Conflict.
# MITIGATION  : Columns nullable; revert restores fire-and-forget.
# TESTING     : Integration tests pending staging soak.
# APPROVAL    : Randy Hartono Setiawan
# REF         : docs/adr/0004-radius-session-identity-accounting-v2.md
# ============================================================
async def _audit_dispatch(
    *,
    username: str,
    nas_ip: str,
    request_type: str,
    task_id: str,
    queue: str,
    message: Any,
    attributes: Any = None,
) -> None:
    """Audit-first dispatch: PENDING row committed before publish."""
    try:
        async with get_async_session() as audit_session:
            audit_entry = CoAAudit(
                username=username,
                nas_ip=nas_ip,
                request_type=request_type,
                attributes=attributes if isinstance(attributes, dict) else {},
                status=CoAStatus.PENDING,
                request_id=task_id,
                idempotency_key=task_id,
            )
            audit_session.add(audit_entry)
            await audit_session.commit()
    except IntegrityError as _dup_exc:
        raise HTTPException(
            status_code=409,
            detail="Duplicate dispatch: identical CoA action already in flight.",
        ) from _dup_exc
    except Exception as _audit_exc:
        # Fail-closed.
        raise HTTPException(
            status_code=503,
            detail="Audit persistence unavailable; dispatch aborted.",
        ) from _audit_exc

    await send_to_go_engine(queue=queue, message=message)

    try:
        async with get_async_session() as audit_session:
            from sqlalchemy import select as _sa_select

            stmt = _sa_select(CoAAudit).where(CoAAudit.request_id == task_id)
            res = await audit_session.execute(stmt)
            audit = res.scalars().first()
            if audit and audit.dispatched_at is None:
                from datetime import UTC as _UTC
                from datetime import datetime as _dt

                audit.status = CoAStatus.SENT
                audit.dispatched_at = _dt.now(_UTC)
                audit.updated_at = _dt.now(_UTC)
                await audit_session.commit()
    except Exception as _disp_exc:
        structlog.get_logger("coa.api").warning(
            "coa.api.dispatched_at_update_failed",
            task_id=task_id,
            error=str(_disp_exc),
        )



# --- ENDPOINTS ---


@router.post(
    "/bandwidth",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
    summary="Live Bandwidth Change (CoA)",
)
async def change_bandwidth_live(
    request: CoABandwidthRequest,
    session: deps.SessionDep,
) -> dict[str, Any]:
    """Send CoA-Request to update user bandwidth immediately (via Go Engine).
    """
    nas_ip, secret_val = await _resolve_nas_context(
        session,
        request.username,
        request.nas_ip,
    )

    task_id = str(uuid.uuid4())
    message = CoAGenericRequest(
        task_id=task_id,
        nas_ip=nas_ip,
        secret=secret_val,
        attributes={
            "User-Name": request.username,
            "WISPr-Bandwidth-Max-Down": request.max_down_kbps
            * 1024,  # Go expects raw bps
            "WISPr-Bandwidth-Max-Up": request.max_up_kbps * 1024,
        },
    )

    await _audit_dispatch(
        username=request.username,
        nas_ip=nas_ip,
        request_type="change_bandwidth",
        task_id=task_id,
        queue="go.coa.generic",
        message=message,
        attributes=message.attributes,
    )

    result = await wait_for_result(task_id=task_id, result_queue="go.coa.results")

    if not result or not result.get("success"):
        error = result.get("error") if result else "Timeout"
        raise HTTPException(
            status_code=502,
            detail=f"NAS rejected CoA request: {error}",
        )

    return {
        "success": True,
        "message": f"Bandwidth updated for {request.username} on {nas_ip}",
        "target": {"down": request.max_down_kbps, "up": request.max_up_kbps},
        "engine": "go",
        "latency_ms": result.get("latency_ms"),
    }


@router.post(
    "/vlan",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
    summary="Live VLAN Reassignment (CoA)",
)
async def change_vlan_live(
    request: CoAVlanRequest,
    session: deps.SessionDep,
) -> dict[str, Any]:
    """Send CoA-Request to switch user VLAN immediately (via Go Engine).
    """
    nas_ip, secret_val = await _resolve_nas_context(
        session,
        request.username,
        request.nas_ip,
    )

    task_id = str(uuid.uuid4())
    message = CoAGenericRequest(
        task_id=task_id,
        nas_ip=nas_ip,
        secret=secret_val,
        attributes={
            "User-Name": request.username,
            "Tunnel-Type": 13,  # VLAN
            "Tunnel-Medium-Type": 6,  # 802
            "Tunnel-Private-Group-Id": str(request.vlan_id),
        },
    )

    await _audit_dispatch(
        username=request.username,
        nas_ip=nas_ip,
        request_type="change_vlan",
        task_id=task_id,
        queue="go.coa.generic",
        message=message,
        attributes=message.attributes,
    )

    result = await wait_for_result(task_id=task_id, result_queue="go.coa.results")

    if not result or not result.get("success"):
        error = result.get("error") if result else "Timeout"
        raise HTTPException(
            status_code=502,
            detail=f"NAS rejected CoA request: {error}",
        )

    return {
        "success": True,
        "message": f"VLAN updated for {request.username} on {nas_ip}",
        "target": {"vlan_id": request.vlan_id},
        "engine": "go",
        "latency_ms": result.get("latency_ms"),
    }


@router.post(
    "/disconnect",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
    summary="Disconnect User (PoD)",
)
async def disconnect_user(
    request: DisconnectRequest,
    session: deps.SessionDep,
) -> dict[str, Any]:
    """Send Disconnect-Request (Packet of Disconnect - PoD) to kick user (via Go Engine).
    """
    nas_ip, secret_val = await _resolve_nas_context(
        session,
        request.username,
        request.nas_ip,
    )

    # Use standard CoARequest for Disconnect (legacy support)
    # We need to fetch Acct-Session-Id and MAC to fill the struct properly for Go.
    stmt = (
        select(RadAcct)
        .where(RadAcct.username == request.username)
        .where(RadAcct.acctstoptime.is_(None))  # type: ignore[union-attr]
        .order_by(RadAcct.acctstarttime.desc())  # type: ignore[union-attr]
    )
    result = await session.execute(stmt)
    active_session = result.scalars().first()

    if not active_session:
        raise HTTPException(
            status_code=404,
            detail=f"No active session found for user '{request.username}'. Cannot disconnect.",
        )

    acct_session_id = active_session.acctsessionid
    session_db_id = active_session.radacctid or 0

    task_id = str(uuid.uuid4())

    import structlog
    coa_logger = structlog.get_logger("coa.api")
    coa_logger.info(
        "coa.api.debug_before_send",
        username=request.username,
        nas_ip=nas_ip,
        session_id=acct_session_id,
        framed_ip=str(active_session.framedipaddress) if active_session.framedipaddress else None,
        calling_station_id=active_session.callingstationid,
    )

    message = CoARequest(
        task_id=task_id,
        action=CoAAction.DISCONNECT,
        session_id=session_db_id,
        nas_ip=nas_ip,
        username=request.username,
        acct_session_id=acct_session_id,
        secret=secret_val,
        framed_ip=str(active_session.framedipaddress) if active_session.framedipaddress else None,
        calling_station_id=active_session.callingstationid,
    )

    await _audit_dispatch(
        username=request.username,
        nas_ip=nas_ip,
        request_type="disconnect",
        task_id=task_id,
        queue="go.coa.requests",
        message=message,
    )

    task_result = await wait_for_result(task_id=task_id, result_queue="go.coa.results")

    if not task_result or not task_result.get("success"):
        error = task_result.get("error") if task_result else "Timeout"
        raise HTTPException(
            status_code=502,
            detail=f"NAS rejected Disconnect request: {error}",
        )

    return {
        "success": True,
        "message": f"User {request.username} disconnected from {nas_ip}",
        "engine": "go",
        "latency_ms": task_result.get("latency_ms"),
    }
