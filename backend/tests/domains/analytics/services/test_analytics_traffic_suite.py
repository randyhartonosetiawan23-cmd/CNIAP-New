from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, patch

import pytest
from app.domains.analytics.services.aggregation_service import aggregation_service
from app.domains.analytics.services.flow_service import flow_service


# =============================================================================
# FLOW COLLECTOR & TOP TALKERS
# =============================================================================
class TestAnalyticsFlows:
    @pytest.mark.asyncio
    @patch("app.domains.analytics.services.flow_service.send_to_rust_engine")
    async def test_start_collector_success(self, mock_send):
        mock_send.return_value = "msg-1"
        res = await flow_service.start_collector(
            collector="netflow",
            correlation_id="c1",
        )
        assert res == "msg-1"

    @pytest.mark.asyncio
    @patch("app.domains.analytics.services.flow_service.cache")
    async def test_process_top_talkers_success(self, mock_cache):
        mock_cache.set = AsyncMock()
        # Fix: Add required Pydantic fields (timestamp, flows, rank)
        envelope = {
            "payload": {
                "timestamp": datetime.now(UTC).isoformat(),
                "window_seconds": 60,
                "talkers": [
                    {"ip": "1.1.1.1", "bytes": 100, "flows": 10, "rank": 1},
                ],
            },
        }
        await flow_service.process_top_talkers(envelope)
        mock_cache.set.assert_called_once()


# =============================================================================
# TRAFFIC AGGREGATION & ENRICHMENT
# =============================================================================
class TestAnalyticsTrafficAgg:
    @pytest.mark.asyncio
    async def test_aggregate_hourly_logic(self):
        mock_session = AsyncMock()
        now = datetime.now(UTC)
        start = now - timedelta(hours=1)
        end = now

        with (
            patch.object(
                aggregation_service,
                "_aggregate_bandwidth_by_user",
                new_callable=AsyncMock,
            ) as m1,
            patch.object(
                aggregation_service,
                "_count_sessions",
                new_callable=AsyncMock,
            ) as m2,
            patch.object(
                aggregation_service,
                "_count_unique_users",
                new_callable=AsyncMock,
            ) as m3,
            patch.object(
                aggregation_service,
                "_get_top_talkers",
                new_callable=AsyncMock,
            ) as m4,
        ):
            m1.return_value = [{"username": "u1", "total_bytes": 5000}]
            m2.return_value = 10
            m3.return_value = 3
            m4.return_value = []
            # Fix: Pass required start/end arguments
            res = await aggregation_service.aggregate_hourly(
                mock_session,
                start=start,
                end=end,
            )
            assert res["session_count"] == 10
            assert res["total_bandwidth"] == 5000
