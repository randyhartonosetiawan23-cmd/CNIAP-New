# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve ZTP endpoint contract types at runtime.
# REASON  : Pydantic 2.13 requires endpoint types while generating OpenAPI.
# IMPACT  : ZTP OpenAPI metadata; ZTP HTTP contracts unchanged.
# REF     : none

from typing import TYPE_CHECKING, Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status

from app.db.session import get_session
from app.domains.automation.models.ztp_model import (
    ZtpProfile,
    ZtpProfileCreate,
    ZtpProfileUpdate,
)
from app.domains.automation.services.ztp_service import ztp_service

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter()


@router.get("/")
async def list_ztp_profiles(
    session: Annotated[AsyncSession, Depends(get_session)],
    skip: int = 0,
    limit: int = 100,
) -> list[ZtpProfile]:
    """List all ZTP profiles.
    """
    return await ztp_service.get_all(session, skip, limit)


@router.post("/", status_code=status.HTTP_201_CREATED)
async def create_ztp_profile(
    profile_in: ZtpProfileCreate,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> ZtpProfile:
    """Create a new ZTP profile.
    """
    # Check if exists
    existing = await ztp_service.get_by_mac(session, profile_in.mac_address)
    if existing:
        raise HTTPException(
            status_code=400,
            detail="ZTP Profile with this MAC address already exists",
        )
    return await ztp_service.create(session, profile_in)


@router.get("/{profile_id}")
async def get_ztp_profile(
    profile_id: UUID,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> ZtpProfile:
    """Get a specific ZTP profile.
    """
    profile = await ztp_service.get_by_id(session, profile_id)
    if not profile:
        raise HTTPException(status_code=404, detail="ZTP Profile not found")
    return profile


@router.put("/{profile_id}")
async def update_ztp_profile(
    profile_id: UUID,
    profile_in: ZtpProfileUpdate,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> ZtpProfile:
    """Update a ZTP profile.
    """
    updated = await ztp_service.update(session, profile_id, profile_in)
    if not updated:
        raise HTTPException(status_code=404, detail="ZTP Profile not found")
    return updated


@router.delete("/{profile_id}")
async def delete_ztp_profile(
    profile_id: UUID,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> dict[str, str]:
    """Delete a ZTP profile.
    """
    success = await ztp_service.delete(session, profile_id)
    if not success:
        raise HTTPException(status_code=404, detail="ZTP Profile not found")
    return {"status": "deleted"}
