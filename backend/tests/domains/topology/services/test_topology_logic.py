"""
Topology Logic Tests.
"""

from __future__ import annotations

from unittest.mock import MagicMock, patch

import pytest
from app.domains.radius.models.radius_models import Nas, NasType
from app.domains.topology.models.topology import Rack, Room, Site
from app.domains.topology.services.topology_service import (
    rack_service,
    room_service,
    site_service,
)
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession


class TestTopologyLogic:
    @pytest.mark.asyncio
    async def test_site_service_custom_methods(self, db_session: AsyncSession) -> None:
        """Test get_by_code and safe remove."""
        # Create Site
        site = Site(name="Logic Site", code="LOGIC-1", address="123 Logic Lane")
        db_session.add(site)
        await db_session.commit()
        await db_session.refresh(site)

        # Test get_by_code
        found = await site_service.get_by_code(db_session, "LOGIC-1")
        assert found is not None
        assert found.id == site.id

        # Test safe delete - blocked by Room
        room = Room(name="Logic Room", site_id=site.id, floor_number=1)
        db_session.add(room)
        await db_session.commit()

        with pytest.raises(ValueError, match="Site cannot be deleted"):
            await site_service.remove(db_session, id=site.id)

        # Remove dependency
        await db_session.delete(room)
        await db_session.commit()

        # Test success delete
        removed = await site_service.remove(db_session, id=site.id)
        assert removed.id == site.id

        # Verify gone (or soft deleted)
        from sqlmodel import select

        stmt = select(Site).where(Site.id == site.id)
        result = await db_session.execute(stmt)
        existing = result.scalar_one_or_none()

        # If soft delete is implemented in base, it might still exist but be marked deleted needed
        # Or if hard delete, it should be None.
        # Let's assume hard delete first, but if it fails, check is_deleted.
        if existing:
            # Check if it was soft deleted
            assert existing.is_deleted is True
        else:
            assert existing is None

    @pytest.mark.asyncio
    async def test_room_service_logic(self, db_session: AsyncSession) -> None:
        """Test room logic."""
        site = Site(name="Room Site", code="ROOM-S")
        db_session.add(site)
        await db_session.commit()
        await db_session.refresh(site)

        room1 = Room(name="Room A", site_id=site.id, floor_number=1)
        room2 = Room(name="Room B", site_id=site.id, floor_number=2)
        db_session.add(room1)
        db_session.add(room2)
        await db_session.commit()

        # List by site
        rooms = await room_service.list_by_site(db_session, site.id)
        assert len(rooms) == 2
        assert rooms[0].name == "Room A"  # Sorted by floor

        # Test delete block by Rack
        rack = Rack(name="R1", room_id=room1.id, height_units=42)
        db_session.add(rack)
        await db_session.commit()

        with pytest.raises(ValueError, match="Room cannot be deleted"):
            await room_service.remove(db_session, id=room1.id)

        # Cleanup
        await db_session.delete(rack)
        await db_session.commit()
        await room_service.remove(db_session, id=room1.id)

    @pytest.mark.asyncio
    async def test_rack_service_logic(self, db_session: AsyncSession) -> None:
        """Test rack logic."""
        site = Site(name="Rack Site", code="RACK-S")
        db_session.add(site)
        await db_session.commit()
        await db_session.refresh(site)

        room = Room(name="Rack Room", site_id=site.id, floor_number=1)
        db_session.add(room)
        await db_session.commit()
        await db_session.refresh(room)

        rack = Rack(name="Rack Test", room_id=room.id, height_units=42)
        db_session.add(rack)
        await db_session.commit()
        await db_session.refresh(rack)

        # List by room
        racks = await rack_service.list_by_room(db_session, room.id)
        assert len(racks) == 1

        # Test delete block by NAS
        nas = Nas(
            nasname="192.168.200.1",
            shortname="rack-nas",
            type_=NasType.OTHER,
            secret="secret",
            site_id=site.id,
            rack_id=rack.id,
        )
        db_session.add(nas)
        await db_session.commit()

        with pytest.raises(ValueError, match="Rack cannot be deleted"):
            await rack_service.remove(db_session, id=rack.id)

        # Cleanup
        await db_session.delete(nas)
        await db_session.commit()
        await rack_service.remove(db_session, id=rack.id)

    @pytest.mark.asyncio
    async def test_site_remove_dependency_error(self, db_session: AsyncSession) -> None:
        """Test error handling during dependency check."""

        # Mock session.scalar to raise SQLAlchemyError
        # We need to mock the session object passed to the service

        mock_session = MagicMock(spec=AsyncSession)
        mock_session.scalar.side_effect = SQLAlchemyError("DB Error")

        with pytest.raises(RuntimeError, match="Failed to read Site dependencies"):
            await site_service.remove(mock_session, id=1)

    @pytest.mark.asyncio
    async def test_site_remove_db_error(self, db_session: AsyncSession) -> None:
        """Test error handling during delete execution."""
        # Create a real site to pass dependency check (counters=0)
        site = Site(name="Error Site", code="ERR-1")
        db_session.add(site)
        await db_session.commit()
        await db_session.refresh(site)

        # We need to ensure dependency checks pass (they return 0 or None)
        # But then super().remove raises error.
        # It's harder to partial mock the session for just the delete call without using side_effect with iterator.

        # Easier approach: Mock the service.remove (super call)? No, we want to test the try/except block in SiteService.remove.
        # Let's mock session.delete to raise error, BUT we need real session for dependency check unless we mock that too.

        mock_session = MagicMock(spec=AsyncSession)
        # First 3 calls to scalar (dependency checks) return 0
        mock_session.scalar.side_effect = [0, 0, 0]
        # Then get() returns the object
        mock_session.get.return_value = site
        # Then context delete() raises error OR commit() raises error
        # The base.remove calls: get -> delete -> commit

        # We can simulate failure at commit?
        # base.remove calls session.commit()

        # Let's try to simulate failure in super().remove
        # We can patch CRUDBase.remove directly
        with patch(
            "app.services.base.CRUDBase.remove",
            side_effect=SQLAlchemyError("Delete failed"),
        ):
            with pytest.raises(RuntimeError, match="Failed to delete Site"):
                await site_service.remove(db_session, id=site.id)
