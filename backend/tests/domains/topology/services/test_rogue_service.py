from unittest.mock import AsyncMock, MagicMock

import pytest
from app.domains.topology.services.rogue_service import RogueService


@pytest.fixture
def rogue_service():
    return RogueService()


@pytest.fixture
def mock_session():
    return AsyncMock()


@pytest.mark.asyncio
async def test_detect_rogues_no_devices(rogue_service, mock_session):
    alerts = await rogue_service.detect_rogues(mock_session, [])
    assert len(alerts) == 0


@pytest.mark.asyncio
async def test_detect_rogues_authorized(rogue_service, mock_session):
    # Arrange
    mock_result = MagicMock()
    mock_nas = MagicMock()
    mock_nas.nasname = "192.168.10.5"  # Authorized IP
    mock_result.all.return_value = [mock_nas]
    mock_session.execute.return_value = mock_result

    discovered = [
        {"ip": "192.168.10.5", "mac": "AA:AA:AA:AA:AA:AA", "vlan": 10},
    ]

    # Act
    alerts = await rogue_service.detect_rogues(mock_session, discovered)

    # Assert
    assert len(alerts) == 0


@pytest.mark.asyncio
async def test_detect_rogues_detected(rogue_service, mock_session):
    # Arrange
    mock_result = MagicMock()
    mock_result.all.return_value = []  # No authorized NAS
    mock_session.execute.return_value = mock_result

    discovered = [
        {
            "ip": "192.168.10.100",
            "mac": "DE:AD:BE:EF:CA:FE",
            "vlan": 10,
        },  # Rogue (Mgmt VLAN)
        {
            "ip": "192.168.20.50",
            "mac": "00:11:22:33:44:55",
            "vlan": 20,
        },  # User VLAN (Ignore)
    ]

    # Act
    alerts = await rogue_service.detect_rogues(mock_session, discovered)

    # Assert
    assert len(alerts) == 1
    alert = alerts[0]
    assert alert.ip_address == "192.168.10.100"
    assert alert.vlan == 10
    assert alert.status == "ROGUE"
