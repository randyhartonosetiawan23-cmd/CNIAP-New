# [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add regression coverage for flow-stat cache lifetime versus publish cadence.
# REASON  : The Rust runtime publishes aggregated flow statistics on a five-minute
#           window while the backend cache previously expired after one minute.
# IMPACT  : Flow analytics cache freshness regression coverage only.
# REF     : CNIAP-FLOW-CACHE-FRESHNESS-2026-08-29

from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, patch

import pytest
from app.domains.analytics.services.aggregation_service import aggregation_service
from app.domains.analytics.services.flow_service import (
    _merge_top_talker_snapshots,
    flow_service,
)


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
        mock_cache.get = AsyncMock(return_value=None)
        # [2026-08-29] Top-talker packets are part of the Rust aggregate contract.
        envelope = {
            "payload": {
                "timestamp": datetime.now(UTC).isoformat(),
                "window_seconds": 900,
                "collector": "netflow",
                "total_unique_ips": 1,
                "talkers": [
                    {
                        "ip": "1.1.1.1",
                        "bytes": 100,
                        "packets": 20,
                        "flows": 10,
                        "rank": 1,
                    },
                ],
            },
        }
        await flow_service.process_top_talkers(envelope)
        assert mock_cache.set.call_count == 2
        assert all(call.kwargs["ttl"] >= 960 for call in mock_cache.set.call_args_list)
        cached = mock_cache.set.call_args_list[-1].args[1]
        assert cached["talkers"][0]["packets"] == 20
        assert cached["total_unique_ips"] == 1

    def test_merge_top_talker_snapshots_across_collectors(self):
        merged = _merge_top_talker_snapshots(
            [
                {
                    "timestamp": "2026-08-29T01:00:00+00:00",
                    "window_seconds": 300,
                    "talkers": [
                        {
                            "ip": "192.0.2.10",
                            "bytes": 100,
                            "packets": 10,
                            "flows": 1,
                            "rank": 1,
                        },
                    ],
                },
                {
                    "timestamp": "2026-08-29T01:00:00+00:00",
                    "window_seconds": 300,
                    "talkers": [
                        {
                            "ip": "192.0.2.10",
                            "bytes": 200,
                            "packets": 20,
                            "flows": 2,
                            "rank": 1,
                        },
                        {
                            "ip": "198.51.100.20",
                            "bytes": 150,
                            "packets": 15,
                            "flows": 3,
                            "rank": 2,
                        },
                    ],
                },
            ],
        )

        assert merged["total_unique_ips"] == 2
        assert merged["window_seconds"] == 300
        assert merged["talkers"] == [
            {
                "ip": "192.0.2.10",
                "bytes": 300,
                "packets": 30,
                "flows": 3,
                "rank": 1,
            },
            {
                "ip": "198.51.100.20",
                "bytes": 150,
                "packets": 15,
                "flows": 3,
                "rank": 2,
            },
        ]

    @pytest.mark.asyncio
    @patch("app.domains.analytics.services.flow_service.cache")
    async def test_get_top_talkers_merges_source_snapshots(self, mock_cache):
        snapshots = {
            "flow:toptalkers:netflow:latest": {
                "timestamp": "2026-08-29T01:00:00+00:00",
                "window_seconds": 300,
                "talkers": [
                    {
                        "ip": "192.0.2.10",
                        "bytes": 100,
                        "packets": 10,
                        "flows": 1,
                        "rank": 1,
                    },
                ],
            },
            "flow:toptalkers:sflow:latest": {
                "timestamp": "2026-08-29T01:00:01+00:00",
                "window_seconds": 300,
                "talkers": [
                    {
                        "ip": "198.51.100.20",
                        "bytes": 200,
                        "packets": 20,
                        "flows": 2,
                        "rank": 1,
                    },
                ],
            },
        }

        async def get_snapshot(key):
            return snapshots.get(key)

        mock_cache.get = AsyncMock(side_effect=get_snapshot)

        result = await flow_service.get_top_talkers()

        assert result["total_unique_ips"] == 2
        assert [talker["ip"] for talker in result["talkers"]] == [
            "198.51.100.20",
            "192.0.2.10",
        ]
        assert mock_cache.get.await_count == 4

    @pytest.mark.asyncio
    @patch("app.domains.analytics.services.flow_service.cache")
    async def test_get_top_talkers_falls_back_to_legacy_global_snapshot(
        self,
        mock_cache,
    ):
        legacy_snapshot = {
            "timestamp": "2026-08-29T01:00:00+00:00",
            "window_seconds": 300,
            "talkers": [],
            "total_unique_ips": 0,
            "last_updated": "2026-08-29T01:00:00+00:00",
        }
        mock_cache.get = AsyncMock(
            side_effect=[None, None, None, None, legacy_snapshot],
        )

        result = await flow_service.get_top_talkers()

        assert result == legacy_snapshot
        assert mock_cache.get.await_count == 5

    @pytest.mark.asyncio
    @patch("app.domains.analytics.services.flow_service.cache")
    async def test_process_flow_stats_cache_outlives_five_minute_publish_window(
        self,
        mock_cache,
    ):
        mock_cache.set = AsyncMock()
        envelope = {
            "payload": {
                "timestamp": datetime.now(UTC).isoformat(),
                "flows_per_second": 100.5,
                "bytes_per_second": 50000.25,
                "active_exporters": 2,
                "dropped_packets": 0,
            },
        }

        await flow_service.process_flow_stats(envelope)

        assert mock_cache.set.call_args.kwargs["ttl"] > 300
        assert mock_cache.set.call_args.args[1]["flows_per_second"] == 100.5
        assert mock_cache.set.call_args.args[1]["bytes_per_second"] == 50000.25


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
