"""
Building Management Endpoints.
"""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query

from app.api import deps
from app.domains.identity.models.auth_types_model import Permission
from app.domains.topology.models.topology import Room, Site
from app.domains.topology.services.building_service import building_service

router = APIRouter()


@router.get("/", response_model=list[Site])
async def list_sites(
    session: deps.SessionDep,
    current_user: Annotated[deps.CurrentUserDep, Depends(deps.get_current_active_user)],
    skip: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 100,
) -> Any:
    """
    Retrieve sites (buildings).
    """
    return await building_service.list_sites(session, skip=skip, limit=limit)


@router.post("/", response_model=Site)
async def create_site(
    *,
    session: deps.SessionDep,
    current_user: Annotated[
        deps.CurrentUserDep,
        Depends(deps.PermissionChecker(Permission.TOPOLOGY_WRITE)),
    ],
    site_in: Site,
) -> Any:
    """
    Create new site (building).
    """
    existing = await building_service.get_site_by_code(session, code=site_in.code)
    if existing:
        raise HTTPException(
            status_code=400,
            detail="The site with this code already exists in the system.",
        )
    site = await building_service.create_site(
        session, site_in, created_by=current_user.username
    )
    return site


@router.get("/{site_code}", response_model=Site)
async def get_site(
    *,
    session: deps.SessionDep,
    current_user: Annotated[deps.CurrentUserDep, Depends(deps.get_current_active_user)],
    site_code: str,
) -> Any:
    """
    Get site by code.
    """
    site = await building_service.get_site_by_code(session, code=site_code)
    if not site:
        raise HTTPException(status_code=404, detail="Site not found")
    return site


@router.post("/{site_id}/rooms", response_model=Room)
async def create_room_for_site(
    *,
    session: deps.SessionDep,
    current_user: Annotated[
        deps.CurrentUserDep,
        Depends(deps.PermissionChecker(Permission.TOPOLOGY_WRITE)),
    ],
    site_id: int,
    room_in: Room,
) -> Any:
    """
    Create a room inside a site.
    """
    room_in.site_id = site_id
    room = await building_service.create_room(
        session, room_in, created_by=current_user.username
    )
    return room
