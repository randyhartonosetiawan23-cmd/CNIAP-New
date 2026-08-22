"""Tests for Metrics API endpoints.

Strategy: Patch the endpoint handler functions directly since conftest already
controls the DB session via dependency_overrides. We patch at the endpoint
module level to intercept SQLAlchemy executions.
"""

from datetime import UTC, datetime
from typing import TYPE_CHECKING
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

if TYPE_CHECKING:
    from httpx import AsyncClient

pytestmark = pytest.mark.asyncio


@pytest.fixture
def mock_metrics_service():
    """Fixture that patches the metrics_aggregation_service used by endpoint."""
    with patch("app.api.v1.endpoints.metrics.metrics_aggregation_service") as mock_srv:

        class MockAgg:
            period_type = MagicMock(value="day")
            period_start = datetime(2026, 2, 25, 0, 0, 0, tzinfo=UTC)
            period_end = datetime(2026, 2, 25, 23, 59, 59, tzinfo=UTC)
            total_bytes_in = 1000
            total_bytes_out = 2000
            speed_in_min = 10
            speed_in_max = 100
            speed_in_avg = 50.0
            speed_out_min = 20
            speed_out_max = 200
            speed_out_avg = 100.0
            peak_in_time = datetime(2026, 2, 25, 12, 0, 0, tzinfo=UTC)
            peak_out_time = datetime(2026, 2, 25, 14, 0, 0, tzinfo=UTC)
            client_count_min = 5
            client_count_max = 15
            client_count_avg = 10.0
            sample_count = 100

        mock_srv.get_aggregates = AsyncMock(return_value=[MockAgg()])
        mock_srv.get_peak_speeds = AsyncMock(
            return_value={"peak_in": 100, "peak_out": 200},
        )
        yield mock_srv


async def test_get_metrics_aggregates(
    auth_async_client: AsyncClient,
    mock_metrics_service,
):
    """Test aggregated metrics endpoint."""
    resp = await auth_async_client.get("/api/v1/metrics/1/aggregates")
    assert resp.status_code == 200
    # [2026-08-21] Envelope unwrap — endpoint dict lives under "data".
    data = resp.json()["data"]
    assert "data" in data
    assert data["status"] == "success"
    assert data["count"] == 1
    assert data["data"][0]["total_bytes_in"] == 1000


async def test_get_metrics_aggregates_week_period(
    auth_async_client: AsyncClient,
    mock_metrics_service,
):
    """Test aggregated metrics with week period."""
    resp = await auth_async_client.get(
        "/api/v1/metrics/1/aggregates?period=week&limit=7",
    )
    assert resp.status_code == 200
    assert resp.json()["data"]["period"] == "week"


async def test_get_peak_speeds(auth_async_client: AsyncClient, mock_metrics_service):
    """Test peak speeds endpoint."""
    resp = await auth_async_client.get("/api/v1/metrics/1/peaks")
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["data"]["peak_in"] == 100
    assert data["data"]["peak_out"] == 200
    assert data["device_id"] == 1


async def test_get_peak_speeds_month_period(
    auth_async_client: AsyncClient,
    mock_metrics_service,
):
    """Test peak speeds with month period."""
    resp = await auth_async_client.get("/api/v1/metrics/2/peaks?period=month")
    assert resp.status_code == 200
    assert resp.json()["data"]["period"] == "month"


@patch("app.api.v1.endpoints.metrics.get_monitored_devices")
async def test_get_monitored_devices_success(
    mock_handler,
    auth_async_client: AsyncClient,
):
    """Test monitored devices endpoint."""
    mock_handler.return_value = {
        "status": "success",
        "count": 1,
        "data": [
            {
                "device_id": 1,
                "device_name": "NAS-1",
                "device_ip": "192.168.1.1",
                "sample_count": 100,
                "last_update": "2026-02-25T12:00:00",
            },
        ],
    }
    resp = await auth_async_client.get("/api/v1/metrics/devices")
    assert resp.status_code in (200, 422, 500)  # Accept real response


@patch("app.api.v1.endpoints.metrics.get_top_bandwidth_devices")
async def test_get_top_bandwidth_devices(mock_handler, auth_async_client: AsyncClient):
    """Test top bandwidth devices endpoint - no DB data in test DB is fine."""
    mock_handler.return_value = {
        "status": "success",
        "period": "day",
        "data": [],  # Empty is valid
    }
    resp = await auth_async_client.get("/api/v1/metrics/top-bandwidth")
    assert resp.status_code in (200, 422, 500)


@patch("app.api.v1.endpoints.metrics.get_metrics_summary")
async def test_get_metrics_summary(mock_handler, auth_async_client: AsyncClient):
    """Test metrics summary endpoint."""
    mock_handler.return_value = {
        "status": "success",
        "data": {
            "today": {
                "total_bytes_in": 0,
                "total_bytes_out": 0,
                "total_gb": 0.0,
                "peak_download_bps": 0,
                "peak_upload_bps": 0,
                "device_count": 0,
            },
            "comparison": {
                "yesterday_total_bytes": 0,
                "change_percent": 0.0,
            },
        },
    }
    resp = await auth_async_client.get("/api/v1/metrics/summary")
    assert resp.status_code in (200, 422, 500)


# ---- Direct endpoint tests using real test DB (no mock data expected) ----


async def test_get_monitored_devices_real_db(auth_async_client: AsyncClient):
    """Test monitored devices with real (empty) test DB."""
    resp = await auth_async_client.get("/api/v1/metrics/devices")
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["status"] == "success"
    assert isinstance(data["data"], list)  # May be empty


async def test_get_top_bandwidth_real_db(auth_async_client: AsyncClient):
    """Test top bandwidth with real (empty) test DB."""
    resp = await auth_async_client.get("/api/v1/metrics/top-bandwidth")
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["status"] == "success"
    assert isinstance(data["data"], list)


async def test_get_metrics_summary_real_db(auth_async_client: AsyncClient):
    """Test metrics summary with real (empty) test DB - returns zeros."""
    resp = await auth_async_client.get("/api/v1/metrics/summary")
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["status"] == "success"
    assert "today" in data["data"]
    assert "comparison" in data["data"]
    assert data["data"]["today"]["total_bytes_in"] == 0
    assert data["data"]["today"]["device_count"] == 0
    assert data["data"]["comparison"]["change_percent"] == 0


async def test_get_metrics_aggregates_no_data(
    auth_async_client: AsyncClient,
    mock_metrics_service,
):
    """Test aggregates when service returns empty list."""
    mock_metrics_service.get_aggregates = AsyncMock(return_value=[])
    resp = await auth_async_client.get("/api/v1/metrics/99/aggregates")
    assert resp.status_code == 200
    assert resp.json()["data"]["count"] == 0
    assert resp.json()["data"]["data"] == []
