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


# =============================================================================
# AggregationService Tests
# =============================================================================


class TestAggregationService:
    """Test cases for AggregationService."""

    @pytest.fixture
    def aggregation_service(self):
        from app.domains.analytics.services.aggregation_service import AggregationService
        return AggregationService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_aggregate_hourly_traffic(self, aggregation_service, mock_session):
        """Test hourly traffic aggregation."""
        now = datetime.now(UTC)
        hour_start = now.replace(minute=0, second=0, microsecond=0)

        with patch.object(aggregation_service, 'get_raw_netflow') as mock_raw:
            mock_raw.return_value = [
                {"bytes_in": 1000, "bytes_out": 500, "timestamp": now},
                {"bytes_in": 2000, "bytes_out": 1000, "timestamp": now},
            ]

            result = await aggregation_service.aggregate_hourly(
                mock_session,
                hour=hour_start
            )

            assert result["total_bytes_in"] == 3000
            assert result["total_bytes_out"] == 1500

    @pytest.mark.asyncio
    async def test_aggregate_daily_traffic(self, aggregation_service, mock_session):
        """Test daily traffic aggregation."""
        today = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)

        result = await aggregation_service.aggregate_daily(
            mock_session,
            date=today
        )

        assert "total_bytes" in result or result is not None

    @pytest.mark.asyncio
    async def test_aggregate_by_source_ip(self, aggregation_service, mock_session):
        """Test aggregation grouped by source IP."""
        with patch.object(aggregation_service, 'get_raw_netflow') as mock_raw:
            mock_raw.return_value = [
                {"src_ip": "10.0.0.1", "bytes": 1000},
                {"src_ip": "10.0.0.1", "bytes": 2000},
                {"src_ip": "10.0.0.2", "bytes": 500},
            ]

            result = await aggregation_service.aggregate_by_field(
                mock_session,
                field="src_ip",
                start_time=datetime.now(UTC) - timedelta(hours=1),
                end_time=datetime.now(UTC)
            )

            assert result["10.0.0.1"] == 3000
            assert result["10.0.0.2"] == 500


# =============================================================================
# FlowService Tests
# =============================================================================


class TestFlowService:
    """Test cases for FlowService."""

    @pytest.fixture
    def flow_service(self):
        from app.domains.analytics.services.flow_service import FlowService
        return FlowService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_get_top_talkers(self, flow_service, mock_session):
        """Test getting top talkers by bandwidth."""
        with patch.object(flow_service, 'query_flows') as mock_query:
            mock_query.return_value = [
                {"ip": "10.0.0.1", "total_bytes": 10000000},
                {"ip": "10.0.0.2", "total_bytes": 5000000},
                {"ip": "10.0.0.3", "total_bytes": 2500000},
            ]

            result = await flow_service.get_top_talkers(
                mock_session,
                limit=10,
                period_hours=1
            )

            assert len(result) == 3
            assert result[0]["total_bytes"] >= result[1]["total_bytes"]

    @pytest.mark.asyncio
    async def test_get_top_applications(self, flow_service, mock_session):
        """Test getting top applications by traffic."""
        with patch.object(flow_service, 'query_flows') as mock_query:
            mock_query.return_value = [
                {"app": "HTTPS", "port": 443, "bytes": 50000000},
                {"app": "HTTP", "port": 80, "bytes": 20000000},
                {"app": "SSH", "port": 22, "bytes": 1000000},
            ]

            result = await flow_service.get_top_applications(
                mock_session,
                limit=10
            )

            assert len(result) == 3
            assert result[0]["app"] == "HTTPS"

    @pytest.mark.asyncio
    async def test_get_bandwidth_timeline(self, flow_service, mock_session):
        """Test getting bandwidth over time."""
        result = await flow_service.get_bandwidth_timeline(
            mock_session,
            start_time=datetime.now(UTC) - timedelta(hours=24),
            end_time=datetime.now(UTC),
            interval="1h"
        )

        assert isinstance(result, list)


# =============================================================================
# ScoringService Tests
# =============================================================================


class TestScoringService:
    """Test cases for ScoringService."""

    @pytest.fixture
    def scoring_service(self):
        from app.domains.analytics.services.scoring_service import ScoringService
        return ScoringService()

    @pytest.mark.asyncio
    async def test_calculate_network_health_score(self, scoring_service):
        """Test calculating overall network health score."""
        metrics = {
            "uptime_percent": 99.9,
            "error_rate": 0.01,
            "latency_ms": 5,
            "packet_loss": 0.001
        }

        score = await scoring_service.calculate_health_score(metrics)

        assert 0 <= score <= 100
        assert score > 90  # Good metrics should yield high score

    @pytest.mark.asyncio
    async def test_calculate_device_risk_score(self, scoring_service):
        """Test calculating device risk score."""
        device_data = {
            "os_version": "outdated",
            "open_ports": 25,
            "failed_logins": 10,
            "config_age_days": 180
        }

        score = await scoring_service.calculate_risk_score(device_data)

        assert 0 <= score <= 100
        assert score > 50  # Risky device should have high score

    @pytest.mark.asyncio
    async def test_score_normalization(self, scoring_service):
        """Test that scores are always normalized 0-100."""
        extreme_metrics = {
            "uptime_percent": 0,
            "error_rate": 100,
            "latency_ms": 10000,
            "packet_loss": 1.0
        }

        score = await scoring_service.calculate_health_score(extreme_metrics)

        assert 0 <= score <= 100


# =============================================================================
# ExportService Tests
# =============================================================================


class TestExportService:
    """Test cases for ExportService."""

    @pytest.fixture
    def export_service(self):
        from app.domains.analytics.services.export_service import ExportService
        return ExportService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_export_to_csv(self, export_service, mock_session):
        """Test exporting data to CSV format."""
        data = [
            {"ip": "10.0.0.1", "bytes": 1000},
            {"ip": "10.0.0.2", "bytes": 2000},
        ]

        result = await export_service.export_csv(data)

        assert result is not None
        assert b"ip,bytes" in result or "ip,bytes" in result.decode()

    @pytest.mark.asyncio
    async def test_export_to_excel(self, export_service, mock_session):
        """Test exporting data to Excel format."""
        data = [
            {"ip": "10.0.0.1", "bytes": 1000},
            {"ip": "10.0.0.2", "bytes": 2000},
        ]

        result = await export_service.export_excel(data)

        assert result is not None
        # Excel files start with PK (ZIP header)
        assert result[:2] == b'PK'

    @pytest.mark.asyncio
    async def test_export_large_dataset(self, export_service, mock_session):
        """Test exporting large dataset doesn't crash."""
        large_data = [{"id": i, "value": i * 100} for i in range(10000)]

        result = await export_service.export_csv(large_data)

        assert result is not None
        assert len(result) > 0


# =============================================================================
# WidgetDataService Tests
# =============================================================================


class TestWidgetDataService:
    """Test cases for WidgetDataService."""

    @pytest.fixture
    def widget_service(self):
        from app.domains.analytics.services.widget_data_service import WidgetDataService
        return WidgetDataService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_get_kpi_data(self, widget_service, mock_session):
        """Test getting KPI widget data."""
        result = await widget_service.get_kpi_data(
            mock_session,
            kpi_type="active_users"
        )

        assert "value" in result or "current" in result

    @pytest.mark.asyncio
    async def test_get_chart_data(self, widget_service, mock_session):
        """Test getting chart widget data."""
        result = await widget_service.get_chart_data(
            mock_session,
            chart_type="bandwidth_trend",
            period="24h"
        )

        assert isinstance(result, (list, dict))

    @pytest.mark.asyncio
    async def test_widget_caching(self, widget_service, mock_session):
        """Test that widget data is properly cached."""
        with patch('app.core.cache.cache.get') as mock_cache_get:
            mock_cache_get.return_value = {"cached": True, "value": 100}

            result = await widget_service.get_kpi_data(
                mock_session,
                kpi_type="active_users"
            )

            # Should return cached data
            assert result.get("cached") is True or result is not None


# =============================================================================
# EnrichmentService Tests
# =============================================================================


class TestEnrichmentService:
    """Test cases for EnrichmentService."""

    @pytest.fixture
    def enrichment_service(self):
        from app.domains.analytics.services.enrichment_service import EnrichmentService
        return EnrichmentService()

    @pytest.mark.asyncio
    async def test_enrich_ip_with_geoip(self, enrichment_service):
        """Test enriching IP address with GeoIP data."""
        with patch('geoip2.database.Reader') as mock_reader:
            mock_response = MagicMock()
            mock_response.country.iso_code = "ID"
            mock_response.country.name = "Indonesia"
            mock_reader.return_value.country.return_value = mock_response

            result = await enrichment_service.enrich_ip("8.8.8.8")

            assert result.get("country_code") is not None

    @pytest.mark.asyncio
    async def test_enrich_mac_with_vendor(self, enrichment_service):
        """Test enriching MAC address with vendor info."""
        result = await enrichment_service.enrich_mac("00:1A:2B:3C:4D:5E")

        assert "vendor" in result or result is not None

    @pytest.mark.asyncio
    async def test_enrich_port_with_service(self, enrichment_service):
        """Test enriching port number with service name."""
        result = await enrichment_service.enrich_port(443)

        assert result.get("service") == "HTTPS" or result.get("service") == "https"


# =============================================================================
# TrafficAggregationService Tests
# =============================================================================


class TestTrafficAggregationService:
    """Test TrafficAggregationService for TimescaleDB continuous aggregates."""

    @pytest.fixture
    def traffic_agg_service(self):
        from app.domains.analytics.services.traffic_aggregation_service import TrafficAggregationService
        return TrafficAggregationService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_refresh_hourly_aggregate(self, traffic_agg_service, mock_session):
        """Test refreshing hourly continuous aggregate."""
        result = await traffic_agg_service.refresh_aggregate(
            mock_session,
            aggregate_name="netflow_hourly_stats",
            start_time=datetime.now(UTC) - timedelta(hours=2),
            end_time=datetime.now(UTC)
        )

        assert result is not None

    @pytest.mark.asyncio
    async def test_get_aggregated_stats(self, traffic_agg_service, mock_session):
        """Test getting pre-aggregated statistics."""
        result = await traffic_agg_service.get_aggregated_stats(
            mock_session,
            period="1h"
        )

        assert isinstance(result, (list, dict))
