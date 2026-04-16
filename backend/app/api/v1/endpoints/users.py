from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status

from app.api import deps
from app.common.schemas import PaginatedResponse
from app.core.pagination import PageParams, paginate
from app.core.rate_limit import get_rate_limit_dependencies
from app.core.responses import StandardJSONResponse
from app.domains.identity.models.auth_types_model import Permission
from app.domains.identity.schemas.user_schema import UserCreate, UserPublic, UserUpdate
from app.domains.identity.services.import_service import import_service
from app.domains.identity.services.user_service import user_service

router = APIRouter()


@router.get(
    "/",
    dependencies=[Depends(deps.PermissionChecker(Permission.IAM_READ))],
    response_model=PaginatedResponse[UserPublic],
)
async def read_users(
    session: deps.SessionDep,
    params: Annotated[PageParams, Depends()],
) -> Any:
    """
    Retrieve users with standard pagination (page/size query params).
    """
    users, total = await user_service.get_multi_with_total(
        session,
        skip=params.skip,
        limit=params.size,
    )
    return paginate(users, total, params, UserPublic)


@router.post(
    "/import-csv",
    dependencies=[
        Depends(deps.PermissionChecker(Permission.IAM_WRITE)),
        *get_rate_limit_dependencies("strict"),
    ],
)
async def import_users_csv(
    *,
    session: deps.SessionDep,
    file: Annotated[UploadFile, File()],
    password_pattern: Annotated[str | None, Form()] = None,
) -> Any:
    """
    Import users from CSV file.
    Columns needed: username, email, (optional: password, full_name, department).

    password_pattern: Optional pattern for default password (e.g. "{username}123").
    """
    if file.content_type != "text/csv" and (
        not file.filename or not file.filename.endswith(".csv")
    ):
        raise HTTPException(
            status_code=400,
            detail="Invalid file type. Must be CSV.",
        )

    summary = await import_service.process_csv_import(session, file, password_pattern)
    return StandardJSONResponse(content=summary.model_dump(mode="json"))


@router.post(
    "/",
    dependencies=[Depends(deps.PermissionChecker(Permission.IAM_WRITE))],
    response_model=UserPublic,
    status_code=status.HTTP_201_CREATED,
)
async def create_user(
    *,
    session: deps.SessionDep,
    user_in: UserCreate,
    current_user: deps.CurrentUserDep,
) -> Any:
    """
    Create new user.
    """
    existing = await user_service.get_by_email(session, email=user_in.email)
    if existing:
        raise HTTPException(
            status_code=400,
            detail="The user with this email already exists in the system.",
        )
    user = await user_service.create(
        session,
        obj_in=user_in,
        created_by=current_user.username,
    )
    return StandardJSONResponse(
        content=UserPublic.model_validate(user).model_dump(mode="json"),
        status_code=201,
        message="User created successfully",
    )


@router.get(
    "/{user_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.IAM_READ))],
    response_model=UserPublic,
)
async def read_user_by_id(
    user_id: int,
    session: deps.SessionDep,
) -> Any:
    """
    Get a specific user by id.
    """
    user = await user_service.get(session, id=user_id)
    if not user:
        raise HTTPException(
            status_code=404,
            detail="The user with this id does not exist in the system",
        )
    return StandardJSONResponse(
        content=UserPublic.model_validate(user).model_dump(mode="json"),
    )


@router.patch(
    "/{user_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.IAM_WRITE))],
    response_model=UserPublic,
)
async def update_user(
    *,
    session: deps.SessionDep,
    user_id: int,
    user_in: UserUpdate,
    current_user: deps.CurrentUserDep,
) -> Any:
    """
    Update a user.
    """
    user = await user_service.get(session, id=user_id)
    if not user:
        raise HTTPException(
            status_code=404,
            detail="The user with this id does not exist in the system",
        )
    updated = await user_service.update(
        session,
        db_obj=user,
        obj_in=user_in,
        updated_by=current_user.username,
    )
    return StandardJSONResponse(
        content=UserPublic.model_validate(updated).model_dump(mode="json"),
        message="User updated successfully",
    )


@router.delete(
    "/{user_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.IAM_WRITE))],
)
async def delete_user(
    *,
    session: deps.SessionDep,
    user_id: int,
) -> Any:
    """
    Delete a user.
    """
    user = await user_service.get(session, id=user_id)
    if not user:
        raise HTTPException(
            status_code=404,
            detail="The user with this id does not exist in the system",
        )
    deleted = await user_service.remove(session, id=user_id)
    return StandardJSONResponse(
        content=UserPublic.model_validate(deleted).model_dump(mode="json"),
        message="User deleted successfully",
    )
