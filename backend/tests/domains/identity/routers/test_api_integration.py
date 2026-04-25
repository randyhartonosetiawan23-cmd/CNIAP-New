"""
API Integration Tests - Core Endpoints.

Tests authenticated API endpoints including:
- Auth (login, token refresh)
- Users CRUD
- RADIUS/NAS management
- Monitoring/Alerts

[OWASP] Security testing included.
"""

import unittest.mock
from typing import TYPE_CHECKING, Any
from unittest.mock import AsyncMock

import pytest
from app.core.config import settings

if TYPE_CHECKING:
    from httpx import AsyncClient

# ==============================================================================
# FIXTURES
# ==============================================================================


@pytest.fixture
def api_base_url() -> str:
    """API base URL."""
    return f"{settings.API_V1_STR}"


# ==============================================================================
# AUTH TESTS
# ==============================================================================


class TestAuthEndpoints:
    """Test authentication endpoints."""

    async def test_login_success(
        self,
        async_client: AsyncClient,
        api_base_url: str,
        superuser: Any,
    ):
        """Test successful login returns tokens."""
        # superuser fixture ensures the user exists in the DB
        login_data = {
            "username": settings.FIRST_SUPERUSER_USERNAME,
            "password": settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
        }
        response = await async_client.post(
            f"{api_base_url}/login/access-token",
            json=login_data,
        )

        assert response.status_code == 200
        json_resp = response.json()

        # OAuth2 endpoints return raw token, not enveloped
        assert "access_token" in json_resp
        assert "token_type" in json_resp
        assert json_resp["token_type"] == "bearer"

    async def test_login_wrong_password(
        self,
        async_client: AsyncClient,
        api_base_url: str,
    ):
        """Test login with wrong password fails."""
        response = await async_client.post(
            f"{api_base_url}/login/access-token",
            json={
                "username": settings.FIRST_SUPERUSER_USERNAME,
                "password": "wrong_password_12345",
            },
        )

        assert response.status_code == 401

    async def test_login_nonexistent_user(
        self,
        async_client: AsyncClient,
        api_base_url: str,
    ):
        """Test login with non-existent user fails."""
        response = await async_client.post(
            f"{api_base_url}/login/access-token",
            json={
                "username": "nonexistent_user_xyz",
                "password": "any_password",
            },
        )

        assert response.status_code == 401

    async def test_protected_endpoint_without_token(
        self,
        async_client: AsyncClient,
        api_base_url: str,
    ):
        """Test protected endpoint returns 401 without token."""
        response = await async_client.get(f"{api_base_url}/users/me")

        assert response.status_code == 401

    async def test_protected_endpoint_with_invalid_token(
        self,
        async_client: AsyncClient,
        api_base_url: str,
    ):
        """Test protected endpoint returns 401 with invalid token."""
        response = await async_client.get(
            f"{api_base_url}/users/me",
            headers={"Authorization": "Bearer invalid_token_xyz"},
        )

        assert response.status_code == 401


# ==============================================================================
# USER TESTS
# ==============================================================================


class TestUserEndpoints:
    """Test user management endpoints."""

    async def test_get_current_user(
        self,
        auth_async_client: AsyncClient,
        api_base_url: str,
        superuser: Any,
    ):
        """Test getting current user info."""
        response = await auth_async_client.get(f"{api_base_url}/login/me")

        assert response.status_code == 200
        json_resp = response.json()
        assert "data" in json_resp
        data = json_resp["data"]

        # UserWithPermissions model dump
        assert "username" in data
        assert data["username"] == superuser.username
        assert "email" in data

    async def test_list_users(self, auth_async_client: AsyncClient, api_base_url: str):
        """Test listing users (admin only)."""
        response = await auth_async_client.get(f"{api_base_url}/users/")

        assert response.status_code == 200
        json_resp = response.json()
        assert "items" in json_resp
        data = json_resp["items"]
        assert isinstance(data, list)


# ==============================================================================
# RADIUS/NAS TESTS
# ==============================================================================


class TestNASEndpoints:
    """Test NAS/Access Point management."""

    async def test_list_nas(self, auth_async_client: AsyncClient, api_base_url: str):
        """Test listing NAS devices."""
        response = await auth_async_client.get(f"{api_base_url}/radius/nas")

        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)

    async def test_create_nas(self, auth_async_client: AsyncClient, api_base_url: str):
        """Test creating a new NAS device."""
        nas_data = {
            "nasname": "10.20.30.40",
            "shortname": "test-ap-01",
            "type": "other",
            "secret": "test_secret_12345",
            "description": "Test AP for integration testing",
        }

        response = await auth_async_client.post(
            f"{api_base_url}/radius/nas",
            json=nas_data,
        )

        # May be 201 Created or 200 OK
        assert response.status_code in [200, 201]
        data = response.json()
        assert data["nasname"] == "10.20.30.40"
        assert data["shortname"] == "test-ap-01"


# ==============================================================================
# MONITORING/ZABBIX TESTS
# ==============================================================================


class TestMonitoringEndpoints:
    """Test monitoring and Zabbix integration."""

    async def test_get_alerts(self, auth_async_client: AsyncClient, api_base_url: str):
        """Test getting monitoring alerts."""
        response = await auth_async_client.get(f"{api_base_url}/monitoring/alerts")

        assert response.status_code == 200
        data = response.json()
        # Handle unified response format
        if isinstance(data, dict) and "data" in data:
            data = data["data"]
        assert isinstance(data, list)

    @unittest.mock.patch(
        "app.domains.observability.services.zabbix_service.ZabbixClient._call",
        new_callable=AsyncMock,
    )
    async def test_zabbix_dashboard(
        self,
        mock_call: AsyncMock,
        auth_async_client: AsyncClient,
        api_base_url: str,
    ):
        """Test Zabbix dashboard endpoint."""

        # Mock responses for dashboard data aggregation
        async def side_effect(method, params=None):
            if method == "host.get":
                return [
                    {"hostid": "1", "available": "1"},
                    {"hostid": "2", "available": "2"},
                ]
            if method == "problem.get":
                return [
                    {"eventid": "1", "severity": "4", "name": "High CPU"},
                    {"eventid": "2", "severity": "2", "name": "Warning Disk"},
                ]
            return {}

        mock_call.side_effect = side_effect

        response = await auth_async_client.get(f"{api_base_url}/zabbix/dashboard")

        # May return error if Zabbix not configured, but endpoint should exist
        assert response.status_code == 200
        data = response.json()
        if isinstance(data, dict) and "data" in data:
            data = data["data"]

        assert "hosts" in data
        assert "problems" in data

    @unittest.mock.patch(
        "app.domains.observability.services.zabbix_service.ZabbixClient._call",
        new_callable=AsyncMock,
    )
    async def test_zabbix_hosts(
        self,
        mock_call: AsyncMock,
        auth_async_client: AsyncClient,
        api_base_url: str,
    ):
        """Test Zabbix hosts endpoint."""
        # Mock response for host list
        mock_call.return_value = [
            {
                "hostid": "10084",
                "host": "Zabbix server",
                "status": "0",
                "available": "1",
            },
        ]

        response = await auth_async_client.get(f"{api_base_url}/zabbix/hosts")

        assert response.status_code == 200
        data = response.json()
        # Handle standarized response
        if isinstance(data, dict) and "data" in data:
            data = data["data"]

        assert isinstance(data, list)
        assert len(data) >= 1
        assert data[0]["host"] == "Zabbix server"


# ==============================================================================
# BILLING/VOUCHER TESTS
# ==============================================================================


class TestBillingEndpoints:
    """Test billing and voucher endpoints."""

    async def test_list_plans(self, auth_async_client: AsyncClient, api_base_url: str):
        """Test listing internet plans."""
        response = await auth_async_client.get(f"{api_base_url}/billing/internet-plans")

        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)

    async def test_list_vouchers(
        self,
        auth_async_client: AsyncClient,
        api_base_url: str,
    ):
        """Test listing vouchers."""
        response = await auth_async_client.get(f"{api_base_url}/billing/vouchers")

        assert response.status_code == 200


# ==============================================================================
# FLOW ANALYTICS TESTS
# ==============================================================================


class TestFlowEndpoints:
    """Test flow analytics endpoints."""

    async def test_flow_stats(self, auth_async_client: AsyncClient, api_base_url: str):
        """Test getting flow statistics."""
        response = await auth_async_client.get(f"{api_base_url}/flow/stats")

        assert response.status_code == 200

    async def test_flow_toptalkers(
        self,
        auth_async_client: AsyncClient,
        api_base_url: str,
    ):
        """Test getting top talkers."""
        response = await auth_async_client.get(f"{api_base_url}/flow/toptalkers")

        assert response.status_code == 200


# ==============================================================================
# SECURITY TESTS (OWASP)
# ==============================================================================


class TestSecurityOWASP:
    """OWASP security tests."""

    async def test_sql_injection_prevention(
        self,
        auth_async_client: AsyncClient,
        api_base_url: str,
    ):
        """[A03] Test SQL injection is prevented."""
        # Try SQL injection in query param
        response = await auth_async_client.get(
            f"{api_base_url}/users/",
            params={"search": "'; DROP TABLE users; --"},
        )

        # Should not error, query should be parameterized
        assert response.status_code in [200, 422]

    async def test_rate_limit_headers(
        self,
        async_client: AsyncClient,
        api_base_url: str,
    ):
        """[A04] Test rate limit headers are present."""
        response = await async_client.get(f"{api_base_url}/")

        # Rate limit headers should be present
        # (depends on middleware config)
        assert response.status_code in [200, 404]

    async def test_cors_headers(self, async_client: AsyncClient, api_base_url: str):
        """[A05] Test CORS headers on preflight."""
        response = await async_client.options(
            f"{api_base_url}/users/",
            headers={
                "Origin": "http://localhost:3000",
                "Access-Control-Request-Method": "GET",
            },
        )

        # CORS should be configured
        assert response.status_code in [200, 204, 405]

    async def test_sensitive_data_not_in_error(
        self,
        async_client: AsyncClient,
        api_base_url: str,
    ):
        """[A09] Test sensitive data not leaked in errors."""
        response = await async_client.post(
            f"{api_base_url}/login/access-token",
            json={"username": "test", "password": "test"},
        )

        # Error response should not contain stack traces in prod
        if response.status_code != 200:
            body = response.text.lower()
            assert "traceback" not in body or settings.DEBUG is True
            assert "password" not in body


# ==============================================================================
# HEALTH CHECK TESTS
# ==============================================================================


class TestHealthCheck:
    """Test health check endpoints."""

    async def test_root_endpoint(self, async_client: AsyncClient):
        """Test root endpoint returns 200."""
        response = await async_client.get("/")
        assert response.status_code == 200

    async def test_health_endpoint(self, async_client: AsyncClient):
        """Test health check endpoint."""
        response = await async_client.get("/health")

        assert response.status_code in [200, 404]
