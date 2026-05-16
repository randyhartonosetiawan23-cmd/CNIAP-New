# ==============================================================================
# Tests: Device Group Model - CNIAP Enterprise v0.9
# ==============================================================================
# Purpose: Test DeviceGroup CRUD, defaults, JSONB tags
# ==============================================================================

from typing import TYPE_CHECKING

import pytest
from app.domains.topology.models.group_model import DeviceGroup
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# Instantiation Tests
# ==============================================================================


class TestDeviceGroupInstantiation:
    """Tests for DeviceGroup model instantiation."""

    def test_defaults(self):
        group = DeviceGroup(name="Core Switches")
        assert group.description is None
        assert group.group_type is None
        assert group.tags == {}

    def test_full_creation(self):
        group = DeviceGroup(
            name="Building A Access Points",
            description="All APs in Building A, floors 1-5",
            group_type="location",
            tags={"building": "A", "floor": [1, 2, 3, 4, 5]},
        )
        assert group.group_type == "location"
        assert group.tags["building"] == "A"
        assert len(group.tags["floor"]) == 5


# ==============================================================================
# CRUD Tests (DB Integration)
# ==============================================================================


class TestDeviceGroupCRUD:
    """Database integration tests for DeviceGroup."""

    @pytest.mark.asyncio
    async def test_create_and_read(self, db_session: AsyncSession):
        group = DeviceGroup(
            name="Core Network",
            description="Core switches and routers",
            group_type="function",
        )
        db_session.add(group)
        await db_session.commit()
        await db_session.refresh(group)

        assert group.id is not None

    @pytest.mark.asyncio
    async def test_query_by_type(self, db_session: AsyncSession):
        db_session.add(DeviceGroup(name="Location Group", group_type="location"))
        db_session.add(DeviceGroup(name="Function Group", group_type="function"))
        db_session.add(DeviceGroup(name="VLAN Group", group_type="vlan"))
        await db_session.commit()

        stmt = select(DeviceGroup).where(DeviceGroup.group_type == "location")
        result = await db_session.execute(stmt)
        found = result.scalars().all()
        assert len(found) == 1
        assert found[0].name == "Location Group"

    @pytest.mark.asyncio
    async def test_update_tags(self, db_session: AsyncSession):
        group = DeviceGroup(name="Tag Test", tags={})
        db_session.add(group)
        await db_session.commit()

        group.tags = {"campus": "main", "priority": "high"}
        await db_session.commit()
        await db_session.refresh(group)

        assert group.tags["campus"] == "main"
        assert group.tags["priority"] == "high"

    @pytest.mark.asyncio
    async def test_delete(self, db_session: AsyncSession):
        group = DeviceGroup(name="To Delete")
        db_session.add(group)
        await db_session.commit()
        gid = group.id

        await db_session.delete(group)
        await db_session.commit()

        stmt = select(DeviceGroup).where(DeviceGroup.id == gid)
        result = await db_session.execute(stmt)
        assert result.scalars().first() is None
