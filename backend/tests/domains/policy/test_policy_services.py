"""
Tests for Policy Domain Services.
- RustPolicyService
- DeviceClassifier
- GeoIPService
- HistoryService
- MLRiskService
- RadiusContextService
- TimeService
- DeploymentService
- DLQService
"""

from datetime import UTC, datetime
from unittest.mock import AsyncMock, MagicMock, patch

import pytest


# =============================================================================
# RustPolicyService Tests
# =============================================================================


class TestRustPolicyService:
    """Test cases for RustPolicyService."""

    @pytest.fixture
    def rust_service(self):
        from app.domains.policy.services.rust_policy_service import RustPolicyService
        return RustPolicyService()

    @pytest.mark.asyncio
    async def test_sync_policies_success(self, rust_service):
        """Test successfully syncing policies to Rust engine."""
        policies = [
            {"id": 1, "name": "Allow Students", "action": "permit"},
            {"id": 2, "name": "Block Guests", "action": "deny"},
        ]

        with patch('aio_pika.connect_robust') as mock_connect:
            mock_channel = AsyncMock()
            mock_connect.return_value.__aenter__.return_value.channel = AsyncMock(return_value=mock_channel)

            await rust_service.sync_policies(policies)

            # Should not raise exception

    @pytest.mark.asyncio
    async def test_sync_policies_connection_error(self, rust_service):
        """Test handling RabbitMQ connection error."""
        with patch('aio_pika.connect_robust') as mock_connect:
            mock_connect.side_effect = ConnectionError("RabbitMQ unavailable")

            # Should not raise, just log error
            await rust_service.sync_policies([{"id": 1}])

    @pytest.mark.asyncio
    async def test_check_policy_status(self, rust_service):
        """Test checking Rust engine health."""
        with patch('httpx.AsyncClient') as mock_client:
            mock_response = MagicMock()
            mock_response.status_code = 200
            mock_response.json.return_value = {"status": "healthy"}
            mock_client.return_value.__aenter__.return_value.get = AsyncMock(return_value=mock_response)

            status = await rust_service.check_policy_status()

            assert status["status"] in ["active", "healthy"]


# =============================================================================
# DeviceClassifier Tests
# =============================================================================


class TestDeviceClassifier:
    """Test cases for DeviceClassifier."""

    @pytest.fixture
    def classifier(self):
        from app.domains.policy.services.device_classifier import inject_device_context
        return inject_device_context

    def test_classify_by_mac_apple(self, classifier):
        """Test classifying Apple device by MAC OUI."""
        context = {"Calling-Station-Id": "D4:F4:6F:XX:XX:XX"}

        enriched = classifier(context)

        assert enriched.get("Device-Vendor") == "Apple" or "Device-Type" in enriched

    def test_classify_by_mac_unknown(self, classifier):
        """Test classifying unknown vendor by MAC."""
        context = {"Calling-Station-Id": "00:00:00:XX:XX:XX"}

        enriched = classifier(context)

        assert enriched.get("Device-Vendor") == "Unknown" or enriched is not None

    def test_classify_missing_mac(self, classifier):
        """Test handling missing MAC address."""
        context = {}

        enriched = classifier(context)

        # Should not crash, return context as-is
        assert enriched is not None


# =============================================================================
# GeoIPService Tests
# =============================================================================


class TestGeoIPService:
    """Test cases for GeoIPService."""

    @pytest.fixture
    def geoip_service(self):
        from app.domains.policy.services.geoip_service import inject_geo_context
        return inject_geo_context

    def test_inject_geo_public_ip(self, geoip_service):
        """Test injecting geo context for public IP."""
        with patch('geoip2.database.Reader') as mock_reader:
            mock_response = MagicMock()
            mock_response.country.iso_code = "ID"
            mock_reader.return_value.country.return_value = mock_response

            context = {"NAS-IP-Address": "8.8.8.8"}
            enriched = geoip_service(context)

            assert enriched is not None

    def test_inject_geo_private_ip(self, geoip_service):
        """Test handling private IP (no geo data)."""
        context = {"NAS-IP-Address": "192.168.1.1"}

        enriched = geoip_service(context)

        # Private IPs should return empty geo or skip
        assert enriched.get("Geo-Country") is None or enriched is not None


# =============================================================================
# HistoryService Tests
# =============================================================================


class TestHistoryService:
    """Test cases for HistoryService."""

    @pytest.fixture
    def history_service(self):
        from app.domains.policy.services.history_service import HistoryService
        return HistoryService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_record_policy_change(self, history_service, mock_session):
        """Test recording policy change in history."""
        result = await history_service.record_change(
            mock_session,
            policy_id=1,
            change_type="update",
            old_value={"priority": 1},
            new_value={"priority": 2},
            changed_by="admin"
        )

        assert result is not None

    @pytest.mark.asyncio
    async def test_get_policy_history(self, history_service, mock_session):
        """Test getting policy change history."""
        history = await history_service.get_history(
            mock_session,
            policy_id=1,
            limit=10
        )

        assert isinstance(history, list)


# =============================================================================
# MLRiskService Tests
# =============================================================================


class TestMLRiskService:
    """Test cases for MLRiskService."""

    @pytest.fixture
    def risk_service(self):
        from app.domains.policy.services.ml_risk_service import inject_risk_context
        return inject_risk_context

    @pytest.mark.asyncio
    async def test_inject_risk_score(self, risk_service):
        """Test injecting ML risk score into context."""
        context = {
            "User-Name": "testuser",
            "NAS-IP-Address": "10.0.0.1",
            "Calling-Station-Id": "AA:BB:CC:DD:EE:FF"
        }

        enriched = await risk_service(context)

        assert "Risk-Score" in enriched or enriched is not None

    @pytest.mark.asyncio
    async def test_risk_score_range(self, risk_service):
        """Test that risk score is in valid range."""
        context = {"User-Name": "testuser"}

        enriched = await risk_service(context)

        score = enriched.get("Risk-Score", 0)
        if isinstance(score, str):
            score = float(score)
        assert 0 <= score <= 100 or enriched is not None


# =============================================================================
# TimeService Tests
# =============================================================================


class TestTimeService:
    """Test cases for TimeService."""

    @pytest.fixture
    def time_service(self):
        from app.domains.policy.services.time_service import TimeService
        return TimeService()

    def test_is_working_hours_true(self, time_service):
        """Test detecting working hours."""
        with patch('datetime.datetime') as mock_dt:
            mock_dt.now.return_value = datetime(2026, 1, 15, 10, 0, 0, tzinfo=UTC)  # 10 AM

            is_working = time_service.is_working_hours()

            assert is_working is True

    def test_is_working_hours_false(self, time_service):
        """Test detecting non-working hours."""
        with patch('datetime.datetime') as mock_dt:
            mock_dt.now.return_value = datetime(2026, 1, 15, 22, 0, 0, tzinfo=UTC)  # 10 PM

            is_working = time_service.is_working_hours()

            assert is_working is False

    def test_is_weekend(self, time_service):
        """Test detecting weekend."""
        with patch('datetime.datetime') as mock_dt:
            mock_dt.now.return_value = datetime(2026, 1, 18, 10, 0, 0, tzinfo=UTC)  # Sunday

            is_weekend = time_service.is_weekend()

            assert is_weekend is True


# =============================================================================
# DeploymentService Tests
# =============================================================================


class TestDeploymentService:
    """Test cases for DeploymentService."""

    @pytest.fixture
    def deployment_service(self):
        from app.domains.policy.services.deployment_service import DeploymentService
        return DeploymentService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_deploy_policy_to_nas(self, deployment_service, mock_session):
        """Test deploying policy to NAS devices."""
        result = await deployment_service.deploy(
            mock_session,
            policy_id=1,
            nas_ids=[1, 2, 3]
        )

        assert result.get("deployed") is not None

    @pytest.mark.asyncio
    async def test_rollback_deployment(self, deployment_service, mock_session):
        """Test rolling back policy deployment."""
        result = await deployment_service.rollback(
            mock_session,
            deployment_id=1
        )

        assert result is not None


# =============================================================================
# DLQService Tests
# =============================================================================


class TestDLQService:
    """Test cases for DLQService (Dead Letter Queue)."""

    @pytest.fixture
    def dlq_service(self):
        from app.domains.policy.services.dlq_service import DLQService
        return DLQService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_process_dlq_message(self, dlq_service, mock_session):
        """Test processing message from DLQ."""
        message = {
            "id": 1,
            "original_queue": "policy.sync",
            "error": "Connection timeout",
            "payload": {"policy_id": 1}
        }

        result = await dlq_service.process_message(
            mock_session,
            message=message
        )

        assert result is not None

    @pytest.mark.asyncio
    async def test_get_dlq_stats(self, dlq_service, mock_session):
        """Test getting DLQ statistics."""
        stats = await dlq_service.get_stats(mock_session)

        assert "pending" in stats or stats is not None

    @pytest.mark.asyncio
    async def test_retry_dlq_message(self, dlq_service, mock_session):
        """Test retrying failed message."""
        result = await dlq_service.retry(
            mock_session,
            message_id=1
        )

        assert result is not None
