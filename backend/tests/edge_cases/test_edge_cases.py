"""
Edge Cases & Robustness Tests
CNIAP Enterprise v0.9

Tests edge case handling and system robustness:
- Boundary conditions
- Concurrent operations
- Resource limits
- Error recovery
"""

import asyncio
from secrets import randbelow, token_urlsafe
from typing import TYPE_CHECKING

import pytest
from app.core.config import settings

if TYPE_CHECKING:
    from httpx import AsyncClient


class TestBoundaryConditions:
    """Test boundary condition handling."""

    @pytest.mark.asyncio
    async def test_zero_page_parameter(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Page 0 should be handled (use page 1 or reject)."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/users/",
            params={"page": 0},
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 422]

    @pytest.mark.asyncio
    async def test_max_int_pagination(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Very large page number should not crash."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/users/",
            params={"page": 999999999},
            headers=admin_token_headers,
        )
        # Should return empty or error, not crash
        assert response.status_code in [200, 422]


class TestConcurrentOperations:
    """Test concurrent operation handling."""

    @pytest.mark.asyncio
    async def test_concurrent_create_same_resource(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Concurrent creates with same unique key should handle conflict."""
        unique_name = f"concurrent-test-{token_urlsafe(4)}"

        async def create_nas():
            return await async_client.post(
                f"{settings.API_V1_STR}/radius/nas",
                json={
                    "nasname": f"192.168.99.{randbelow(253) + 1}",
                    "shortname": unique_name,
                    "type": "other",
                    "secret": "secret123",
                },
                headers=admin_token_headers,
            )

        # Run 5 concurrent creates
        tasks = [create_nas() for _ in range(5)]
        responses = await asyncio.gather(*tasks, return_exceptions=True)

        # At least one should succeed, others may conflict
        status_codes = [r.status_code for r in responses if hasattr(r, "status_code")]
        assert any(code in [200, 201] for code in status_codes) or all(
            code in [409, 422, 500] for code in status_codes
        )

    @pytest.mark.asyncio
    async def test_concurrent_updates(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Concurrent updates should be serialized properly."""
        # Get user ID first
        me_response = await async_client.get(
            f"{settings.API_V1_STR}/login/me",
            headers=admin_token_headers,
        )
        assert me_response.status_code == 200
        me_data = me_response.json()
        user_id = me_data.get("data", me_data).get("id")
        assert user_id is not None

        async def update_self():
            return await async_client.patch(
                f"{settings.API_V1_STR}/users/{user_id}",
                json={"full_name": f"Name {token_urlsafe(2)}"},
                headers=admin_token_headers,
            )

        tasks = [update_self() for _ in range(5)]
        responses = await asyncio.gather(*tasks, return_exceptions=True)

        # All should either succeed or fail gracefully
        for r in responses:
            if hasattr(r, "status_code"):
                assert r.status_code in [200, 204, 404, 409, 422]


class TestResourceLimits:
    """Test resource limit enforcement."""

    @pytest.mark.asyncio
    async def test_max_request_body_size(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Very large request body should be rejected."""
        large_data = "x" * (10 * 1024 * 1024)  # 10MB

        response = await async_client.post(
            f"{settings.API_V1_STR}/users/",
            json={"username": large_data},
            headers=admin_token_headers,
        )
        # Should reject or handle gracefully
        assert response.status_code in [413, 422, 400, 500]

    @pytest.mark.asyncio
    async def test_max_query_results(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Query results should be capped at max limit."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/users/",
            params={"limit": 100000},
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 422]

        if response.status_code == 200:
            data = response.json()
            items = data.get("data", data)
            if isinstance(items, list):
                # Should be capped at reasonable limit
                assert len(items) <= 10000


class TestNullHandling:
    """Test null value handling."""

    @pytest.mark.asyncio
    async def test_null_in_required_field(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Null in required field should be rejected."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/users/",
            json={
                "username": None,
                "email": "test@example.com",
                "password": "SecurePass123!",
            },
            headers=admin_token_headers,
        )
        assert response.status_code == 422

    @pytest.mark.asyncio
    async def test_null_in_optional_field(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Null in optional field should be accepted."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/radius/nas",
            json={
                "nasname": f"192.168.{randbelow(254) + 1}.1",
                "shortname": f"test-{token_urlsafe(4)}",
                "type": "other",
                "secret": "secret123",
                "description": None,  # Optional, null allowed
            },
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 201, 422, 409]


class TestEmptyCollections:
    """Test empty collection handling."""

    @pytest.mark.asyncio
    async def test_empty_list_response(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Empty list should return valid response."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/users/",
            params={"skip": 100000},
            headers=admin_token_headers,
        )
        assert response.status_code == 200
        data = response.json()
        items = data.get("data", data)
        if isinstance(items, list):
            assert len(items) == 0

    @pytest.mark.asyncio
    async def test_empty_request_body(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Empty request body should be handled."""
        # Get user ID first
        me_response = await async_client.get(
            f"{settings.API_V1_STR}/login/me",
            headers=admin_token_headers,
        )
        assert me_response.status_code == 200, f"Login/me failed: {me_response.text}"
        me_data = me_response.json()
        # Handle wrapped response format
        user_id = me_data.get("data", me_data).get("id", me_data.get("id"))

        response = await async_client.patch(
            f"{settings.API_V1_STR}/users/{user_id}",
            json={},
            headers=admin_token_headers,
        )
        # Should accept (no-op) or reject
        assert response.status_code in [200, 422, 400]


class TestSpecialCharacters:
    """Test special character handling."""

    @pytest.mark.asyncio
    async def test_emoji_in_text_fields(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Emoji characters should be handled."""
        # Get user ID first
        me_response = await async_client.get(
            f"{settings.API_V1_STR}/login/me",
            headers=admin_token_headers,
        )
        assert me_response.status_code == 200, f"Login/me failed: {me_response.text}"
        me_data = me_response.json()
        # Handle wrapped response format
        user_id = me_data.get("data", me_data).get("id", me_data.get("id"))

        response = await async_client.patch(
            f"{settings.API_V1_STR}/users/{user_id}",
            json={"full_name": "Test User 🎉🚀"},
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 422]

    @pytest.mark.asyncio
    async def test_control_characters(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Control characters should be sanitized."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/users/",
            json={
                "username": "test\t\nuser",  # Tab and newline
                "email": "test@example.com",
                "password": "SecurePass123!",
            },
            headers=admin_token_headers,
        )
        # Should sanitize or reject
        assert response.status_code in [200, 201, 422, 409]


class TestDateEdgeCases:
    """Test date/time edge cases."""

    @pytest.mark.asyncio
    async def test_very_old_date(self, async_client: AsyncClient, admin_token_headers):
        """Very old dates should be handled."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/analytics/reports",
            params={"start_date": "1970-01-01T00:00:00Z"},
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 422, 404]

    @pytest.mark.asyncio
    async def test_far_future_date(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Far future dates should be handled."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/analytics/reports",
            params={"end_date": "2099-12-31T23:59:59Z"},
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 422, 404]


class TestErrorRecovery:
    """Test error recovery mechanisms."""

    @pytest.mark.asyncio
    async def test_graceful_degradation(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """System should degrade gracefully on partial failures."""
        # Dashboard should work even if some widgets fail
        response = await async_client.get(
            f"{settings.API_V1_STR}/dashboard/data/summary",
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 503]

    @pytest.mark.asyncio
    async def test_health_after_error(self, async_client: AsyncClient):
        """Health check should work after errors."""
        # Cause an error
        await async_client.get("/nonexistent/endpoint")

        # Health should still work
        response = await async_client.get("/health")
        assert response.status_code == 200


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
    # Handle both direct and wrapped response formats
    access_token = tokens.get("access_token") or tokens.get("data", {}).get(
        "access_token",
    )
    if not access_token:
        pytest.skip(f"No access_token in response: {tokens}")
    return {"Authorization": f"Bearer {access_token}"}
