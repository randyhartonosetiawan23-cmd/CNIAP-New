# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve FastAPI route annotation types at runtime.
# REASON  : Pydantic 2.13 requires endpoint types while generating OpenAPI.
# IMPACT  : OpenAPI metadata only; HTTP request and response contracts unchanged.
# REF     : none

from typing import Any
from uuid import UUID

import structlog
from fastapi import APIRouter, Depends, HTTPException, status

from app.api import deps
from app.domains.academic.schemas.organization_schema import (
    DepartmentCreate,
    DepartmentRead,
    FacultyCreate,
    FacultyRead,
)
from app.domains.academic.services.organization_service import (
    department_service,
    faculty_service,
)
from app.domains.identity.models.auth_types_model import Permission

logger = structlog.get_logger("app.api.organization")

router = APIRouter()


# ==============================================================================
# FACULTIES
# ==============================================================================
@router.get("/faculties", response_model=list[FacultyRead])
async def list_faculties(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    skip: int = 0,
    limit: int = 100,
) -> Any:
    """List faculties."""
    try:
        return await faculty_service.get_multi(session, skip=skip, limit=limit)
    except Exception as e:
        logger.debug("org.faculties.list.failed", error=str(e))
        logger.exception("org.faculties.list.error")
        return []


@router.post(
    "/faculties",
    response_model=FacultyRead,
    dependencies=[Depends(deps.PermissionChecker(Permission.IAM_WRITE))],
    status_code=status.HTTP_201_CREATED,
)
async def create_faculty(
    *,
    session: deps.SessionDep,
    faculty_in: FacultyCreate,
) -> Any:
    """Create new faculty."""
    return await faculty_service.create(session, obj_in=faculty_in)


@router.get("/faculties/{faculty_id}", response_model=FacultyRead)
async def get_faculty(
    *,
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    faculty_id: UUID,
) -> Any:
    """Get faculty by ID."""
    faculty = await faculty_service.get(session, id=faculty_id)
    if not faculty:
        raise HTTPException(status_code=404, detail="Faculty not found")
    return faculty


# ==============================================================================
# DEPARTMENTS
# ==============================================================================
@router.get("/departments", response_model=list[DepartmentRead])
async def list_departments(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    skip: int = 0,
    limit: int = 100,
    faculty_id: UUID | None = None,
) -> Any:
    """List departments, optionally filtered by faculty."""
    try:
        if faculty_id:
            return await department_service.get_by_faculty(session, faculty_id)
        return await department_service.get_multi(session, skip=skip, limit=limit)
    except Exception as e:
        logger.debug("org.departments.list.failed", error=str(e))
        logger.exception(
            "org.departments.list.error",
            faculty_id=str(faculty_id) if faculty_id else None,
        )
        return []


@router.post(
    "/departments",
    response_model=DepartmentRead,
    dependencies=[Depends(deps.PermissionChecker(Permission.IAM_WRITE))],
    status_code=status.HTTP_201_CREATED,
)
async def create_department(
    *,
    session: deps.SessionDep,
    dept_in: DepartmentCreate,
) -> Any:
    """Create new department."""
    # Validate Faculty Exists
    faculty = await faculty_service.get(session, id=dept_in.faculty_id)
    if not faculty:
        raise HTTPException(status_code=404, detail="Faculty not found")

    return await department_service.create(session, obj_in=dept_in)
