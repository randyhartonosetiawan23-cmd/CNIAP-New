from datetime import UTC, datetime
from unittest.mock import ANY, MagicMock, patch

import pytest
from app.domains.radius.models import Nas, RadiusProfile, TrackingMode
from app.domains.topology.models.location_model import (
    UserCurrentLocation,
)
from app.domains.topology.models.topology import Rack, Room, Site
from app.domains.topology.services.location_service import (
    get_user_tracking_mode,
    process_location_update,
    resolve_ap_location,
)
from sqlmodel import Session


class TestLocationService:
    @pytest.fixture
    def mock_session(self):
        return MagicMock(spec=Session)

    def test_get_user_tracking_mode_found(self, mock_session):
        # Arrange
        mock_profile = RadiusProfile(name="vip", tracking_mode=TrackingMode.FULL)
        # Mock the chain: session.exec().first()
        mock_result = MagicMock()
        mock_result.first.return_value = mock_profile
        mock_session.exec.return_value = mock_result

        # Act
        mode = get_user_tracking_mode(mock_session, "user1")

        # Assert
        assert mode == TrackingMode.FULL

    def test_get_user_tracking_mode_default(self, mock_session):
        # Arrange
        mock_result = MagicMock()
        mock_result.first.return_value = None
        mock_session.exec.return_value = mock_result

        # Act
        mode = get_user_tracking_mode(mock_session, "user2")

        # Assert
        assert mode == TrackingMode.COARSE

    def test_resolve_ap_location_direct_room(self, mock_session):
        # Arrange
        site = Site(id=1, name="Site1", code="S1")
        room = Room(id=10, name="Room10", site_id=site.id, site=site)
        nas = Nas(id=100, nasname="192.168.1.10", room_id=room.id, room=room)

        mock_result = MagicMock()
        mock_result.first.return_value = nas
        mock_session.exec.return_value = mock_result

        # Act
        resolved_nas, resolved_room, resolved_site = resolve_ap_location(
            mock_session,
            "192.168.1.10",
        )

        # Assert
        assert resolved_nas == nas
        assert resolved_room == room
        assert resolved_site == site

    def test_resolve_ap_location_rack_fallback(self, mock_session):
        # Arrange
        site = Site(id=2, name="Site2", code="S2")
        room = Room(id=20, name="ServerRoom", site_id=site.id, site=site)
        rack = Rack(id=200, name="RackA", room_id=room.id, room=room)
        nas = Nas(id=200, nasname="192.168.1.20", rack_id=rack.id, rack=rack)

        mock_result = MagicMock()
        mock_result.first.return_value = nas
        mock_session.exec.return_value = mock_result

        # Act
        resolved_nas, resolved_room, resolved_site = resolve_ap_location(
            mock_session,
            "192.168.1.20",
        )

        # Assert
        assert resolved_nas == nas
        assert resolved_room == room
        assert resolved_site == site

    def test_resolve_ap_location_not_found(self, mock_session):
        # Arrange
        mock_result = MagicMock()
        mock_result.first.return_value = None
        mock_session.exec.return_value = mock_result

        # Act
        resolved_nas, resolved_room, resolved_site = resolve_ap_location(
            mock_session,
            "unknown_ap",
        )

        # Assert
        assert resolved_nas is None
        assert resolved_room is None
        assert resolved_site is None

    @patch("app.domains.topology.services.location_service.get_user_tracking_mode")
    @patch("app.domains.topology.services.location_service.resolve_ap_location")
    @patch("app.domains.topology.services.location_service.utcnow")
    def test_process_location_update_new_entry(
        self,
        mock_utcnow,
        mock_resolve,
        mock_get_mode,
        mock_session,
    ):
        # Arrange
        mock_get_mode.return_value = TrackingMode.COARSE

        site = Site(id=1, name="Site1", code="S1")
        room = Room(id=10, name="Room1", site_id=1)
        nas = Nas(id=100, nasname="AP1")
        mock_resolve.return_value = (nas, room, site)

        mock_utcnow.return_value = datetime(2026, 1, 1, 12, 0, 0, tzinfo=UTC)

        # Mock session.get returning None (New Entry)
        mock_session.get.return_value = None

        # Act
        process_location_update(
            mock_session,
            "user1",
            "aa:bb:cc:dd:ee:ff",
            "AP1",
            "10.0.0.5",
            "sess1",
        )

        # Assert
        # Check UserCurrentLocation creation
        mock_session.add.assert_any_call(ANY)

        # Check History log for NEW_SESSION
        mock_session.add.assert_any_call(ANY)
        mock_session.commit.assert_called_once()

    @patch("app.domains.topology.services.location_service.get_user_tracking_mode")
    @patch("app.domains.topology.services.location_service.resolve_ap_location")
    def test_process_location_update_tracking_off(
        self,
        mock_resolve,
        mock_get_mode,
        mock_session,
    ):
        mock_get_mode.return_value = TrackingMode.OFF

        process_location_update(mock_session, "user1", "mac", "ap", "ip", "sess")

        mock_resolve.assert_not_called()
        mock_session.commit.assert_not_called()

    @patch("app.domains.topology.services.location_service.get_user_tracking_mode")
    @patch("app.domains.topology.services.location_service.resolve_ap_location")
    def test_process_location_update_coarse_no_site_change(
        self,
        mock_resolve,
        mock_get_mode,
        mock_session,
    ):
        # Arrange
        mock_get_mode.return_value = TrackingMode.COARSE

        site = Site(id=1, name="Site1", code="S1")
        mock_resolve.return_value = (Nas(), Room(), site)

        # Existing location at same site
        current_loc = UserCurrentLocation(
            username="user1",
            site_code="S1",
            ap_name="OldAP",
        )
        mock_session.get.return_value = current_loc

        # Act
        process_location_update(
            mock_session,
            "user1",
            "mac",
            "NewAP",
            "ip",
            "sess",
        )

        # Assert
        # Should update current location
        assert current_loc.ap_name == "NewAP"
        # But NOT log history (Coarse mode only logs site changes)
        # We expect 0 calls to add() because no new history object created
        mock_session.add.assert_not_called()
        mock_session.commit.assert_called_once()

    @patch("app.domains.topology.services.location_service.get_user_tracking_mode")
    @patch("app.domains.topology.services.location_service.resolve_ap_location")
    def test_process_location_update_full_roaming_log(
        self,
        mock_resolve,
        mock_get_mode,
        mock_session,
    ):
        # Arrange
        mock_get_mode.return_value = TrackingMode.FULL

        site = Site(id=1, code="S1")
        mock_resolve.return_value = (Nas(), Room(), site)

        current_loc = UserCurrentLocation(
            username="user1",
            site_code="S1",
            ap_name="OldAP",
        )
        mock_session.get.return_value = current_loc

        # Act
        process_location_update(
            mock_session,
            "user1",
            "mac",
            "NewAP",
            "ip",
            "sess",
        )

        # Assert
        # Full mode logs AP changes even in same site
        mock_session.add.assert_called()  # History added
        assert current_loc.ap_name == "NewAP"
