from fastapi import APIRouter, Depends, HTTPException

from app.api import deps
from app.domains.identity.models.auth_types_model import Permission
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
