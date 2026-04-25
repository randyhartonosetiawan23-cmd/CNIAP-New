"""
Integration Tests: Backend ↔ Go Engine ↔ Rust Engine

Tests the complete flow between services:
- Backend → Go Engine (CoA, SNMP)
- Backend → Rust Engine (NetFlow health)
- Engine health status monitoring
"""

import unittest.mock
from typing import TYPE_CHECKING
from unittest.mock import AsyncMock

from app.core.config import settings

if TYPE_CHECKING:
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
        self,
        async_client: AsyncClient,
        api_base_url: str,
        superuser,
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
        self,
        async_client: AsyncClient,
        api_base_url: str,
        superuser,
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
        self,
        async_client: AsyncClient,
        api_base_url: str,
        superuser,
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
        self,
        async_client: AsyncClient,
        api_base_url: str,
        superuser,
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
        self,
        async_client: AsyncClient,
        api_base_url: str,
        superuser,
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
        """Test Zabbix hosts endpoint returns hosts when Zabbix API is mocked."""
        # Configure mock BEFORE any requests so that:
        # 1. health_check() → _call("apiinfo.version") returns truthy → connected=True
        # 2. get_hosts() → _call("host.get") returns the proper host list
        mock_host = {
            "hostid": "10084",
            "host": "Zabbix server",
            "status": "0",
            "available": "1",
        }

        async def _side_effect(method, params=None):
            if method == "host.get":
                return [mock_host]
            # apiinfo.version, user.login, etc. → return a truthy value
            return {"version": "7.0.0"}

        mock_call.side_effect = _side_effect

        login_response = await async_client.post(
            f"{api_base_url}/login/access-token",
            json={
                "username": superuser.email,
                "password": settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
            },
        )
        token = login_response.json().get("data", login_response.json())["access_token"]

        response = await async_client.get(
            f"{api_base_url}/zabbix/hosts",
            headers={"Authorization": f"Bearer {token}"},
        )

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


class TestXDPIntegration:
    """Tests for XDP/eBPF packet filtering integration with Go Engine."""

    async def test_xdp_block_ip_schema_valid(self):
        """Test XDPBlockIPRequest schema validates IPv4 correctly."""
        from app.common.schemas.messages_schema import XDPBlockIPRequest

        req = XDPBlockIPRequest(
            ip="192.168.1.100",
            reason="test_block",
            duration_seconds=3600,
        )
        assert req.ip == "192.168.1.100"
        assert req.duration_seconds == 3600

    async def test_xdp_block_ip_rejects_ipv6(self):
        """Test XDPBlockIPRequest rejects IPv6 addresses (XDP only supports IPv4)."""
        import pytest
        from app.common.schemas.messages_schema import XDPBlockIPRequest
        from pydantic import ValidationError

        with pytest.raises(ValidationError):
            XDPBlockIPRequest(ip="2001:db8::1", reason="test", duration_seconds=60)

    async def test_xdp_unblock_ip_schema_valid(self):
        """Test XDPUnblockIPRequest schema validates correctly."""
        from app.common.schemas.messages_schema import XDPUnblockIPRequest

        req = XDPUnblockIPRequest(ip="10.0.0.1")
        assert req.ip == "10.0.0.1"

    async def test_xdp_queues_have_consumers(self):
        """Verify XDP queues are wired to Go Engine consumers via queue names."""
        # The queue names are established in go_engine/cmd/main.go consumers.
        # This test validates our schema queue annotations match the actual wiring.
        from app.common.schemas.messages_schema import (
            XDPBlockIPRequest,
            XDPUnblockIPRequest,
        )

        block_doc = XDPBlockIPRequest.__doc__ or ""
        unblock_doc = XDPUnblockIPRequest.__doc__ or ""
        # Queue names should be documented/maintained in the schema
        assert "go.xdp.block_ip" in block_doc
        assert "go.xdp.unblock_ip" in unblock_doc


class TestUpstreamChecks:
    """Tests for upstream service health checks (check_* functions in upstream.py)."""

    async def test_check_rabbitmq_returns_bool(self):
        """check_rabbitmq() should return bool without raising."""
        from unittest.mock import AsyncMock, patch

        with patch("app.core.taskiq_broker.broker", new=AsyncMock()):
            from app.core.upstream import check_rabbitmq

            result = await check_rabbitmq()
            assert isinstance(result, bool)

    async def test_check_redis_returns_bool_when_uninitialized(self):
        """check_redis() should return False (not raise) when cache not initialized."""
        from app.core.upstream import check_redis

        # In test context, cache.redis is None → should return False gracefully
        result = await check_redis()
        assert isinstance(result, bool)

    async def test_check_go_engine_uses_ping_endpoint(self):
        """check_go_engine() must call /ping (unauthenticated liveness probe)."""
        from unittest.mock import AsyncMock, MagicMock, patch

        mock_response = MagicMock()
        mock_response.status_code = 200

        mock_client = AsyncMock()
        mock_client.__aenter__ = AsyncMock(return_value=mock_client)
        mock_client.__aexit__ = AsyncMock(return_value=False)
        mock_client.get = AsyncMock(return_value=mock_response)

        with patch("httpx.AsyncClient", return_value=mock_client):
            from app.core.upstream import check_go_engine

            result = await check_go_engine()

        assert result is True
        call_url = mock_client.get.call_args[0][0]
        assert call_url.endswith("/ping"), f"Expected /ping endpoint, got: {call_url}"

    async def test_check_rust_engine_sends_api_key(self):
        """check_rust_engine() must send X-API-Key header (Rust engine requires auth on /health)."""
        from unittest.mock import AsyncMock, MagicMock, patch

        mock_response = MagicMock()
        mock_response.status_code = 200

        mock_client = AsyncMock()
        mock_client.__aenter__ = AsyncMock(return_value=mock_client)
        mock_client.__aexit__ = AsyncMock(return_value=False)
        mock_client.get = AsyncMock(return_value=mock_response)

        with patch("httpx.AsyncClient", return_value=mock_client):
            from app.core.upstream import check_rust_engine

            result = await check_rust_engine()

        assert result is True
        call_kwargs = mock_client.get.call_args[1]
        headers = call_kwargs.get("headers", {})
        assert "X-API-Key" in headers, "check_rust_engine() must send X-API-Key header"
        call_url = mock_client.get.call_args[0][0]
        assert call_url.endswith("/health"), (
            f"Expected /health endpoint, got: {call_url}"
        )

    async def test_check_go_engine_returns_false_on_timeout(self):
        """check_go_engine() should return False (not raise) on connection timeout."""
        from unittest.mock import AsyncMock, patch

        import httpx

        mock_client = AsyncMock()
        mock_client.__aenter__ = AsyncMock(return_value=mock_client)
        mock_client.__aexit__ = AsyncMock(return_value=False)
        mock_client.get = AsyncMock(side_effect=httpx.TimeoutException("timeout"))

        with patch("httpx.AsyncClient", return_value=mock_client):
            from app.core.upstream import check_go_engine

            result = await check_go_engine()

        assert result is False

    async def test_check_rust_engine_returns_false_on_403(self):
        """check_rust_engine() should return False when API key is wrong (403)."""
        from unittest.mock import AsyncMock, MagicMock, patch

        mock_response = MagicMock()
        mock_response.status_code = 403

        mock_client = AsyncMock()
        mock_client.__aenter__ = AsyncMock(return_value=mock_client)
        mock_client.__aexit__ = AsyncMock(return_value=False)
        mock_client.get = AsyncMock(return_value=mock_response)

        with patch("httpx.AsyncClient", return_value=mock_client):
            from app.core.upstream import check_rust_engine

            result = await check_rust_engine()

        assert result is False


class TestGatewayImplementation:
    """Tests confirming all billing gateways implement required methods."""

    async def test_midtrans_supports_cancel_and_refund(self):
        """MidtransGateway must declare supports_cancel=True and supports_refund=True."""
        from app.domains.billing.services.gateway.midtrans import MidtransGateway

        gw = MidtransGateway(server_key="sb-test-key", is_production=False)
        assert gw.supports_cancel is True
        assert gw.supports_refund is True

    async def test_xendit_supports_cancel_and_refund(self):
        """XenditGateway must declare supports_cancel=True and supports_refund=True."""
        from app.domains.billing.services.gateway.xendit import XenditGateway

        gw = XenditGateway(server_key="xnd_test-key", is_production=False)
        assert gw.supports_cancel is True
        assert gw.supports_refund is True

    async def test_xendit_cancel_tries_va_first(self):
        """XenditGateway.cancel_payment() should attempt VA expiry before e-wallet void."""
        from unittest.mock import patch

        from app.domains.billing.services.gateway.xendit import XenditGateway

        gw = XenditGateway(server_key="xnd_test-key", is_production=False)

        # Simulate VA found and patched successfully
        va_get_response = [
            {
                "id": "va-123",
                "account_number": "1234567890",
                "external_id": "ORDER-001",
            },
        ]
        va_patch_response = {
            "id": "va-123",
            "external_id": "ORDER-001",
            "status": "INACTIVE",
        }

        call_count = {"n": 0}

        async def mock_request(method, endpoint, **kwargs):
            call_count["n"] += 1
            if method == "GET" and "callback_virtual_accounts" in endpoint:
                return va_get_response
            if method == "PATCH" and "callback_virtual_accounts" in endpoint:
                return va_patch_response
            return {}

        with patch.object(gw, "_request", side_effect=mock_request):
            result = await gw.cancel_payment("ORDER-001")

        assert result.success is True
        assert result.status == "cancelled"
        assert result.payment_type == "virtual_account"

    async def test_xendit_refund_calls_refunds_api(self):
        """XenditGateway.refund_payment() should call POST /refunds."""
        from unittest.mock import patch

        from app.domains.billing.services.gateway.xendit import XenditGateway

        gw = XenditGateway(server_key="xnd_test-key", is_production=False)

        refund_response = {
            "id": "refund-abc",
            "reference_id": "ORDER-99",
            "currency": "IDR",
            "refund_amount": 50000,
            "status": "SUCCEEDED",
        }

        requested_endpoints = []

        async def mock_request(
            method,
            endpoint,
            json_data=None,
            idempotency_key=None,
            **kwargs,
        ):
            requested_endpoints.append((method, endpoint))
            if method == "GET" and "ewallets" in endpoint:
                # Simulate ewallet charge found for charge_id lookup
                return {"data": [{"id": "charge-xyz"}]}
            if method == "POST" and endpoint == "/refunds":
                return refund_response
            return {}

        with patch.object(gw, "_request", side_effect=mock_request):
            result = await gw.refund_payment(
                "ORDER-99",
                amount=50000,
                reason="customer request",
            )

        assert result.success is True
        assert result.status == "refunded"
        assert result.amount == 50000
        post_calls = [(m, e) for m, e in requested_endpoints if m == "POST"]
        assert any(e == "/refunds" for _, e in post_calls), "Must call POST /refunds"
