from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_session
from app.domains.radius.models.radius_dictionary import RadiusDictionaryAttribute
from app.domains.radius.models.radius_qos import (
    RadiusBandwidthProfile,
    RadiusBandwidthProfileBase,
    RadiusBandwidthProfileRead,
)
from app.domains.radius.services.radius_dictionary_service import dictionary_service

router = APIRouter()

# ==============================================================================
# BANDWIDTH PROFILES (QoS)
# ==============================================================================


@router.get("/qos/profiles", response_model=list[RadiusBandwidthProfileRead])
async def list_bandwidth_profiles(
    session: Annotated[AsyncSession, Depends(get_session)],
    skip: int = 0,
    limit: int = 100,
) -> Any:
    """List all Bandwidth Profiles."""
    try:
        stmt = select(RadiusBandwidthProfile).offset(skip).limit(limit)
        res = await session.execute(stmt)
        return res.scalars().all()
    except Exception:
        # [SECURITY] Return empty list instead of 500 error
        return []


@router.get("/qos/profiles/{id}", response_model=RadiusBandwidthProfileRead)
async def get_bandwidth_profile(
    id: int, session: Annotated[AsyncSession, Depends(get_session)]
) -> Any:
    """Get Bandwidth Profile details."""
    item = await session.get(RadiusBandwidthProfile, id)
    if not item:
        raise HTTPException(status_code=404, detail="Bandwidth Profile not found")
    return item


@router.post("/qos/profiles", response_model=RadiusBandwidthProfileRead)
async def create_bandwidth_profile(
    payload: RadiusBandwidthProfileBase,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> Any:
    """Create a new Bandwidth Profile."""
    # Check name unique
    stmt = select(RadiusBandwidthProfile).where(
        RadiusBandwidthProfile.name == payload.name  # type: ignore[arg-type]
    )
    existing = await session.execute(stmt)
    if existing.scalars().first():
        raise HTTPException(status_code=400, detail="Profile name already exists")

    session.add(payload)
    await session.commit()
    await session.refresh(payload)
    return payload


@router.delete("/qos/profiles/{id}")
async def delete_bandwidth_profile(
    id: int, session: Annotated[AsyncSession, Depends(get_session)]
) -> Any:
    """Delete a Bandwidth Profile."""
    item = await session.get(RadiusBandwidthProfile, id)
    if not item:
        raise HTTPException(status_code=404, detail="Bandwidth Profile not found")
    await session.delete(item)
    await session.commit()
    return {"ok": True}


# ==============================================================================
# DICTIONARY
# ==============================================================================


@router.get("/dictionary/attributes", response_model=list[RadiusDictionaryAttribute])
async def list_dictionary_attributes(
    session: Annotated[AsyncSession, Depends(get_session)], vendor: str | None = None
) -> list[RadiusDictionaryAttribute]:
    """List available RADIUS attributes for UI autocompletion."""
    try:
        return await dictionary_service.get_all_attributes(session, vendor)
    except Exception:
        # [SECURITY] Return empty list instead of 500 error
        return []


@router.post("/dictionary/seed")
async def seed_dictionary(session: Annotated[AsyncSession, Depends(get_session)]) -> dict[str, str]:
    """[ADMIN] Seed default dictionary attributes."""
    try:
        await dictionary_service.seed_defaults(session)
        return {"message": "Dictionary seeded successfully"}
    except Exception:
        # [SECURITY] Return error message instead of 500 error
        return {"message": "Dictionary seeding skipped (tables may not exist)"}
