import pytest


@pytest.mark.asyncio
async def test_radius_stats_endpoint(auth_async_client, api_base_url):
    resp = await auth_async_client.get(f"{api_base_url}/radius/stats")
    assert resp.status_code == 200
    data = resp.json()
    assert {"total_users", "active_sessions", "total_bandwidth_today"}.issubset(
        data.keys()
    )
    # Values should be non-negative integers
    assert all(isinstance(data[k], int) for k in data)
    assert all(v >= 0 for v in data.values())
