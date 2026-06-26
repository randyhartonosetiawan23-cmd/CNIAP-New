from unittest.mock import AsyncMock, patch

import pytest


@pytest.mark.asyncio
async def test_radius_stats_endpoint(auth_async_client, api_base_url):
    # Mock Redis cache to prevent connection attempts/hangs
    with patch("app.core.cache.cache.redis", new=AsyncMock()) as mock_redis:
        mock_redis.get.return_value = None  # Simulate cache miss

        # [2026-05-19] engineer@sistem.id
        # CHANGE  : Updated patch target path for radius_service
        # REASON  : Patch must be applied where the object is imported (in router), not where defined
        # IMPACT  : RADIUS stats unit test execution
        # REF     : none
        # Also ensure service returns valid data if DB is empty
        with patch(
            "app.domains.radius.router.radius_service.get_radius_stats",
            new_callable=AsyncMock,
        ) as mock_service:
            mock_service.return_value = {
                "total_users": 10,
                "active_sessions": 5,
                "total_bandwidth_today": 123456,
            }

            resp = await auth_async_client.get(f"{api_base_url}/radius/stats")
            assert resp.status_code == 200
            payload = resp.json()
            data = payload.get("data", payload)
            assert {"total_users", "active_sessions", "total_bandwidth_today"}.issubset(
                data.keys(),
            )
            # Values should be non-negative integers
            for key in ("total_users", "active_sessions", "total_bandwidth_today"):
                assert isinstance(data[key], int)
                assert data[key] >= 0
