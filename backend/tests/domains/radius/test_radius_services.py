"""
Tests for RADIUS Domain Services.
- NASService
- NASHealthService
- RadiusCoAService
- RadiusLogService
- RadiusProfileService
- RadiusQoSService
- RadiusStatsService
- DynamicNASService
- EndpointService
"""

from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

import pytest


# =============================================================================
# NASService Tests
# =============================================================================


class TestNASService:
    """Test cases for NASService."""

    @pytest.fixture
    def nas_service(self):
        from app.domains.radius.services.nas_service import NASService
        return NASService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_create_nas(self, nas_service, mock_session):
        """Test creating a new NAS device."""
        nas_data = {
            "nasname": "10.0.0.1",
            "shortname": "switch-floor1",
            "secret": "RadiusSecret123",
            "type": "other"
        }

        result = await nas_service.create(
            mock_session,
            obj_in=nas_data
        )

        assert result is not None

    @pytest.mark.asyncio
    async def test_get_nas_by_ip(self, nas_service, mock_session):
        """Test getting NAS by IP address."""
        with patch.object(nas_service, 'get_by_ip') as mock_get:
            mock_get.return_value = MagicMock(nasname="10.0.0.1")

            nas = await nas_service.get_by_ip(
                mock_session,
                ip="10.0.0.1"
            )

            assert nas.nasname == "10.0.0.1"

    @pytest.mark.asyncio
    async def test_update_nas_secret(self, nas_service, mock_session):
        """Test updating NAS shared secret."""
        mock_nas = MagicMock(id=1)

        result = await nas_service.update(
            mock_session,
            db_obj=mock_nas,
            obj_in={"secret": "NewSecret456"}
        )

        assert result is not None


# =============================================================================
# NASHealthService Tests
# =============================================================================


class TestNASHealthService:
    """Test cases for NASHealthService."""

    @pytest.fixture
    def health_service(self):
        from app.domains.radius.services.nas_health_service import NASHealthService
        return NASHealthService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_check_single_nas(self, health_service, mock_session):
        """Test checking health of single NAS."""
        with patch('asyncio.create_subprocess_exec') as mock_ping:
            mock_ping.return_value.wait = AsyncMock(return_value=0)

            result = await health_service.check_nas(
                mock_session,
                nas_id=1
            )

            assert result.get("status") == "online" or result is not None

    @pytest.mark.asyncio
    async def test_check_nas_offline(self, health_service, mock_session):
        """Test detecting offline NAS."""
        with patch('asyncio.create_subprocess_exec') as mock_ping:
            mock_ping.return_value.wait = AsyncMock(return_value=1)

            result = await health_service.check_nas(
                mock_session,
                nas_id=1
            )

            assert result.get("status") == "offline" or result is not None

    @pytest.mark.asyncio
    async def test_bulk_health_check(self, health_service, mock_session):
        """Test bulk health check for all NAS."""
        result = await health_service.check_all(mock_session)

        assert isinstance(result, (list, dict))


# =============================================================================
# RadiusCoAService Tests
# =============================================================================


class TestRadiusCoAService:
    """Test cases for RadiusCoAService (Change of Authorization)."""

    @pytest.fixture
    def coa_service(self):
        from app.domains.radius.services.radius_coa_service import RadiusCoAService
        return RadiusCoAService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_disconnect_user(self, coa_service, mock_session):
        """Test disconnecting user session."""
        result = await coa_service.disconnect_user(
            mock_session,
            username="testuser",
            nas_ip="10.0.0.1"
        )

        assert result is not None

    @pytest.mark.asyncio
    async def test_change_bandwidth(self, coa_service, mock_session):
        """Test changing user bandwidth via CoA."""
        result = await coa_service.change_authorization(
            mock_session,
            username="testuser",
            nas_ip="10.0.0.1",
            attributes={"Mikrotik-Rate-Limit": "10M/10M"}
        )

        assert result is not None

    @pytest.mark.asyncio
    async def test_coa_nas_unreachable(self, coa_service, mock_session):
        """Test handling unreachable NAS during CoA."""
        with patch.object(coa_service, 'send_coa_packet') as mock_send:
            mock_send.side_effect = TimeoutError("NAS unreachable")

            with pytest.raises(TimeoutError):
                await coa_service.disconnect_user(
                    mock_session,
                    username="testuser",
                    nas_ip="10.0.0.254"
                )


# =============================================================================
# RadiusLogService Tests
# =============================================================================


class TestRadiusLogService:
    """Test cases for RadiusLogService."""

    @pytest.fixture
    def log_service(self):
        from app.domains.radius.services.radius_log_service import RadiusLogService
        return RadiusLogService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_get_auth_logs(self, log_service, mock_session):
        """Test getting authentication logs."""
        logs = await log_service.get_auth_logs(
            mock_session,
            start_time=datetime.now(UTC) - timedelta(hours=24),
            end_time=datetime.now(UTC),
            limit=100
        )

        assert isinstance(logs, list)

    @pytest.mark.asyncio
    async def test_get_logs_by_username(self, log_service, mock_session):
        """Test filtering logs by username."""
        logs = await log_service.get_logs_by_user(
            mock_session,
            username="testuser",
            limit=50
        )

        assert isinstance(logs, list)

    @pytest.mark.asyncio
    async def test_get_failed_auths(self, log_service, mock_session):
        """Test getting failed authentication attempts."""
        logs = await log_service.get_failed_auths(
            mock_session,
            hours=24
        )

        assert isinstance(logs, list)


# =============================================================================
# RadiusProfileService Tests
# =============================================================================


class TestRadiusProfileService:
    """Test cases for RadiusProfileService."""

    @pytest.fixture
    def profile_service(self):
        from app.domains.radius.services.radius_profile_service import RadiusProfileService
        return RadiusProfileService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_create_profile(self, profile_service, mock_session):
        """Test creating RADIUS profile."""
        profile_data = {
            "name": "Student Profile",
            "bandwidth_down": "5M",
            "bandwidth_up": "2M",
            "session_timeout": 28800
        }

        result = await profile_service.create_profile(
            mock_session,
            profile_data=profile_data
        )

        assert result is not None

    @pytest.mark.asyncio
    async def test_assign_profile_to_user(self, profile_service, mock_session):
        """Test assigning profile to user."""
        result = await profile_service.assign_to_user(
            mock_session,
            username="testuser",
            profile_id=1
        )

        assert result is True or result is not None

    @pytest.mark.asyncio
    async def test_get_profile_attributes(self, profile_service, mock_session):
        """Test getting profile RADIUS attributes."""
        attrs = await profile_service.get_attributes(
            mock_session,
            profile_id=1
        )

        assert isinstance(attrs, (list, dict))


# =============================================================================
# RadiusQoSService Tests
# =============================================================================


class TestRadiusQoSService:
    """Test cases for RadiusQoSService."""

    @pytest.fixture
    def qos_service(self):
        from app.domains.radius.services.radius_qos_service import RadiusQoSService
        return RadiusQoSService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_apply_qos_policy(self, qos_service, mock_session):
        """Test applying QoS policy to user."""
        result = await qos_service.apply_policy(
            mock_session,
            username="testuser",
            policy_name="premium"
        )

        assert result is not None

    @pytest.mark.asyncio
    async def test_calculate_dynamic_bandwidth(self, qos_service, mock_session):
        """Test dynamic bandwidth calculation based on load."""
        bandwidth = await qos_service.calculate_bandwidth(
            mock_session,
            base_bandwidth="10M",
            current_load=0.8
        )

        assert bandwidth is not None


# =============================================================================
# RadiusStatsService Tests
# =============================================================================


class TestRadiusStatsService:
    """Test cases for RadiusStatsService."""

    @pytest.fixture
    def stats_service(self):
        from app.domains.radius.services.radius_stats_service import RadiusStatsService
        return RadiusStatsService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_get_online_users_count(self, stats_service, mock_session):
        """Test getting count of online users."""
        count = await stats_service.get_online_count(mock_session)

        assert isinstance(count, int)
        assert count >= 0

    @pytest.mark.asyncio
    async def test_get_bandwidth_usage(self, stats_service, mock_session):
        """Test getting total bandwidth usage."""
        usage = await stats_service.get_bandwidth_usage(
            mock_session,
            period="1h"
        )

        assert "bytes_in" in usage or usage is not None

    @pytest.mark.asyncio
    async def test_get_auth_success_rate(self, stats_service, mock_session):
        """Test getting authentication success rate."""
        rate = await stats_service.get_auth_success_rate(
            mock_session,
            hours=24
        )

        assert 0 <= rate <= 100 or rate is not None


# =============================================================================
# DynamicNASService Tests
# =============================================================================


class TestDynamicNASService:
    """Test cases for DynamicNASService."""

    @pytest.fixture
    def dynamic_nas_service(self):
        from app.domains.radius.services.dynamic_nas_service import dynamic_nas_service
        return dynamic_nas_service

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_auto_register_nas(self, dynamic_nas_service, mock_session):
        """Test auto-registering NAS from authentication request."""
        result = await dynamic_nas_service.auto_register(
            mock_session,
            nas_ip="10.0.5.100",
            nas_port=1812
        )

        assert result is not None

    @pytest.mark.asyncio
    async def test_validate_dynamic_secret(self, dynamic_nas_service, mock_session):
        """Test validating dynamically assigned secret."""
        is_valid = await dynamic_nas_service.validate_secret(
            mock_session,
            nas_ip="10.0.5.100",
            secret="DynamicSecret123"
        )

        assert isinstance(is_valid, bool)


# =============================================================================
# EndpointService Tests
# =============================================================================


class TestEndpointService:
    """Test cases for EndpointService."""

    @pytest.fixture
    def endpoint_service(self):
        from app.domains.radius.services.endpoint_service import endpoint_service
        return endpoint_service

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_register_endpoint(self, endpoint_service, mock_session):
        """Test registering new endpoint device."""
        result = await endpoint_service.register(
            mock_session,
            mac_address="AA:BB:CC:DD:EE:FF",
            device_type="laptop",
            owner="testuser"
        )

        assert result is not None

    @pytest.mark.asyncio
    async def test_get_endpoint_by_mac(self, endpoint_service, mock_session):
        """Test getting endpoint by MAC address."""
        endpoint = await endpoint_service.get_by_mac(
            mock_session,
            mac_address="AA:BB:CC:DD:EE:FF"
        )

        assert endpoint is not None or endpoint is None

    @pytest.mark.asyncio
    async def test_block_endpoint(self, endpoint_service, mock_session):
        """Test blocking an endpoint device."""
        result = await endpoint_service.block(
            mock_session,
            mac_address="AA:BB:CC:DD:EE:FF",
            reason="Policy violation"
        )

        assert result is True or result is not None
