from typing import Any

from fastapi import APIRouter, Depends, HTTPException

from app.api import deps
from app.domains.identity.models.auth_types_model import Permission
from app.domains.topology.schemas.credential import (
    DeviceCredentialCreate,
    DeviceCredentialRead,
    DeviceCredentialUpdate,
)
from app.domains.topology.schemas.discovery import (
    DevicePromoteRequest,
    DiscoveryScanRequest,
    DiscoveryScanResponse,
    DiscoveryScanResult,
    SNMPDeviceInfo,
)
from app.domains.topology.schemas.rack import (
    RackCreate,
    RackRead,
    RackUpdate,
)
from app.domains.topology.schemas.room import (
    RoomCreate,
    RoomRead,
    RoomUpdate,
)
from app.domains.topology.schemas.site import (
    SiteCreate,
    SiteRead,
    SiteUpdate,
)
from app.domains.topology.schemas.visual import TopologyGraph
from app.domains.topology.services.credential_service import credential_service
from app.domains.topology.services.discovery_service import discovery_service
from app.domains.topology.services.topology_service import (
    rack_service,
    room_service,
    site_service,
)
from app.domains.topology.services.visual_service import topology_visual_service

router = APIRouter()


# ==============================================================================
# SITES
# ==============================================================================
@router.get(
    "/sites",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_READ))],
)
async def read_sites(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> list[SiteRead]:
    sites = await site_service.get_multi(session, skip=skip, limit=limit)
    return [SiteRead.model_validate(s) for s in sites]


@router.post(
    "/sites",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_WRITE))],
)
async def create_site(
    *,
    session: deps.SessionDep,
    site_in: SiteCreate,
    current_user: deps.CurrentUserDep,
) -> SiteRead:
    site = await site_service.create(
        session, obj_in=site_in, created_by=current_user.username
    )
    return SiteRead.model_validate(site)


@router.get(
    "/sites/{site_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_READ))],
)
async def read_site(
    site_id: int,
    session: deps.SessionDep,
) -> SiteRead:
    site = await site_service.get(session, id=site_id)
    if not site:
        raise HTTPException(status_code=404, detail="Site not found")
    return SiteRead.model_validate(site)


@router.patch(
    "/sites/{site_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_WRITE))],
)
async def update_site(
    *,
    session: deps.SessionDep,
    site_id: int,
    site_in: SiteUpdate,
    current_user: deps.CurrentUserDep,
) -> SiteRead:
    site = await site_service.get(session, id=site_id)
    if not site:
        raise HTTPException(status_code=404, detail="Site not found")
    updated = await site_service.update(
        session, db_obj=site, obj_in=site_in, updated_by=current_user.username
    )
    return SiteRead.model_validate(updated)


@router.delete(
    "/sites/{site_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_WRITE))],
)
async def delete_site(
    *,
    session: deps.SessionDep,
    site_id: int,
) -> SiteRead:
    site = await site_service.get(session, id=site_id)
    if not site:
        raise HTTPException(status_code=404, detail="Site not found")
    deleted = await site_service.remove(session, id=site_id)
    return SiteRead.model_validate(deleted)


# ==============================================================================
# ROOMS
# ==============================================================================
@router.get(
    "/rooms",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_READ))],
)
async def read_rooms(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> list[RoomRead]:
    rooms = await room_service.get_multi(session, skip=skip, limit=limit)
    return [RoomRead.model_validate(r) for r in rooms]


@router.post(
    "/rooms",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_WRITE))],
)
async def create_room(
    *,
    session: deps.SessionDep,
    room_in: RoomCreate,
    current_user: deps.CurrentUserDep,
) -> RoomRead:
    room = await room_service.create(
        session, obj_in=room_in, created_by=current_user.username
    )
    return RoomRead.model_validate(room)


@router.get(
    "/rooms/{room_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_READ))],
)
async def read_room(
    room_id: int,
    session: deps.SessionDep,
) -> RoomRead:
    room = await room_service.get(session, id=room_id)
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    return RoomRead.model_validate(room)


@router.patch(
    "/rooms/{room_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_WRITE))],
)
async def update_room(
    *,
    session: deps.SessionDep,
    room_id: int,
    room_in: RoomUpdate,
    current_user: deps.CurrentUserDep,
) -> RoomRead:
    room = await room_service.get(session, id=room_id)
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    updated = await room_service.update(
        session, db_obj=room, obj_in=room_in, updated_by=current_user.username
    )
    return RoomRead.model_validate(updated)


@router.delete(
    "/rooms/{room_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_WRITE))],
)
async def delete_room(
    *,
    session: deps.SessionDep,
    room_id: int,
) -> RoomRead:
    room = await room_service.get(session, id=room_id)
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    deleted = await room_service.remove(session, id=room_id)
    return RoomRead.model_validate(deleted)


# ==============================================================================
# RACKS
# ==============================================================================
@router.get(
    "/racks",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_READ))],
)
async def read_racks(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> list[RackRead]:
    racks = await rack_service.get_multi(session, skip=skip, limit=limit)
    return [RackRead.model_validate(r) for r in racks]


@router.post(
    "/racks",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_WRITE))],
)
async def create_rack(
    *,
    session: deps.SessionDep,
    rack_in: RackCreate,
    current_user: deps.CurrentUserDep,
) -> RackRead:
    rack = await rack_service.create(
        session, obj_in=rack_in, created_by=current_user.username
    )
    return RackRead.model_validate(rack)


@router.get(
    "/racks/{rack_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_READ))],
)
async def read_rack(
    rack_id: int,
    session: deps.SessionDep,
) -> RackRead:
    rack = await rack_service.get(session, id=rack_id)
    if not rack:
        raise HTTPException(status_code=404, detail="Rack not found")
    return RackRead.model_validate(rack)


@router.patch(
    "/racks/{rack_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_WRITE))],
)
async def update_rack(
    *,
    session: deps.SessionDep,
    rack_id: int,
    rack_in: RackUpdate,
    current_user: deps.CurrentUserDep,
) -> RackRead:
    rack = await rack_service.get(session, id=rack_id)
    if not rack:
        raise HTTPException(status_code=404, detail="Rack not found")
    updated = await rack_service.update(
        session, db_obj=rack, obj_in=rack_in, updated_by=current_user.username
    )
    return RackRead.model_validate(updated)


@router.delete(
    "/racks/{rack_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_WRITE))],
)
async def delete_rack(
    *,
    session: deps.SessionDep,
    rack_id: int,
) -> RackRead:
    rack = await rack_service.get(session, id=rack_id)
    if not rack:
        raise HTTPException(status_code=404, detail="Rack not found")
    deleted = await rack_service.remove(session, id=rack_id)
    return RackRead.model_validate(deleted)


# ==============================================================================
# VISUALIZATION (Graph API)
# ==============================================================================
@router.get(
    "/visual",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_READ))],
)
async def get_topology_graph(
    session: deps.SessionDep,
) -> TopologyGraph:
    """
    Get full topology graph (Nodes & Edges) for visualization.
    """
    return await topology_visual_service.get_graph(session)


@router.get(
    "/visual/enhanced",
    summary="Get Advanced Topology Graph",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_READ))],
)
async def get_enhanced_topology_graph(
    session: deps.SessionDep,
) -> TopologyGraph:
    """
    Get enriched topology graph with:
    - Zabbix Real-time Status
    - AI Risk Scores
    - Asset Inventory
    """
    return await topology_visual_service.get_enhanced_graph(session)


# ==============================================================================
# LOCATION & DASHBOARD
# ==============================================================================
@router.get(
    "/locations/dashboard",
    summary="Get Location Dashboard Stats",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_READ))],
)
async def get_location_dashboard(
    session: deps.SessionDep,
) -> dict:
    """
    Get aggregated location statistics for dashboard.
    - Active Users per Site
    - Top Rooms by Occupancy
    """
    from sqlalchemy import desc, func, select

    from app.domains.topology.models.location_model import UserCurrentLocation

    # 1. Active Users per Site
    site_stmt = (
        select(UserCurrentLocation.site_code, func.count(UserCurrentLocation.username))  # type: ignore[arg-type]
        .group_by(UserCurrentLocation.site_code)
        .order_by(desc(func.count(UserCurrentLocation.username)))  # type: ignore[arg-type]
    )
    site_res = await session.execute(site_stmt)
    sites_data = [
        {"site": code or "Unknown", "count": count} for code, count in site_res.all()
    ]

    # 2. Top Rooms (Global)
    room_stmt = (
        select(UserCurrentLocation.room_name, func.count(UserCurrentLocation.username))  # type: ignore[arg-type]
        .where(UserCurrentLocation.room_name.is_not(None))  # type: ignore[union-attr]
        .group_by(UserCurrentLocation.room_name)
        .order_by(desc(func.count(UserCurrentLocation.username)))  # type: ignore[arg-type]
        .limit(10)
    )
    room_res = await session.execute(room_stmt)
    rooms_data = [{"room": name, "count": count} for name, count in room_res.all()]

    # 3. Total Active Tracked Users
    total_users = await session.scalar(select(func.count(UserCurrentLocation.username)))  # type: ignore[arg-type]

    return {
        "total_active_users": total_users or 0,
        "users_by_site": sites_data,
        "top_rooms": rooms_data,
    }


# ==============================================================================
# NETWORK DISCOVERY (SNMP Scanning)
# ==============================================================================
@router.post(
    "/discovery/scan",
    summary="Start Network Discovery Scan",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_WRITE))],
)
async def start_discovery_scan(
    *,
    session: deps.SessionDep,
    scan_request: DiscoveryScanRequest,
) -> DiscoveryScanResponse:
    """
    Start a network discovery scan using SNMP.

    The scan is processed asynchronously by the Go Engine.
    Use the returned request_id to check scan progress.
    """
    try:
        request_id = await discovery_service.start_network_scan(
            session=session,
            cidr=scan_request.cidr,
            snmp_community=scan_request.snmp_community,
        )

        return DiscoveryScanResponse(
            request_id=request_id,
            status="queued",
            message=f"Network scan started for {scan_request.cidr}",
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Failed to start scan: {e!s}"
        ) from e


@router.get(
    "/discovery/scan/{request_id}",
    summary="Get Discovery Scan Results",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_READ))],
)
async def get_discovery_scan_result(
    request_id: str,
) -> DiscoveryScanResult:
    """
    Get the results of a discovery scan.

    Returns the scan status and discovered devices with SNMP information.
    """
    result = await discovery_service.check_scan_result(request_id)

    if not result:
        raise HTTPException(
            status_code=404,
            detail="Scan results not found or expired",
        )

    # Parse results into structured format
    devices = []
    for device_result in result.get("results", []):
        devices.append(
            SNMPDeviceInfo(
                ip=device_result.get("target", "unknown"),
                status=device_result.get("status", "unknown"),
                sys_descr=device_result.get("oids", {}).get("1.3.6.1.2.1.1.1.0"),
                sys_name=device_result.get("oids", {}).get("1.3.6.1.2.1.1.5.0"),
                sys_uptime=device_result.get("oids", {}).get("1.3.6.1.2.1.1.3.0"),
                sys_contact=device_result.get("oids", {}).get("1.3.6.1.2.1.1.4.0"),
                sys_location=device_result.get("oids", {}).get("1.3.6.1.2.1.1.6.0"),
                error=device_result.get("error"),
            )
        )

    return DiscoveryScanResult(
        request_id=request_id,
        status="completed",
        total_hosts=len(devices),
        discovered_devices=devices,
    )


@router.post(
    "/discovery/promote",
    summary="Promote Discovered Device to NAS",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_WRITE))],
)
async def promote_device_to_nas(
    *,
    session: deps.SessionDep,
    promote_request: DevicePromoteRequest,
    current_user: deps.CurrentUserDep,
) -> dict:
    """
    Promote a discovered device to a RADIUS NAS (Network Access Server).

    This adds the device to the radnas table for RADIUS authentication.
    """
    try:
        nas = await discovery_service.promote_to_nas(
            session=session,
            ip=promote_request.ip,
            shortname=promote_request.shortname,
            secret=promote_request.secret,
            description=promote_request.description,
            nas_type=promote_request.nas_type,
            created_by=current_user.username,
        )

        return {
            "success": True,
            "message": f"Device {promote_request.ip} promoted to NAS",
            "nas_id": nas.id,
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
        raise HTTPException(
            status_code=500, detail=f"Failed to promote device: {e!s}"
        ) from e


# ==============================================================================
# DEVICE CREDENTIALS & GROUPS
# ==============================================================================
@router.get(
    "/device-credentials",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_READ))],
)
async def list_credentials(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> dict[str, Any]:
    """List all device credentials."""
    creds = await credential_service.get_multi(session, skip=skip, limit=limit)
    return {"data": [DeviceCredentialRead.model_validate(c) for c in creds]}


@router.post(
    "/device-credentials",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_WRITE))],
)
async def create_credential(
    *,
    session: deps.SessionDep,
    obj_in: DeviceCredentialCreate,
    current_user: deps.CurrentUserDep,
) -> DeviceCredentialRead:
    """Create a new device credential."""
    cred = await credential_service.create(
        session, obj_in=obj_in, created_by=current_user.username
    )
    return DeviceCredentialRead.model_validate(cred)


@router.put(
    "/device-credentials/{cred_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_WRITE))],
)
async def update_credential(
    *,
    session: deps.SessionDep,
    cred_id: int,
    obj_in: DeviceCredentialUpdate,
) -> DeviceCredentialRead:
    """Update a device credential."""
    cred = await credential_service.get(session, id=cred_id)
    if not cred:
        raise HTTPException(status_code=404, detail="Credential not found")
    updated = await credential_service.update(session, db_obj=cred, obj_in=obj_in)
    return DeviceCredentialRead.model_validate(updated)


@router.delete(
    "/device-credentials/{cred_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_WRITE))],
)
async def delete_credential(
    *,
    session: deps.SessionDep,
    cred_id: int,
) -> dict[str, Any]:
    """Delete a device credential."""
    cred = await credential_service.remove(session, id=cred_id)
    if not cred:
        raise HTTPException(status_code=404, detail="Credential not found")
    return {"success": True, "id": cred_id}


@router.get(
    "/device-groups",
    dependencies=[Depends(deps.PermissionChecker(Permission.TOPOLOGY_READ))],
)
async def list_device_groups(
    session: deps.SessionDep,
) -> dict[str, Any]:
    """
    List device groups (logical grouping).
    Currently returns a placeholder list until Group Model is implemented.
    """
    # [ROADMAP] DeviceGroup model planned for v2.1 release
    # Will support: grouping by location, function, VLAN, or custom tags
    # Tracking: CNIAP-2024-Q4-TOPOLOGY-GROUPS
    return {"data": []}
