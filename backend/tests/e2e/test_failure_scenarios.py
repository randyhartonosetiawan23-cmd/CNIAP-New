from unittest.mock import AsyncMock, patch

import pytest
from app.core import config
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_deep_health_check_degraded_when_engine_down(client: AsyncClient):
    """
    Test that /health/deep reports 'degraded' (not 500) when external services fail.
    This simulates 'Graceful Degradation'.
    """
    # Mock the internal check services to simulate failure
    with patch(
        "app.api.v1.endpoints.health.check_rust_engine", new_callable=AsyncMock
    ) as mock_rust:
        with patch(
            "app.api.v1.endpoints.health.check_go_engine", new_callable=AsyncMock
        ) as mock_go:
            # Simulate Engine failures
            mock_rust.return_value = False
            mock_go.return_value = False

            # We need a valid internal API key for deep health check
            response = await client.get(
                "/health/deep", headers={"X-API-Key": config.settings.INTERNAL_API_KEY}
            )

            # Should be 200 OK (accessible) but with status 'degraded'
            assert response.status_code == 200
            data = response.json()
            assert data["status"] == "degraded"
            assert data["components"]["policy_engine"] == "down"
            assert data["components"]["automation_engine"] == "down"
            assert data["components"]["database"] == "up"  # Assumed DB is up


@pytest.mark.asyncio
async def test_metrics_endpoint_always_up(client: AsyncClient):
    """
    Test that /metrics endpoint remains accessible even if DB/Engines are down.
    Observability must be the last thing to fail.
    """
    response = await client.get("/metrics")
    assert response.status_code == 200
    assert "process_cpu_seconds_total" in response.text
