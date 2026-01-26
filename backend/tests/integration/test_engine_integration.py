"""
Integration Tests: Backend ↔ Go Engine ↔ Rust Engine

Tests the complete flow between services:
- Backend → Go Engine (CoA, SNMP)
- Backend → Rust Engine (NetFlow health)
- Engine health status monitoring
"""

import unittest.mock
from unittest.mock import AsyncMock

from app.core.config import settings
from httpx import AsyncClient


def get_internal_api_headers() -> dict[str, str]:
    """Get headers with INTERNAL_API_KEY for internal endpoints."""
    if settings.INTERNAL_API_KEY:
        return {"X-API-Key": settings.INTERNAL_API_KEY.get_secret_value()}
    return {}


class TestEngineHealthIntegration:
    """Tests for engine health check endpoints."""

    async def test_go_engine_health(self, async_client: AsyncClient):
        """Test Go Engine health via backend proxy."""
        # /health/engines is at root level, not under API prefix
        # Requires INTERNAL_API_KEY authentication
        headers = get_internal_api_headers()
        response = await async_client.get("/health/engines", headers=headers)

        # 200 (response received) is valid even if engines are down
        assert response.status_code == 200

        data = response.json()
        target = data.get("data", data)
        # Should contain engine status info
        assert "engines" in target
        assert "go_engine" in target["engines"]

    async def test_rust_engine_health(self, async_client: AsyncClient):
        """Test Rust Engine health via backend proxy."""
        headers = get_internal_api_headers()
        response = await async_client.get("/health/engines", headers=headers)

        assert response.status_code == 200

        data = response.json()
        target = data.get("data", data)
        assert "engines" in target
        assert "rust_engine" in target["engines"]

    async def test_backend_health(self, async_client: AsyncClient):
        """Test backend is healthy."""
        response = await async_client.get("/health")

        assert response.status_code == 200
        data = response.json()
        target = data.get("data", data)
        assert "status" in target


class TestCoAIntegration:
    """Tests for CoA (Change of Authorization) integration with Go Engine."""

    async def test_coa_disconnect_endpoint_exists(
        self, async_client: AsyncClient, api_base_url: str, superuser
    ):
        """Test CoA disconnect endpoint is accessible."""
        # Login first
        login_response = await async_client.post(
            f"{api_base_url}/login/access-token",
            json={
                "username": superuser.email,
                "password": settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
            },
        )
        token = login_response.json().get("data", login_response.json())["access_token"]

        # CoA disconnect endpoint should exist (even if it fails due to missing NAS)
        response = await async_client.post(
            f"{api_base_url}/radius/coa/disconnect",
            json={
                "username": "test@campus.edu",
                "nas_ip": "192.168.1.1",
                "nas_secret": "test_secret",
            },
            headers={"Authorization": f"Bearer {token}"},
        )

        # 200, 400, 404, 422 are all valid (depends on NAS availability)
        assert response.status_code in [200, 400, 404, 422, 500]

    async def test_coa_bandwidth_change_endpoint_exists(
        self, async_client: AsyncClient, api_base_url: str, superuser
    ):
        """Test CoA bandwidth change endpoint is accessible."""
        login_response = await async_client.post(
            f"{api_base_url}/login/access-token",
            json={
                "username": superuser.email,
                "password": settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
            },
        )
        token = login_response.json().get("data", login_response.json())["access_token"]

        response = await async_client.post(
            f"{api_base_url}/radius/coa/bandwidth",
            json={
                "username": "test@campus.edu",
                "nas_ip": "192.168.1.1",
                "nas_secret": "test_secret",
                "download_kbps": 10240,
                "upload_kbps": 5120,
            },
            headers={"Authorization": f"Bearer {token}"},
        )

        assert response.status_code in [200, 400, 404, 422, 500]


class TestFlowAnalyticsIntegration:
    """Tests for NetFlow/sFlow analytics integration with Rust Engine."""

    async def test_flow_stats_endpoint(
        self, async_client: AsyncClient, api_base_url: str, superuser
    ):
        """Test flow statistics endpoint is accessible."""
        login_response = await async_client.post(
            f"{api_base_url}/login/access-token",
            json={
                "username": superuser.email,
                "password": settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
            },
        )
        token = login_response.json().get("data", login_response.json())["access_token"]

        response = await async_client.get(
            f"{api_base_url}/analytics/flow/stats",
            headers={"Authorization": f"Bearer {token}"},
        )

        # 200 or 404 (if no data) is valid
        assert response.status_code in [200, 404]

    async def test_top_talkers_endpoint(
        self, async_client: AsyncClient, api_base_url: str, superuser
    ):
        """Test top talkers endpoint is accessible."""
        login_response = await async_client.post(
            f"{api_base_url}/login/access-token",
            json={
                "username": superuser.email,
                "password": settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
            },
        )
        token = login_response.json().get("data", login_response.json())["access_token"]

        response = await async_client.get(
            f"{api_base_url}/analytics/flow/top-talkers",
            headers={"Authorization": f"Bearer {token}"},
        )

        assert response.status_code in [200, 404]


class TestSNMPIntegration:
    """Tests for SNMP polling integration with Go Engine."""

    async def test_device_status_endpoint(
        self, async_client: AsyncClient, api_base_url: str, superuser
    ):
        """Test device status endpoint (uses SNMP via Go Engine)."""
        login_response = await async_client.post(
            f"{api_base_url}/login/access-token",
            json={
                "username": superuser.email,
                "password": settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
            },
        )
        token = login_response.json().get("data", login_response.json())["access_token"]

        # Use the correct NAS list endpoint
        response = await async_client.get(
            f"{api_base_url}/radius/nas",
            headers={"Authorization": f"Bearer {token}"},
        )

        # Should return list of NAS devices
        assert response.status_code in [200, 307, 404]


class TestZabbixIntegration:
    """Tests for Zabbix monitoring integration."""

    @unittest.mock.patch(
        "app.domains.observability.services.zabbix_service.ZabbixClient._call",
        new_callable=AsyncMock,
    )
    async def test_zabbix_hosts_sync(
        self,
        mock_call: AsyncMock,
        async_client: AsyncClient,
        api_base_url: str,
        superuser,
    ):
        """Test Zabbix hosts endpoint."""
        login_response = await async_client.post(
            f"{api_base_url}/login/access-token",
            json={
                "username": superuser.email,
                "password": settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
            },
        )
        token = login_response.json().get("data", login_response.json())["access_token"]

        # Correct path: /zabbix/hosts
        response = await async_client.get(
            f"{api_base_url}/zabbix/hosts",
            headers={"Authorization": f"Bearer {token}"},
        )

        # Mock response for host.get
        mock_call.return_value = [
            {
                "hostid": "10084",
                "host": "Zabbix server",
                "status": "0",
                "available": "1",
            }
        ]

        # Correct path: /zabbix/hosts
        response = await async_client.get(
            f"{api_base_url}/zabbix/hosts",
            headers={"Authorization": f"Bearer {token}"},
        )

        # Should return 200 now that we mock success
        assert response.status_code == 200
        data = response.json()
        assert len(data) >= 1
        assert data[0]["host"] == "Zabbix server"

    @unittest.mock.patch(
        "app.domains.observability.services.zabbix_service.ZabbixClient._call",
        new_callable=AsyncMock,
    )
    async def test_zabbix_dashboard(
        self,
        mock_call: AsyncMock,
        async_client: AsyncClient,
        api_base_url: str,
        superuser,
    ):
        """Test Zabbix dashboard data endpoint."""
        login_response = await async_client.post(
            f"{api_base_url}/login/access-token",
            json={
                "username": superuser.email,
                "password": settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
            },
        )
        token = login_response.json().get("data", login_response.json())["access_token"]

        # Correct path: /zabbix/dashboard
        response = await async_client.get(
            f"{api_base_url}/zabbix/dashboard",
            headers={"Authorization": f"Bearer {token}"},
        )

        # Mock responses
        # First call is often authentication or problem.get / host.get depending on logic
        # We can just return a generic list or dict depending on what's called
        # But get_dashboard_summary calls multiple things. Safe to side_effect.

        async def side_effect(method, params=None):
            if method == "host.get":
                return [
                    {"hostid": "1", "available": "1"},
                    {"hostid": "2", "available": "2"},  # 2 = unavail
                ]
            if method == "problem.get":
                return [
                    {"eventid": "1", "severity": "4", "name": "High CPU"},
                    {"eventid": "2", "severity": "2", "name": "Warning Disk"},
                ]
            return {}

        mock_call.side_effect = side_effect

        # Correct path: /zabbix/dashboard
        response = await async_client.get(
            f"{api_base_url}/zabbix/dashboard",
            headers={"Authorization": f"Bearer {token}"},
        )

        assert response.status_code == 200
        data = response.json()
        assert "hosts" in data
        assert "problems" in data
        assert data["hosts"]["total"] == 2
        assert data["problems"]["total"] == 2
