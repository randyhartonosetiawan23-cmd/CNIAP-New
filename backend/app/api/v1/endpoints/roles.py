# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve FastAPI route annotation types at runtime.
# REASON  : Pydantic 2.13 requires endpoint types while generating OpenAPI.
# IMPACT  : OpenAPI metadata only; HTTP request and response contracts unchanged.
# REF     : none

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status

from app.api import deps
from app.common.schemas import PaginatedResponse
from app.core.pagination import PageParams, paginate
from app.domains.identity.models.auth_types_model import Permission
from app.domains.identity.schemas.role_schema import RoleCreate, RolePublic, RoleUpdate
from app.domains.identity.services.role_service import role_service

router = APIRouter()


@router.get(
    "/",
    dependencies=[Depends(deps.PermissionChecker(Permission.IAM_READ))],
    response_model=PaginatedResponse[RolePublic],
)
async def read_roles(
    session: deps.SessionDep,
    params: Annotated[PageParams, Depends()],
) -> PaginatedResponse[RolePublic]:
    """Retrieve roles with standard pagination (page/size query params).
    """
    roles, total = await role_service.get_multi_with_total(
        session,
        skip=params.skip,
        limit=params.size,
    )
    return paginate(roles, total, params, RolePublic)


@router.post(
    "/",
    dependencies=[Depends(deps.PermissionChecker(Permission.IAM_ROLE_MANAGE))],
    status_code=status.HTTP_201_CREATED,
)
async def create_role(
    *,
    session: deps.SessionDep,
    role_in: RoleCreate,
    current_user: deps.CurrentUserDep,
) -> RolePublic:
    """Create new role.
    """
    existing = await role_service.get_by_name(session, name=role_in.name)
    if existing:
        raise HTTPException(
            status_code=400,
            detail="The role with this name already exists in the system.",
        )
    role = await role_service.create(
        session,
        obj_in=role_in,
        created_by=current_user.username,
    )
    return RolePublic.model_validate(role)


@router.get(
    "/{role_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.IAM_READ))],
)
async def read_role_by_id(
    role_id: UUID,
    session: deps.SessionDep,
) -> RolePublic:
    """Get a specific role by id.
    """
    role = await role_service.get(session, id=role_id)
    if not role:
        raise HTTPException(
            status_code=404,
            detail="The role with this id does not exist in the system",
        )
    return RolePublic.model_validate(role)


@router.patch(
    "/{role_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.IAM_ROLE_MANAGE))],
)
async def update_role(
    *,
    session: deps.SessionDep,
    role_id: UUID,
    role_in: RoleUpdate,
    current_user: deps.CurrentUserDep,
) -> RolePublic:
    """Update a role.
    """
    role = await role_service.get(session, id=role_id)
    if not role:
        raise HTTPException(
            status_code=404,
            detail="The role with this id does not exist in the system",
        )
    updated = await role_service.update(
        session,
        db_obj=role,
        obj_in=role_in,
        updated_by=current_user.username,
    )
    return RolePublic.model_validate(updated)


@router.delete(
    "/{role_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.IAM_ROLE_MANAGE))],
)
async def delete_role(
    *,
    session: deps.SessionDep,
    role_id: UUID,
) -> RolePublic:
    """Delete a role.
    """
    role = await role_service.get(session, id=role_id)
    if not role:
        raise HTTPException(
            status_code=404,
            detail="The role with this id does not exist in the system",
        )
    deleted = await role_service.remove(session, id=role_id)
    return RolePublic.model_validate(deleted)
