from datetime import datetime
from unittest import mock

import pytest
from app.domains.security.services.spoofing_service import (
    SpoofingService,
    SpoofingSeverity,
    SpoofingType,
)


@pytest.fixture
def spoofing_service():
    return SpoofingService()


@pytest.mark.asyncio
async def test_detect_user_hopping(spoofing_service):
    """Test detection of user hopping (multiple users same MAC)."""
    mock_session = mock.AsyncMock()

    # Mock database result
    mock_row = mock.Mock()
    mock_row.callingstationid = "00:11:22:33:44:55"
    mock_row.user_count = 5
    mock_row.usernames = ["user1", "user2", "user3", "user4", "user5"]

    mock_result = mock.Mock()
    mock_result.all.return_value = [mock_row]
    mock_session.execute.return_value = mock_result

    # Mock mac vendor util
    with (
        mock.patch(
            "app.domains.security.services.spoofing_service.get_mac_vendor",
        ) as mock_vendor,
        mock.patch(
            "app.domains.security.services.spoofing_service.get_device_type_hint",
        ) as mock_type,
    ):
        mock_vendor.return_value = "TestVendor"
        mock_type.return_value = "Mobile"

        # We only want to test _detect_user_hopping logic here
        alerts = await spoofing_service._detect_user_hopping(
            mock_session,
            datetime.now(),
        )

        assert len(alerts) == 1
        alert = alerts[0]
        assert alert.spoofing_type == SpoofingType.USER_HOPPING
        assert alert.severity == SpoofingSeverity.HIGH
        assert alert.mac_address == "00:11:22:33:44:55"
        assert len(alert.related_users) == 5


@pytest.mark.asyncio
async def test_detect_impossible_travel(spoofing_service):
    """Test detection of impossible travel (same MAC multiple NAS concurrent)."""
    mock_session = mock.AsyncMock()

    # Mock database result
    mock_row = mock.Mock()
    mock_row.callingstationid = "AA:BB:CC:DD:EE:FF"
    mock_row.nas_count = 3
    mock_row.nas_ips = ["10.0.0.1", "10.0.0.2", "192.168.1.1"]

    mock_result = mock.Mock()
    mock_result.all.return_value = [mock_row]
    mock_session.execute.return_value = mock_result

    with (
        mock.patch(
            "app.domains.security.services.spoofing_service.get_mac_vendor",
            return_value="Cisco",
        ),
        mock.patch(
            "app.domains.security.services.spoofing_service.get_device_type_hint",
            return_value="Switch",
        ),
    ):
        alerts = await spoofing_service._detect_impossible_travel(mock_session)

        assert len(alerts) == 1
        alert = alerts[0]
        assert alert.spoofing_type == SpoofingType.IMPOSSIBLE_TRAVEL
        assert alert.severity == SpoofingSeverity.CRITICAL
        assert len(alert.related_nas_ips) == 3


@pytest.mark.asyncio
async def test_check_mac_spoofing_integration(spoofing_service):
    """Test the main entry point aggregates results."""
    mock_session = mock.AsyncMock()

    with (
        mock.patch.object(spoofing_service, "_detect_user_hopping") as mock_hop,
        mock.patch.object(spoofing_service, "_detect_impossible_travel") as mock_travel,
    ):
        mock_hop.return_value = ["alert1"]
        mock_travel.return_value = ["alert2"]

        alerts = await spoofing_service.check_mac_spoofing(mock_session)

        assert len(alerts) == 2
        assert "alert1" in alerts
        assert "alert2" in alerts
