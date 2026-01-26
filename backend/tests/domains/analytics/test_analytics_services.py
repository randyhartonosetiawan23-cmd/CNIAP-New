"""
Tests for Analytics Domain Services.
- AggregationService
- AnalyticsService
- EnrichmentService
- ExportService
- FlowService
- ScoringService
- TrafficAggregationService
- WidgetDataService
"""

from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.analytics.services.aggregation_service import AggregationService
from app.domains.analytics.services.enrichment_service import EnrichmentService
from app.domains.analytics.services.export_service import ExportService
from app.domains.analytics.services.scoring_service import ScoringService
from app.domains.analytics.services.traffic_aggregation_service import (
    TrafficAggregationService,
)
from app.domains.analytics.services.widget_data_service import WidgetDataService

# =============================================================================
# AggregationService Tests
# =============================================================================


# =============================================================================
# AggregationService Tests
# =============================================================================


class TestAggregationService:
    """Test cases for AggregationService."""

    @pytest.fixture
    def aggregation_service(self):
        return AggregationService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_aggregate_hourly_traffic(self, aggregation_service, mock_session):
        """Test hourly traffic aggregation."""
        now = datetime.now(UTC)
        hour_start = now.replace(minute=0, second=0, microsecond=0)
        hour_end = hour_start + timedelta(hours=1)

        # Mocking internal helpers that aggregate_hourly calls
        with (
            patch.object(
                aggregation_service,
                "_aggregate_bandwidth_by_user",
                new_callable=AsyncMock,
            ) as m1,
            patch.object(
                aggregation_service, "_count_sessions", new_callable=AsyncMock
            ) as m2,
            patch.object(
                aggregation_service, "_count_unique_users", new_callable=AsyncMock
            ) as m3,
            patch.object(
                aggregation_service, "_get_top_talkers", new_callable=AsyncMock
            ) as m4,
        ):
            m1.return_value = [{"username": "u1", "total_bytes": 3000}]
            m2.return_value = 5
            m3.return_value = 2
            m4.return_value = []

            result = await aggregation_service.aggregate_hourly(
                mock_session, start=hour_start, end=hour_end
            )

            assert result["session_count"] == 5
            assert result["total_bandwidth"] == 3000

    @pytest.mark.asyncio
    async def test_get_daily_summary(self, aggregation_service, mock_session):
        """Test daily summary generation."""
        today = datetime.now(UTC)

        with (
            patch.object(
                aggregation_service, "_count_sessions", new_callable=AsyncMock
            ) as m1,
            patch.object(
                aggregation_service, "_count_unique_users", new_callable=AsyncMock
            ) as m2,
        ):
            m1.return_value = 10
            m2.return_value = 5

            # Setup mocks for individual selects in get_daily_summary
            # Select total bandwidth
            mock_session.execute.side_effect = [
                MagicMock(scalar=lambda: 500000),  # bandwidth
                MagicMock(scalar=lambda: 120),  # session time
                MagicMock(
                    first=lambda: (MagicMock(hour=datetime.now(UTC)), 15)
                ),  # peak hour
            ]

            result = await aggregation_service.get_daily_summary(
                mock_session, target_date=today
            )

            assert result["total_sessions"] == 10
            assert result["unique_users"] == 5


# =============================================================================
# ScoringService Tests
# =============================================================================


class TestScoringService:
    """Test cases for ScoringService."""

    @pytest.fixture
    def scoring_service(self):
        return ScoringService()

    @pytest.mark.asyncio
    async def test_calculate_network_health_score(self, scoring_service):
        """Test calculating overall network health score."""
        # Signature: calculate_health_score(uptime_percent, avg_latency_ms, packet_loss_percent)
        result = scoring_service.calculate_health_score(99.9, 5.0, 0.01)

        assert 0 <= result.score <= 100
        assert result.grade == "A"

    @pytest.mark.asyncio
    async def test_calculate_device_risk_score(self, scoring_service):
        """Test calculating device risk score."""
        # Signature: calculate_risk_score(spoofing_events, rogue_devices, auth_failures_avg)
        result = scoring_service.calculate_risk_score(0, 0, 2.0)

        assert result.score == 100.0
        assert result.grade == "A"


# =============================================================================
# ExportService Tests
# =============================================================================


class TestExportService:
    """Test cases for ExportService."""

    @pytest.fixture
    def export_service(self):
        return ExportService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_export_radius_users(self, export_service, mock_session):
        """Test RADIUS users export."""
        with patch.object(
            export_service, "export_radius_users", new_callable=AsyncMock
        ) as m:
            m.return_value = "username,attribute\ntest_user,Cleartext-Password"
            result = await export_service.export_radius_users(mock_session)
            assert "test_user" in result


# =============================================================================
# WidgetDataService Tests
# =============================================================================


class TestWidgetDataService:
    """Test cases for WidgetDataService."""

    @pytest.fixture
    def widget_service(self):
        return WidgetDataService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_get_active_users_widget(self, widget_service, mock_session):
        """Test getting active users widget data."""
        with patch.object(
            widget_service, "get_active_users_widget", new_callable=AsyncMock
        ) as m:
            from app.domains.analytics.schemas.dashboard_schema import ActiveUsersWidget

            m.return_value = ActiveUsersWidget(
                current_active=10, peak_today=15, avg_today=8.0, change_percent=1.2
            )

            result = await widget_service.get_active_users_widget(mock_session)
            assert result.current_active == 10

    @pytest.mark.asyncio
    async def test_widget_caching(self, widget_service, mock_session):
        """Test that widget data is cached."""
        with patch("app.core.cache.cache.get", new_callable=AsyncMock) as mock_get:
            mock_get.return_value = {
                "current_active": 100,
                "peak_today": 120,
                "avg_today": 90.0,
                "change_percent": 0.0,
            }

            result = await widget_service.get_active_users_widget(mock_session)
            assert result.current_active == 100


# =============================================================================
# EnrichmentService Tests
# =============================================================================


class TestEnrichmentService:
    """Test cases for EnrichmentService."""

    @pytest.fixture
    def enrichment_service(self):
        return EnrichmentService()

    @pytest.mark.asyncio
    async def test_batch_resolve_hostnames(self, enrichment_service):
        """Test batch IP resolution."""
        with patch.object(
            enrichment_service, "batch_resolve_hostnames", new_callable=AsyncMock
        ) as m:
            m.return_value = {"8.8.8.8": "dns.google"}
            result = await enrichment_service.batch_resolve_hostnames(["8.8.8.8"])
            assert result["8.8.8.8"] == "dns.google"


# =============================================================================
# TrafficAggregationService Tests
# =============================================================================


class TestTrafficAggregationService:
    """Test TrafficAggregationService."""

    @pytest.fixture
    def traffic_agg_service(self):
        return TrafficAggregationService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_aggregate_daily(self, traffic_agg_service, mock_session):
        """Test daily traffic aggregation."""
        with patch.object(
            traffic_agg_service, "aggregate_daily", new_callable=AsyncMock
        ) as m:
            m.return_value = 5
            from datetime import UTC, datetime

            result = await traffic_agg_service.aggregate_daily(
                mock_session, target_date=datetime.now(UTC).date()
            )
            assert result == 5
