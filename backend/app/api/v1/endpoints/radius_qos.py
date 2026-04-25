from typing import TYPE_CHECKING, Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select

from app.api.deps import CurrentUserDep, PermissionChecker, get_session
from app.common.schemas import PaginatedResponse
from app.core.pagination import PageParams, paginate
from app.domains.identity.models.auth_types_model import Permission
from app.domains.radius.models.radius_qos import (
    RadiusBandwidthProfile,
    RadiusBandwidthProfileBase,
    RadiusBandwidthProfileRead,
)
from app.domains.radius.services.radius_dictionary_service import dictionary_service

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

    from app.domains.radius.models.radius_dictionary import RadiusDictionaryAttribute

router = APIRouter()

# ==============================================================================
# BANDWIDTH PROFILES (QoS)
# ==============================================================================


@router.get(
    "/qos/profiles",
    response_model=PaginatedResponse[RadiusBandwidthProfileRead],
)
async def list_bandwidth_profiles(
    session: Annotated[AsyncSession, Depends(get_session)],
    current_user: CurrentUserDep,
    params: Annotated[PageParams, Depends()],
) -> Any:
    """List all Bandwidth Profiles with standard pagination (page/size).

    Bandwidth profiles are a small reference table; all rows are fetched once
    so the total count is exact without a separate COUNT query.
    """
    try:
        res = await session.execute(select(RadiusBandwidthProfile))
        all_items = list(res.scalars().all())
        total = len(all_items)
        # Paginate in-memory (reference table, typically < 500 rows)
        page_items = all_items[params.skip : params.skip + params.size]
        return paginate(page_items, total, params, RadiusBandwidthProfileRead)
    except Exception:
        # [SECURITY] Return empty page instead of 500 error
        return PaginatedResponse(items=[], total=0, page=1, size=params.size, pages=1)


@router.get("/qos/profiles/{id}", response_model=RadiusBandwidthProfileRead)
async def get_bandwidth_profile(
    id: int,
    session: Annotated[AsyncSession, Depends(get_session)],
    current_user: CurrentUserDep,
) -> Any:
    """Get Bandwidth Profile details."""
    item = await session.get(RadiusBandwidthProfile, id)
    if not item:
        raise HTTPException(status_code=404, detail="Bandwidth Profile not found")
    return item


@router.post(
    "/qos/profiles",
    response_model=RadiusBandwidthProfileRead,
    dependencies=[Depends(PermissionChecker(Permission.RADIUS_WRITE))],
    status_code=status.HTTP_201_CREATED,
)
async def create_bandwidth_profile(
    payload: RadiusBandwidthProfileBase,
    session: Annotated[AsyncSession, Depends(get_session)],
    current_user: CurrentUserDep,
) -> Any:
    """Create a new Bandwidth Profile."""
    # Check name unique
    stmt = select(RadiusBandwidthProfile).where(
        RadiusBandwidthProfile.name == payload.name,  # type: ignore[arg-type]
    )
    existing = await session.execute(stmt)
    if existing.scalars().first():
        raise HTTPException(status_code=400, detail="Profile name already exists")

    db_obj = RadiusBandwidthProfile.model_validate(payload)
    session.add(db_obj)
    await session.commit()
    await session.refresh(db_obj)
    return db_obj


@router.delete(
    "/qos/profiles/{id}",
    dependencies=[Depends(PermissionChecker(Permission.RADIUS_WRITE))],
)
async def delete_bandwidth_profile(
    id: int,
    session: Annotated[AsyncSession, Depends(get_session)],
    current_user: CurrentUserDep,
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


@router.get("/dictionary/attributes")
async def list_dictionary_attributes(
    session: Annotated[AsyncSession, Depends(get_session)],
    current_user: CurrentUserDep,
    vendor: str | None = None,
) -> list[RadiusDictionaryAttribute]:
    """List available RADIUS attributes for UI autocompletion."""
    try:
        return await dictionary_service.get_all_attributes(session, vendor)
    except Exception:
        # [SECURITY] Return empty list instead of 500 error
        return []


@router.post(
    "/dictionary/seed",
    dependencies=[Depends(PermissionChecker(Permission.SYSTEM_MAINTENANCE))],
)
async def seed_dictionary(
    session: Annotated[AsyncSession, Depends(get_session)],
    current_user: CurrentUserDep,
) -> dict[str, str]:
    """[ADMIN] Seed default dictionary attributes."""
    try:
        await dictionary_service.seed_defaults(session)
        return {"message": "Dictionary seeded successfully"}
    except Exception:
        # [SECURITY] Return error message instead of 500 error
        return {"message": "Dictionary seeding skipped (tables may not exist)"}
