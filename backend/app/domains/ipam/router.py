"""
IPAM Endpoints - CNIAP Enterprise v2.3.0
Purpose: VLAN management, subnet allocation, IP address tracking

Features:
- VLAN CRUD with site scoping
- Subnet management with overlap detection
- IP address allocation and utilization
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel

from app.api import deps
from app.domains.identity.models.auth_types_model import Permission
from app.domains.ipam.models import VlanCategory
from app.domains.ipam.services.ipam_service import ipam_service

router = APIRouter()


# =============================================================================
# SCHEMAS
# =============================================================================


class VlanCreate(BaseModel):
    """Schema for creating VLAN."""

    vid: int
    name: str
    category: VlanCategory = VlanCategory.OTHER
    description: str | None = None
    site_id: int | None = None
    tags: list[str] | None = None


class VlanUpdate(BaseModel):
    """Schema for updating VLAN."""

    name: str | None = None
    category: VlanCategory | None = None
    description: str | None = None
    tags: list[str] | None = None
    is_active: bool | None = None


class VlanResponse(BaseModel):
    """Response schema for VLAN."""

    id: int
    vid: int
    name: str
    category: VlanCategory
    description: str | None
    site_id: int | None
    tags: list[str]
    is_active: bool

    model_config = {"from_attributes": True}


# =============================================================================
# VLAN MANAGEMENT
# =============================================================================


@router.get(
    "/vlans",
    summary="List VLANs",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def list_vlans(
    session: deps.SessionDep,
    site_id: int | None = None,
    category: VlanCategory | None = None,
    *,
    include_deleted: bool = False,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[VlanResponse]:
    """Get VLANs with optional filtering."""
    vlans = await ipam_service.get_vlans(
        session,
        site_id=site_id,
        category=category,
        include_deleted=include_deleted,
        limit=limit,
        offset=offset,
    )
    return [VlanResponse.model_validate(v) for v in vlans]


@router.get(
    "/vlans/{vlan_id}",
    summary="Get VLAN",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_vlan(
    session: deps.SessionDep,
    vlan_id: int,
) -> VlanResponse:
    """Get VLAN by ID."""
    vlan = await ipam_service.get_vlan(session, vlan_id)
    if not vlan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="VLAN not found",
        )
    return VlanResponse.model_validate(vlan)


@router.post(
    "/vlans",
    status_code=status.HTTP_201_CREATED,
    summary="Create VLAN",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def create_vlan(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    data: VlanCreate,
) -> VlanResponse:
    """Create a new VLAN."""
    try:
        vlan = await ipam_service.create_vlan(
            session,
            vid=data.vid,
            name=data.name,
            category=data.category,
            description=data.description,
            site_id=data.site_id,
            tags=data.tags,
            created_by=current_user.username,
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        ) from e
    else:
        return VlanResponse.model_validate(vlan)


@router.patch(
    "/vlans/{vlan_id}",
    summary="Update VLAN",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def update_vlan(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    vlan_id: int,
    data: VlanUpdate,
) -> VlanResponse:
    """Update VLAN properties."""
    vlan = await ipam_service.update_vlan(
        session,
        vlan_id,
        name=data.name,
        category=data.category,
        description=data.description,
        tags=data.tags,
        is_active=data.is_active,
        updated_by=current_user.username,
    )

    if not vlan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="VLAN not found",
        )

    return VlanResponse.model_validate(vlan)


@router.delete(
    "/vlans/{vlan_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete VLAN",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def delete_vlan(
    session: deps.SessionDep,
    vlan_id: int,
    *,
    hard_delete: bool = False,
) -> None:
    """Delete VLAN (soft delete by default)."""
    try:
        success = await ipam_service.delete_vlan(
            session,
            vlan_id,
            hard_delete=hard_delete,
        )
        if not success:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="VLAN not found",
            )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        ) from e


# =============================================================================
# SUBNET MANAGEMENT
# =============================================================================


class SubnetCreate(BaseModel):
    name: str
    cidr: str
    vlan_id: int | None = None
    gateway: str | None = None
    description: str | None = None
    dhcp_start: str | None = None
    dhcp_end: str | None = None
    security_zone: str = "trusted"
    tags: list[str] | None = None


class SubnetUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    gateway: str | None = None
    dhcp_start: str | None = None
    dhcp_end: str | None = None
    dns_servers: list[str] | None = None
    is_monitored: bool | None = None
    tags: list[str] | None = None


class SubnetResponse(BaseModel):
    id: int
    name: str
    cidr: str
    vlan_id: int | None
    gateway: str | None
    description: str | None
    utilization_pct: float
    is_monitored: bool

    model_config = {"from_attributes": True}


@router.post(
    "/subnets",
    summary="Create Subnet",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
    status_code=status.HTTP_201_CREATED,
)
async def create_subnet(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    data: SubnetCreate,
) -> SubnetResponse:
    """Create a new subnet."""

    try:
        from app.domains.ipam.schemas import SubnetCreate as ServiceSubnetCreate

        obj_in = ServiceSubnetCreate(**data.model_dump())
        subnet = await ipam_service.create_subnet(
            session,
            obj_in,
            created_by=current_user.username,
        )
        return SubnetResponse.model_validate(subnet)
    except ValueError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=str(e)) from e


@router.get(
    "/subnets",
    summary="List Subnets",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def list_subnets(
    session: deps.SessionDep,
    vlan_id: int | None = None,
    site_id: int | None = None,
    limit: int = 100,
    offset: int = 0,
) -> list[SubnetResponse]:
    """List all subnets."""
    subnets = await ipam_service.get_multi(session, skip=offset, limit=limit)
    return [SubnetResponse.model_validate(s) for s in subnets]


@router.get(
    "/subnets/{subnet_id}",
    summary="Get Subnet",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_subnet(
    session: deps.SessionDep,
    subnet_id: int,
) -> SubnetResponse:
    subnet = await ipam_service.get(session, subnet_id)
    if not subnet:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Subnet not found")
    return SubnetResponse.model_validate(subnet)


@router.patch(
    "/subnets/{subnet_id}",
    summary="Update Subnet",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def update_subnet(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    subnet_id: int,
    data: SubnetUpdate,
) -> SubnetResponse:
    subnet = await ipam_service.get(session, subnet_id)
    if not subnet:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Subnet not found")

    from app.domains.ipam.schemas import SubnetUpdate as ServiceSubnetUpdate

    obj_in = ServiceSubnetUpdate(**data.model_dump(exclude_unset=True))

    subnet = await ipam_service.update(session, db_obj=subnet, obj_in=obj_in)
    subnet.updated_by = current_user.username
    session.add(subnet)
    await session.commit()
    return SubnetResponse.model_validate(subnet)


@router.delete(
    "/subnets/{subnet_id}",
    summary="Delete Subnet",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def delete_subnet(
    session: deps.SessionDep,
    subnet_id: int,
) -> dict[str, str]:
    subnet = await ipam_service.get(session, subnet_id)
    if not subnet:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Subnet not found")

    await ipam_service.remove(session, id=subnet_id)
    return {"status": "success", "message": "Subnet deleted"}


# =============================================================================
# SUBNET UTILIZATION
# =============================================================================


@router.get(
    "/subnets/{subnet_id}/utilization",
    summary="Get Subnet Utilization",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_subnet_utilization(
    session: deps.SessionDep,
    subnet_id: int,
) -> dict[str, str | dict]:
    """Get subnet utilization statistics."""
    stats = await ipam_service.get_subnet_utilization(session, subnet_id)

    if "error" in stats:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=stats["error"],
        )

    return {"status": "success", "data": stats}


@router.get(
    "/subnets/{subnet_id}/next-ip",
    summary="Get Next Available IP",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_next_available_ip(
    session: deps.SessionDep,
    subnet_id: int,
) -> dict[str, str]:
    """Get the next available IP address in a subnet."""
    next_ip = await ipam_service.get_next_available_ip(session, subnet_id)

    if not next_ip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No available IP addresses or subnet not found",
        )

    return {"status": "success", "next_ip": next_ip}


@router.delete(
    "/ip/{ip_address}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Release IP Address",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def release_ip(
    session: deps.SessionDep,
    ip_address: str,
) -> None:
    """Release an allocated IP address."""
    success = await ipam_service.release_ip(session, ip_address)

    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="IP address not found",
        )
