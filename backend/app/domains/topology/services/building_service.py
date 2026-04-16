from typing import TYPE_CHECKING

from sqlalchemy import select

from app.domains.topology.models.topology import (
    Room,
    Site,
    SiteCategory,
)
from app.services.base import CRUDBase

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


class BuildingService(CRUDBase[Site, Site, Site]):
    """
    Service for managing Sites (Buildings).
    Includes logic for Room management within sites.
    """

    async def get_site_by_code(self, session: AsyncSession, code: str) -> Site | None:
        """Get site by unique code."""
        statement = select(Site).where(Site.code == code.upper())
        result = await session.execute(statement)
        return result.scalars().first()

    async def create_site(
        self,
        session: AsyncSession,
        site_in: Site,
        created_by: str,
    ) -> Site:
        """Create a new site/building."""
        site_in.code = site_in.code.upper()
        site_in.created_by = created_by
        session.add(site_in)
        await session.commit()
        await session.refresh(site_in)
        return site_in

    async def update_site(
        self,
        session: AsyncSession,
        db_site: Site,
        site_in: Site,
        updated_by: str,
    ) -> Site:
        """Update existing site."""
        site_data = site_in.model_dump(exclude_unset=True)
        for key, value in site_data.items():
            setattr(db_site, key, value)

        db_site.updated_by = updated_by
        session.add(db_site)
        await session.commit()
        await session.refresh(db_site)
        return db_site

    async def list_sites(
        self,
        session: AsyncSession,
        category: SiteCategory | None = None,
        skip: int = 0,
        limit: int = 100,
    ) -> list[Site]:
        """List all sites/buildings."""
        statement = select(Site)
        if category:
            statement = statement.where(Site.category == category)

        statement = statement.offset(skip).limit(limit)
        results = await session.execute(statement)
        return list(results.scalars().all())

    # --- Room Management ---

    async def create_room(
        self,
        session: AsyncSession,
        room_in: Room,
        created_by: str,
    ) -> Room:
        """Add a room to a site."""
        room_in.created_by = created_by
        session.add(room_in)
        await session.commit()
        await session.refresh(room_in)
        return room_in

    async def list_rooms_by_site(
        self,
        session: AsyncSession,
        site_id: int,
    ) -> list[Room]:
        """Get all rooms in a site."""
        statement = select(Room).where(Room.site_id == site_id)
        results = await session.execute(statement)
        return list(results.scalars().all())


building_service = BuildingService(Site)
