import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_anomaly_summary(auth_async_client: AsyncClient) -> None:
    """Test getting anomaly summary"""
    response = await auth_async_client.get("/api/v1/analytics/anomaly/summary")
    assert response.status_code == 200
    data = response.json()
    assert "total" in data["data"]
    assert "traffic_anomalies" in data["data"]
    assert "device_anomalies" in data["data"]


@pytest.mark.asyncio
async def test_anomaly_list(auth_async_client: AsyncClient) -> None:
    """Test listing traffic anomalies"""
    response = await auth_async_client.get(
        "/api/v1/analytics/anomaly/list?window_days=7"
    )
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
