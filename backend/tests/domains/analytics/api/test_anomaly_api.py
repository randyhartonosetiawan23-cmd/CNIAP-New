from typing import TYPE_CHECKING

import pytest

if TYPE_CHECKING:
    from httpx import AsyncClient


@pytest.mark.asyncio
async def test_anomaly_summary(auth_async_client: AsyncClient) -> None:
    """Test getting anomaly summary"""
    response = await auth_async_client.get("/api/v1/analytics/anomaly/summary")
    assert response.status_code == 200
    data = response.json()

    # Handle both enveloped and non-enveloped responses
    target = data.get("data", data)

    assert "total" in target
    assert "traffic_anomalies" in target
    assert "device_anomalies" in target


@pytest.mark.asyncio
async def test_anomaly_list(auth_async_client: AsyncClient) -> None:
    """Test listing traffic anomalies"""
    response = await auth_async_client.get(
        "/api/v1/analytics/anomaly/list?window_days=7",
    )
    assert response.status_code == 200
    data = response.json().get("data", response.json())
    assert isinstance(data, list)
