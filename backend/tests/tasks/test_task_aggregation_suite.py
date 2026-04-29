from unittest import mock

import pytest
from app.tasks.dns_aggregation import aggregate_dns_logs_hourly
from app.tasks.metrics_aggregation import (
    aggregate_hourly_metrics,
)
from app.tasks.traffic_aggregation import task_aggregate_daily_traffic


# =============================================================================
# DNS & LOG AGGREGATION
# =============================================================================
class TestTaskDNSAggregation:
    @pytest.mark.asyncio
    async def test_aggregate_dns_logs_hourly(self):
        mock_session = mock.AsyncMock()
        mock_result = mock.Mock()
        mock_result.all.return_value = ["id1", "id2"]
        mock_session.execute.return_value = mock_result

        with mock.patch(
            "app.tasks.dns_aggregation.async_session_factory",
        ) as mock_factory:
            mock_factory.return_value.__aenter__.return_value = mock_session
            result = await aggregate_dns_logs_hourly()
            assert result["status"] == "success"
            assert result["domains_aggregated"] == 2
            mock_session.commit.assert_called_once()


# =============================================================================
# METRICS & TRAFFIC AGGREGATION
# =============================================================================
class TestTaskMetricsAggregation:
    @pytest.mark.asyncio
    async def test_aggregate_hourly_metrics_success(self):
        mock_session = mock.AsyncMock()
        with (
            mock.patch("app.tasks.metrics_aggregation.session_scope") as mock_scope,
            mock.patch(
                "app.tasks.metrics_aggregation.metrics_aggregation_service.aggregate_hourly",
            ) as mock_service,
        ):
            mock_scope.return_value.__aenter__.return_value = mock_session
            mock_service.return_value = 10
            res = await aggregate_hourly_metrics()
            assert res["status"] == "success"
            assert res["aggregated"] == 10

    @pytest.mark.asyncio
    async def test_task_aggregate_daily_traffic_success(self):
        mock_session = mock.AsyncMock()
        with (
            mock.patch("app.tasks.traffic_aggregation.get_async_session") as mock_scope,
            mock.patch(
                "app.tasks.traffic_aggregation.aggregation_service.get_daily_summary",
            ) as mock_agg,
        ):
            mock_scope.return_value.__aenter__.return_value = mock_session
            mock_agg.return_value = {"date": "2025-05-01", "total_sessions": 500}
            res = await task_aggregate_daily_traffic()
            assert res["status"] == "success"
            assert res["summary"]["total_sessions"] == 500
