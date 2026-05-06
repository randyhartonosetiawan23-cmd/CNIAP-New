import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlmodel import select

from app.api import deps
from app.common.schemas.messages_schema import CoAAction, CoAGenericRequest, CoARequest
from app.core.messaging import send_to_go_engine, wait_for_result
from app.domains.identity.models.auth_types_model import Permission
from app.domains.radius.models.radius_models import RadAcct
from app.domains.radius.services.nas_service import nas_service

# radius_coa_service removed (delegated to Go)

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

    await send_to_go_engine(queue="go.coa.generic", message=message)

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

    await send_to_go_engine(queue="go.coa.generic", message=message)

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
    # Need session_id and acct_session_id.
    # Logic in _resolve_nas_context might need to return acct_session_id too
    # if we want to be strict.
    # But GenericCoA can also do disconnect if attributes are right?
    # No, Disconnect-Request is Code 40. GenericCoA is Code 43.
    # So we MUST use the correct method.
    # Go Engine: HandleDisconnect uses DisconnectRequest struct.
    # Python schema: CoARequest.

    # We need to fetch Acct-Session-Id to fill the struct properly for Go.
    stmt = (
        select(RadAcct)
        .where(RadAcct.username == request.username)
        .where(RadAcct.acctstoptime.is_(None))  # type: ignore[union-attr]
        .order_by(RadAcct.acctstarttime.desc())  # type: ignore[union-attr]
    )
    result = await session.execute(stmt)
    active_session = result.scalars().first()

    acct_session_id = active_session.acctsessionid if active_session else "unknown"
    session_db_id = active_session.radacctid if active_session else 0

    task_id = str(uuid.uuid4())

    # Python CoARequest schema matches Go DisconnectRequest roughly.
    # But Go DisconnectRequest has Secret, Python CoARequest previously
    # had NO Secret field in schema. Check messages_schema.py again.
    # I did NOT add secret to CoARequest, only to CoAGenericRequest.
    # If standard disconnect needs secret, and CoARequest lacks it,
    # Go will fail (empty secret).

    # Strategy: Use CoAGenericRequest with secret, but how to tell Go
    # to send Disconnect (40)? Go SendGenericCoA only sends CoA-Request (43).

    # FIX: Update CoARequest schema to include Secret as well,
    # OR use Generic request? I'll update CoARequest schema NOW.

    message = CoARequest(
        task_id=task_id,
        action=CoAAction.DISCONNECT,
        session_id=session_db_id,  # type: ignore
        nas_ip=nas_ip,
        username=request.username,
        acct_session_id=acct_session_id,
        secret=secret_val,
        framed_ip=str(active_session.framedipaddress) if active_session and active_session.framedipaddress else None,
    )

    await send_to_go_engine(queue="go.coa.requests", message=message)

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
