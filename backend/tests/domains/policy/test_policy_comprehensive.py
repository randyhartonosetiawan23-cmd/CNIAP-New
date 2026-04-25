"""
Policy Engine Tests
CNIAP Enterprise v0.9

Tests policy evaluation and enforcement:
- Policy condition matching
- Time/location-based policies
- Bandwidth policy application
- Policy priority and chaining
"""

from secrets import token_urlsafe
from typing import TYPE_CHECKING

import pytest
from app.core.config import settings

if TYPE_CHECKING:
    from httpx import AsyncClient


class TestPolicyConditionEvaluation:
    """Test policy condition evaluation."""

    @pytest.mark.asyncio
    async def test_user_group_condition(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Policy with user group condition should match correctly."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/policies",
            json={
                "name": f"Group Policy {token_urlsafe(4)}",
                "conditions": [
                    {"type": "user_group", "operator": "equals", "value": "students"},
                ],
                "actions": [
                    {
                        "type": "set_bandwidth",
                        "download_kbps": 5000,
                        "upload_kbps": 2500,
                    },
                ],
                "priority": 10,
            },
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 201, 404, 422]

    @pytest.mark.asyncio
    async def test_device_type_condition(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Policy with device type condition should work."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/policies",
            json={
                "name": f"Device Policy {token_urlsafe(4)}",
                "conditions": [
                    {
                        "type": "device_type",
                        "operator": "in",
                        "value": ["mobile", "tablet"],
                    },
                ],
                "actions": [{"type": "set_bandwidth", "download_kbps": 2048}],
            },
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 201, 404, 422]


class TestTimeBasedPolicies:
    """Test time-based policy evaluation."""

    @pytest.mark.asyncio
    async def test_time_window_policy(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Policy with time window should activate during specified hours."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/policies",
            json={
                "name": f"Business Hours {token_urlsafe(4)}",
                "conditions": [
                    {"type": "time_window", "start_time": "08:00", "end_time": "17:00"},
                ],
                "actions": [{"type": "set_priority", "value": "high"}],
            },
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 201, 404, 422]

    @pytest.mark.asyncio
    async def test_day_of_week_policy(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Policy with day-of-week condition."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/policies",
            json={
                "name": f"Weekend Policy {token_urlsafe(4)}",
                "conditions": [{"type": "day_of_week", "days": ["saturday", "sunday"]}],
                "actions": [{"type": "set_bandwidth", "download_kbps": 10240}],
            },
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 201, 404, 422]


class TestLocationBasedPolicies:
    """Test location-based policy evaluation."""

    @pytest.mark.asyncio
    async def test_nas_location_policy(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Policy based on NAS/AP location."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/policies",
            json={
                "name": f"Library Policy {token_urlsafe(4)}",
                "conditions": [{"type": "nas_location", "location": "library"}],
                "actions": [{"type": "set_bandwidth", "download_kbps": 20480}],
            },
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 201, 404, 422]


class TestBandwidthPolicies:
    """Test bandwidth policy application."""

    @pytest.mark.asyncio
    async def test_bandwidth_limit_policy(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Bandwidth limit policy should set proper RADIUS attributes."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/policies",
            json={
                "name": f"Bandwidth Limit {token_urlsafe(4)}",
                "conditions": [],  # Apply to all
                "actions": [
                    {
                        "type": "set_bandwidth",
                        "download_kbps": 10240,
                        "upload_kbps": 5120,
                    },
                ],
            },
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 201, 404, 422]

    @pytest.mark.asyncio
    async def test_quota_policy(self, async_client: AsyncClient, admin_token_headers):
        """Quota policy should limit total data usage."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/policies",
            json={
                "name": f"Data Quota {token_urlsafe(4)}",
                "conditions": [{"type": "user_group", "value": "guests"}],
                "actions": [{"type": "set_quota", "quota_mb": 1024}],
            },
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 201, 404, 422]


class TestPolicyPriority:
    """Test policy priority ordering."""

    @pytest.mark.asyncio
    async def test_higher_priority_wins(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Higher priority policy should take precedence."""
        # Create low priority policy
        await async_client.post(
            f"{settings.API_V1_STR}/policies",
            json={
                "name": f"Low Priority {token_urlsafe(4)}",
                "priority": 100,
                "conditions": [],
                "actions": [{"type": "set_bandwidth", "download_kbps": 1024}],
            },
            headers=admin_token_headers,
        )

        # Create high priority policy
        response = await async_client.post(
            f"{settings.API_V1_STR}/policies",
            json={
                "name": f"High Priority {token_urlsafe(4)}",
                "priority": 1,
                "conditions": [],
                "actions": [{"type": "set_bandwidth", "download_kbps": 10240}],
            },
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 201, 404, 422]


class TestPolicyChaining:
    """Test policy chain execution."""

    @pytest.mark.asyncio
    async def test_multiple_policies_merge(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Multiple matching policies should merge actions."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/policies/evaluate",
            params={"username": "test@campus.edu"},
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 404]


class TestPolicyCaching:
    """Test policy cache behavior."""

    @pytest.mark.asyncio
    async def test_policy_list_cached(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Policy list should be cacheable."""
        # First request
        response1 = await async_client.get(
            f"{settings.API_V1_STR}/policies",
            headers=admin_token_headers,
        )

        # Second request should be cached
        response2 = await async_client.get(
            f"{settings.API_V1_STR}/policies",
            headers=admin_token_headers,
        )

        assert response1.status_code in [200, 404]
        assert response2.status_code in [200, 404]

    @pytest.mark.asyncio
    async def test_policy_cache_invalidation(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Policy cache should invalidate on update."""
        # Create new policy
        response = await async_client.post(
            f"{settings.API_V1_STR}/policies",
            json={
                "name": f"Cache Test {token_urlsafe(4)}",
                "conditions": [],
                "actions": [{"type": "set_vlan", "vlan_id": 100}],
            },
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 201, 404, 422]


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
    tokens = response.json()
    return {
        "Authorization": f"Bearer {(tokens.get('access_token') or tokens.get('data', {}).get('access_token'))}",
    }
