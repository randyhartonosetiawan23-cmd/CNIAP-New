"""
Building Service Tests.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest
from app.domains.topology.models.topology import Room, Site
from app.domains.topology.services.building_service import building_service

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


class TestBuildingService:
    @pytest.mark.asyncio
    async def test_create_site(self, db_session: AsyncSession) -> None:
        """Test creating a site via building service."""
        site_in = Site(name="Building Service A", code="BS-A", address="Address A")

        created = await building_service.create_site(
            db_session,
            site_in=site_in,
            created_by="admin",
        )

        assert created.id is not None
        assert (
            created.code == "BS-A"
        )  # Should be uppercase? Logic says site_in.code.upper()
        assert created.created_by == "admin"

    @pytest.mark.asyncio
    async def test_get_site_by_code(self, db_session: AsyncSession) -> None:
        """Test getting site by code."""
        site_in = Site(name="Building Service B", code="BS-B")
        await building_service.create_site(db_session, site_in, "admin")

        # Test exact match (case insensitive logic in service?)
        # Service: where(Site.code == code.upper())
        found = await building_service.get_site_by_code(db_session, "bs-b")
        assert found is not None
        assert found.code == "BS-B"

    @pytest.mark.asyncio
    async def test_update_site(self, db_session: AsyncSession) -> None:
        """Test updating site."""
        site = Site(name="Old Name", code="OLD")
        db_session.add(site)
        await db_session.commit()
        await db_session.refresh(site)

        update_data = Site(name="New Name", code="OLD")
        updated = await building_service.update_site(
            db_session,
            db_site=site,
            site_in=update_data,
            updated_by="modifier",
        )

        assert updated.name == "New Name"
        assert updated.updated_by == "modifier"

    @pytest.mark.asyncio
    async def test_list_sites_filter(self, db_session: AsyncSession) -> None:
        """Test listing sites with filter."""
        # Using Category enum if possible, or just checking list logic
        # Service uses: if category: where(Site.category == category)
        # We need to import SiteCategory
        from app.domains.topology.models.topology import SiteCategory

        site1 = Site(name="S1", code="S1", category=SiteCategory.ACADEMIC)
        site2 = Site(name="S2", code="S2", category=SiteCategory.HQ)
        db_session.add(site1)
        db_session.add(site2)
        await db_session.commit()

        results = await building_service.list_sites(
            db_session,
            category=SiteCategory.ACADEMIC,
        )
        assert len(results) >= 1
        codes = [s.code for s in results]
        assert "S1" in codes
        assert "S2" not in codes

    @pytest.mark.asyncio
    async def test_room_management(self, db_session: AsyncSession) -> None:
        """Test room creation and listing."""
        site = Site(name="Room Site BS", code="RS-BS")
        db_session.add(site)
        await db_session.commit()
        await db_session.refresh(site)

        room_in = Room(name="BS Room", site_id=site.id, floor_number=1)
        room = await building_service.create_room(db_session, room_in, "admin")

        assert room.id is not None
        assert room.created_by == "admin"

        rooms = await building_service.list_rooms_by_site(db_session, site.id)
        assert len(rooms) >= 1
        assert rooms[0].name == "BS Room"
