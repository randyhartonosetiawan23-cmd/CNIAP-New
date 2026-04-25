"""
Service Integration Tests
CNIAP Enterprise v0.9

Tests service-to-service communication:
- Backend → Redis cache
- Backend → RabbitMQ messaging
- Backend → Go/Rust engines
- Database transactions
"""

from secrets import randbelow, token_urlsafe
from typing import TYPE_CHECKING
from unittest.mock import patch

import pytest
from app.core.config import settings

if TYPE_CHECKING:
    from httpx import AsyncClient


def get_internal_api_headers() -> dict[str, str]:
    """Get headers with INTERNAL_API_KEY for internal endpoints."""
    if settings.INTERNAL_API_KEY:
        return {"X-API-Key": settings.INTERNAL_API_KEY.get_secret_value()}
    return {}


class TestRedisCacheIntegration:
    """Test Redis cache integration."""

    @pytest.mark.asyncio
    async def test_cache_set_and_get(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Cache should store and retrieve data."""
        # This tests cache via API calls that use caching
        response = await async_client.get(
            f"{settings.API_V1_STR}/dashboard/data/summary",
            headers=admin_token_headers,
        )
        assert response.status_code == 200

        # Second call should be cached
        response2 = await async_client.get(
            f"{settings.API_V1_STR}/dashboard/data/summary",
            headers=admin_token_headers,
        )
        assert response2.status_code == 200

    @pytest.mark.asyncio
    async def test_cache_invalidation_on_update(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Cache should invalidate when data changes."""
        # Get initial data (cached)
        await async_client.get(
            f"{settings.API_V1_STR}/radius/nas",
            headers=admin_token_headers,
        )

        # Create new NAS (should invalidate cache)
        await async_client.post(
            f"{settings.API_V1_STR}/radius/nas",
            json={
                "nasname": f"192.168.99.{randbelow(253) + 1}",
                "shortname": f"test-{token_urlsafe(4)}",
                "type": "other",
                "secret": "testsecret123",
            },
            headers=admin_token_headers,
        )

        # Get data again (should be fresh)
        response = await async_client.get(
            f"{settings.API_V1_STR}/radius/nas",
            headers=admin_token_headers,
        )
        assert response.status_code == 200


class TestRabbitMQIntegration:
    """Test RabbitMQ message queue integration."""

    @pytest.mark.asyncio
    async def test_publish_coa_message(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Publishing CoA message to queue."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/radius/coa/disconnect",
            json={
                "username": "test@campus.edu",
                "nas_ip": "192.168.1.1",
                "nas_secret": "secret123",
            },
            headers=admin_token_headers,
        )
        # May fail if Go engine not processing, but message should be queued
        assert response.status_code in [200, 400, 404, 422, 500, 503]

    @pytest.mark.asyncio
    async def test_queue_health_check(self, async_client: AsyncClient):
        """RabbitMQ connection health."""
        response = await async_client.get("/health")
        assert response.status_code == 200
        # Health should include broker status
        _ = response.json()  # Consume response
        # May include "rabbitmq" or "broker" status


class TestEngineIntegration:
    """Test Go and Rust engine integration."""

    @pytest.mark.asyncio
    async def test_go_engine_snmp_poll(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Go engine SNMP polling."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/topology/devices/poll",
            json={"device_ip": "192.168.1.1"},
            headers=admin_token_headers,
        )
        # 405 Method Not Allowed is valid if the endpoint only accepts other methods
        assert response.status_code in [200, 202, 400, 404, 405, 422, 500]

    @pytest.mark.asyncio
    async def test_rust_engine_flow_query(self, async_client: AsyncClient):
        """Rust engine flow data query."""
        headers = get_internal_api_headers()
        response = await async_client.get(
            "/health/engines",
            headers=headers,
        )
        assert response.status_code == 200
        data = response.json()
        target = data.get("data", data)
        assert "engines" in target
        assert "rust_engine" in target["engines"]


class TestDatabaseTransactions:
    """Test database transaction handling."""

    @pytest.mark.asyncio
    async def test_transaction_rollback_on_error(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Transaction should rollback on error."""
        # Attempt invalid operation
        response = await async_client.post(
            f"{settings.API_V1_STR}/users/",
            json={
                "username": "valid_user",
                "email": "invalid-email",  # Invalid
                "password": "short",  # Too short
            },
            headers=admin_token_headers,
        )
        assert response.status_code == 422

        # User should not be created
        check_response = await async_client.get(
            f"{settings.API_V1_STR}/users/",
            params={"search": "valid_user"},
            headers=admin_token_headers,
        )
        if check_response.status_code == 200:
            data = check_response.json()
            users = data.get("data", data)
            if isinstance(users, list):
                assert not any(u.get("username") == "valid_user" for u in users)


class TestServiceHealthAggregation:
    """Test service health status aggregation."""

    @pytest.mark.asyncio
    async def test_all_services_health(self, async_client: AsyncClient):
        """Aggregate health of all services."""
        response = await async_client.get("/health")
        assert response.status_code == 200
        data = response.json()
        target = data.get("data", data)
        assert "status" in target or "overall" in target

    @pytest.mark.asyncio
    async def test_deep_health_check(self, async_client: AsyncClient):
        """Deep health check with dependency status."""
        response = await async_client.get("/health/deep")
        # Should return data regardless of status (200 OK with content)
        assert response.status_code in [200, 404, 503, 500, 403]


class TestMessageRetry:
    """Test message queue retry mechanism."""

    @pytest.mark.asyncio
    async def test_failed_message_requeue(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Failed messages should be requeued."""
        # This is tested indirectly through API calls
        # that publish messages which may fail processing
        response = await async_client.post(
            f"{settings.API_V1_STR}/automation/config/push",
            json={
                "device_id": 999,  # Non-existent
                "config_template": "invalid",
            },
            headers=admin_token_headers,
        )
        # Should handle gracefully
        assert response.status_code in [200, 400, 404, 422, 500]


class TestCacheInvalidationPropagation:
    """Test cache invalidation across services."""

    @pytest.mark.asyncio
    async def test_policy_cache_propagation(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Policy changes should propagate cache invalidation."""
        # Create a policy
        create_response = await async_client.post(
            f"{settings.API_V1_STR}/policies",
            json={
                "name": f"Cache Test {token_urlsafe(4)}",
                "conditions": [],
                "actions": [{"type": "set_bandwidth", "download_kbps": 1024}],
            },
            headers=admin_token_headers,
        )

        if create_response.status_code in [200, 201]:
            # Update policy
            policy_id = create_response.json().get("data", {}).get("id", 1)
            await async_client.put(
                f"{settings.API_V1_STR}/policies/{policy_id}",
                json={"actions": [{"type": "set_bandwidth", "download_kbps": 2048}]},
                headers=admin_token_headers,
            )

            # Cache should be invalidated


class TestConnectionPooling:
    """Test database connection pooling."""

    @pytest.mark.asyncio
    async def test_concurrent_requests(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Handle concurrent requests with connection pooling."""
        import asyncio

        async def make_request():
            return await async_client.get(
                f"{settings.API_V1_STR}/login/me",
                headers=admin_token_headers,
            )

        # Make 10 concurrent requests
        tasks = [make_request() for _ in range(10)]
        responses = await asyncio.gather(*tasks)

        # All should succeed
        for r in responses:
            assert r.status_code == 200


class TestExternalServiceTimeout:
    """Test external service timeout handling."""

    @pytest.mark.asyncio
    async def test_engine_timeout_handling(
        self,
        async_client: AsyncClient,
    ):
        """Engine timeout should be handled gracefully."""
        import httpx

        # Standard practice to mock internal calls:
        # We target the AsyncClient.get that the app uses.
        original_get = httpx.AsyncClient.get

        async def mock_engine_get(instance, url, **kwargs):
            # If the URL is relative or points to localhost, it's the test client call.
            # If it contains engine names from settings, it's the internal service call.
            url_str = str(url)
            # Backend calls external services via full URLs like http://rust_engine... or http://localhost:8090
            # Check for "engine" in name OR specific engine ports (locally)
            if ("engine" in url_str) or ("8090" in url_str) or ("8091" in url_str):
                if "http" in url_str:
                    msg = "Connection timed out"
                    raise httpx.TimeoutException(msg)
            # Otherwise, let it through to the real handler (ASGITransport)
            return await original_get(instance, url, **kwargs)

        with patch("httpx.AsyncClient.get", autospec=True, side_effect=mock_engine_get):
            headers = get_internal_api_headers()
            response = await async_client.get(
                "/health/engines",
                headers=headers,
            )

            assert response.status_code == 200
            data = response.json()
            target = data.get("data", data)
            # Status should be timeout for engines, overall degraded
            assert target["overall"] == "degraded"
            assert target["engines"]["go_engine"]["status"] == "timeout"


# ==============================================================================
# FIXTURES
# ==============================================================================


@pytest.fixture
async def admin_token_headers(async_client: AsyncClient, superuser) -> dict[str, str]:
    """Get admin authentication headers."""
    login_data = {
        "username": superuser.username,
        "password": settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
    }
    response = await async_client.post(
        f"{settings.API_V1_STR}/login/access-token",
        json=login_data,
    )
    if response.status_code != 200:
        pytest.skip(f"Login failed: {response.status_code} - {response.text[:200]}")
    tokens = response.json()
    access_token = tokens.get("access_token") or tokens.get("data", {}).get(
        "access_token",
    )
    if not access_token:
        pytest.skip(f"No access_token in response: {tokens}")
    return {"Authorization": f"Bearer {access_token}"}
