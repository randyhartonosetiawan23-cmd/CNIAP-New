from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.topology.models.topology import Rack, Room, Site
from app.domains.topology.services.topology_service import (
    RackService,
    RoomService,
    SiteService,
)


@pytest.fixture
def site_service():
    return SiteService(Site)


@pytest.fixture
def room_service():
    return RoomService(Room)


@pytest.fixture
def rack_service():
    return RackService(Rack)


@pytest.fixture
def mock_session():
    return AsyncMock()


# =========================================================================
# SITE TESTS
# =========================================================================


@pytest.mark.asyncio
async def test_site_get_by_code(site_service, mock_session):
    # Arrange
    mock_result = MagicMock()
    mock_result.scalars.return_value.first.return_value = Site(
        id=1,
        code="JKT01",
        name="Jakarta 01",
    )
    mock_session.execute.return_value = mock_result

    # Act
    site = await site_service.get_by_code(mock_session, code="JKT01")

    # Assert
    assert site is not None
    assert site.code == "JKT01"
    assert site.name == "Jakarta 01"


@pytest.mark.asyncio
async def test_site_remove_safe_success(site_service, mock_session):
    # Arrange
    # Mock counts to be 0
    mock_session.scalar.side_effect = [0, 0, 0]  # room, nas, endpoint

    with patch(
        "app.services.base.CRUDBase.remove",
        new_callable=AsyncMock,
    ) as mock_super_remove:
        mock_super_remove.return_value = Site(id=1, name="Deleted Site")

        # Act
        result = await site_service.remove(mock_session, id=1)

        # Assert
        assert result.name == "Deleted Site"
        mock_super_remove.assert_called_once()


@pytest.mark.asyncio
async def test_site_remove_blocked_by_dependencies(site_service, mock_session):
    # Arrange
    # Mock room count > 0
    mock_session.scalar.side_effect = [5, 0, 0]

    # Act & Assert
    with pytest.raises(ValueError, match="associated rooms/devices"):
        await site_service.remove(mock_session, id=1)


# =========================================================================
# ROOM TESTS
# =========================================================================


@pytest.mark.asyncio
async def test_room_list_by_site(room_service, mock_session):
    # Arrange
    mock_result = MagicMock()
    mock_result.scalars.return_value.all.return_value = [
        Room(id=1, name="Room A", floor_number=1),
        Room(id=2, name="Room B", floor_number=1),
    ]
    mock_session.execute.return_value = mock_result

    # Act
    rooms = await room_service.list_by_site(mock_session, site_id=99)

    # Assert
    assert len(rooms) == 2
    assert rooms[0].name == "Room A"


@pytest.mark.asyncio
async def test_room_remove_blocked(room_service, mock_session):
    # Arrange
    # Mock rack count > 0
    mock_session.scalar.return_value = 3

    # Act & Assert
    with pytest.raises(ValueError, match="associated racks"):
        await room_service.remove(mock_session, id=1)


# =========================================================================
# RACK TESTS
# =========================================================================


@pytest.mark.asyncio
async def test_rack_list_by_room(rack_service, mock_session):
    # Arrange
    mock_result = MagicMock()
    mock_result.scalars.return_value.all.return_value = [Rack(id=1, name="Rack-01")]
    mock_session.execute.return_value = mock_result

    # Act
    racks = await rack_service.list_by_room(mock_session, room_id=5)

    # Assert
    assert len(racks) == 1
    assert racks[0].name == "Rack-01"


@pytest.mark.asyncio
async def test_rack_remove_blocked(rack_service, mock_session):
    # Arrange
    # Mock nas count > 0
    mock_session.scalar.return_value = 2

    # Act & Assert
    with pytest.raises(ValueError, match="associated NAS"):
        await rack_service.remove(mock_session, id=1)
