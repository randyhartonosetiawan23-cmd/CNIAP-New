from typing import TYPE_CHECKING

import pytest

if TYPE_CHECKING:
    from httpx import AsyncClient


@pytest.mark.asyncio
async def test_public_telemetry(async_client: AsyncClient):
    response = await async_client.get("/api/v1/public/telemetry")
    assert response.status_code == 200
    data = response.json()["data"]
    assert "active_assets" in data
    assert "core_uplink" in data
    assert "geo_routing" in data
    assert "threat_defense" in data
    assert data["core_uplink"] == "10.0 Gbps"
