from typing import Any

from fastapi import APIRouter, Depends, HTTPException

from app.api import deps
from app.domains.academic.schemas.profile_schema import (
    AcademicProfileCreate,
    AcademicProfileRead,
    PasswordExpiryStatus,
)
from app.domains.academic.services.profile_service import profile_service
from app.domains.identity.models.auth_types_model import Permission

router = APIRouter()


@router.get("/me", response_model=AcademicProfileRead)
async def read_my_profile(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
) -> Any:
    """Get current user's profile."""
    # Note: CurrentUserDep is usually AdminUser.
    # For Hotspot users, we need to adapt this or assume Admin/Staff can have Academic Profiles too.
    # If this is strictly for Students (Radius Users), authentication might be different (Token from Public Portal).
    # For now, let's assume this is mostly accessed by Admins or via a Student Portal with similar Auth.

    profile = await profile_service.get_by_username(session, current_user.username)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    return profile


@router.get("/{username}", response_model=AcademicProfileRead)
async def read_profile_by_username(
    username: str,
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
) -> Any:
    """Get profile by username (Admin only)."""
    profile = await profile_service.get_by_username(session, username)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    return profile


@router.post(
    "/",
    response_model=AcademicProfileRead,
    dependencies=[Depends(deps.PermissionChecker(Permission.IAM_WRITE))],
)
async def create_profile(
    *,
    session: deps.SessionDep,
    profile_in: AcademicProfileCreate,
) -> Any:
    """Create/Update profile."""
    return await profile_service.create_or_update(
        session,
        username=profile_in.username,
        **profile_in.model_dump(exclude={"username"}),
    )


@router.get("/{username}/password-status", response_model=PasswordExpiryStatus)
async def check_password_status(
    username: str,
    session: deps.SessionDep,
) -> Any:
    """Check password expiry status."""
    return await profile_service.check_password_expiry(session, username)
