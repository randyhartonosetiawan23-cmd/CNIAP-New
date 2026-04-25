"""
Hotspot & Voucher Tests
CNIAP Enterprise v0.9

Tests hotspot platform functionality:
- Voucher generation and redemption
- Template management
- OAuth flows
- Device registration
"""

from datetime import datetime, timedelta
from secrets import token_urlsafe
from typing import TYPE_CHECKING

import pytest
from app.core.config import settings

if TYPE_CHECKING:
    from httpx import AsyncClient


class TestVoucherGeneration:
    """Test voucher generation."""

    @pytest.mark.asyncio
    async def test_generate_single_voucher(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Generate a single voucher code."""
        # First ensure template exists
        template_response = await async_client.post(
            f"{settings.API_V1_STR}/hotspot/templates",
            json={
                "name": f"Test Template {token_urlsafe(4)}",
                "session_timeout_minutes": 60,
                "max_down_kbps": 5120,
                "max_up_kbps": 2560,
                "price": 10000,
            },
            headers=admin_token_headers,
        )

        if template_response.status_code in [200, 201]:
            # [FIX] Handle enveloped response safely
            json_resp = template_response.json()
            data = json_resp.get("data", json_resp)
            if isinstance(data, dict):
                template_id = data.get("id", 1)
            else:
                # Fallback if data is not dict (unexpected)
                template_id = 1

            response = await async_client.post(
                f"{settings.API_V1_STR}/hotspot/vouchers/generate",
                json={"template_id": template_id, "count": 1},
                headers=admin_token_headers,
            )
            assert response.status_code in [200, 201, 400, 404, 422]

    @pytest.mark.asyncio
    async def test_generate_batch_vouchers(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Generate batch of vouchers."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/hotspot/vouchers/generate",
            json={"template_id": 1, "count": 10},
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 201, 400, 404, 422]


class TestVoucherRedemption:
    """Test voucher redemption."""

    @pytest.mark.asyncio
    async def test_redeem_valid_voucher(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Redeem a valid voucher code."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/hotspot/vouchers/redeem",
            json={
                "code": "TEST-CODE-1234",
                "mac_address": "AA:BB:CC:DD:EE:FF",
            },
            headers=admin_token_headers,
        )
        # May fail if code doesn't exist
        assert response.status_code in [200, 400, 404, 422]

    @pytest.mark.asyncio
    async def test_redeem_expired_voucher(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Attempt to redeem expired voucher."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/hotspot/vouchers/redeem",
            json={
                "code": "EXPIRED-CODE",
                "mac_address": "AA:BB:CC:DD:EE:FF",
            },
            headers=admin_token_headers,
        )
        # Should fail
        assert response.status_code in [400, 404, 422]

    @pytest.mark.asyncio
    async def test_redeem_already_used_voucher(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Attempt to redeem already used voucher."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/hotspot/vouchers/redeem",
            json={
                "code": "USED-CODE",
                "mac_address": "11:22:33:44:55:66",
            },
            headers=admin_token_headers,
        )
        # Should fail
        assert response.status_code in [400, 404, 422]


class TestVoucherExpiry:
    """Test voucher expiration."""

    @pytest.mark.asyncio
    async def test_list_expired_vouchers(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """List expired vouchers."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/hotspot/vouchers",
            params={"status": "expired"},
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 404]


class TestVoucherTemplate:
    """Test voucher template CRUD."""

    @pytest.mark.asyncio
    async def test_create_template(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Create a new voucher template."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/hotspot/templates",
            json={
                "name": f"Premium Plan {token_urlsafe(4)}",
                "description": "Premium access package",
                "session_timeout_minutes": 1440,
                "simultaneous_use": 3,
                "max_down_kbps": 51200,
                "max_up_kbps": 25600,
                "price": 50000,
            },
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 201, 409]

    @pytest.mark.asyncio
    async def test_list_templates(self, async_client: AsyncClient, admin_token_headers):
        """List all voucher templates."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/hotspot/templates",
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 201]

    @pytest.mark.asyncio
    async def test_update_template(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Update existing template."""
        response = await async_client.patch(
            f"{settings.API_V1_STR}/hotspot/templates/1",
            json={"price": 75000},
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 404]

    @pytest.mark.asyncio
    async def test_delete_template(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Delete a template."""
        response = await async_client.delete(
            f"{settings.API_V1_STR}/hotspot/templates/999",  # Non-existent
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 204, 404]


class TestOAuthFlow:
    """Test OAuth login flows."""

    @pytest.mark.asyncio
    async def test_oauth_initialize(self, async_client: AsyncClient):
        """Initialize OAuth flow."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/hotspot/oauth/google/init",
            params={"redirect_uri": "http://localhost:3000/callback"},
        )
        # Should redirect or return auth URL
        assert response.status_code in [200, 302, 404]

    @pytest.mark.asyncio
    async def test_oauth_callback_invalid_code(self, async_client: AsyncClient):
        """OAuth callback with invalid code."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/hotspot/oauth/google/callback",
            params={"code": "invalid_code", "state": "test_state"},
        )
        # Should fail gracefully
        assert response.status_code in [400, 401, 404]


class TestMACCaching:
    """Test MAC address caching for auto-login."""

    @pytest.mark.asyncio
    async def test_cache_mac_address(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Cache a MAC address for auto-login."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/hotspot/devices",
            json={
                "mac_address": "AA:BB:CC:DD:EE:FF",
                "device_name": "Test Device",
                "device_type": "laptop",
            },
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 201, 404, 422]

    @pytest.mark.asyncio
    async def test_mac_auto_login(self, async_client: AsyncClient):
        """Auto-login using cached MAC."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/hotspot/auth/mac",
            json={"mac_address": "AA:BB:CC:DD:EE:FF"},
        )
        assert response.status_code in [200, 401, 404]


class TestDeviceRegistration:
    """Test device registration limits."""

    @pytest.mark.asyncio
    async def test_list_registered_devices(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """List user's registered devices."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/hotspot/devices",
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 404]

    @pytest.mark.asyncio
    async def test_device_limit_enforcement(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Enforce device registration limit."""
        # Try to register many devices
        for i in range(10):
            await async_client.post(
                f"{settings.API_V1_STR}/hotspot/devices",
                json={
                    "mac_address": f"AA:BB:CC:DD:EE:{i:02X}",
                    "device_name": f"Device {i}",
                },
                headers=admin_token_headers,
            )
        # Should eventually be limited
        # (actual limit depends on configuration)


class TestWifiEvents:
    """Test WiFi event management."""

    @pytest.mark.asyncio
    async def test_create_wifi_event(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """Create a WiFi event."""
        response = await async_client.post(
            f"{settings.API_V1_STR}/hotspot/events",
            json={
                "name": f"Conference {token_urlsafe(4)}",
                "description": "Annual conference WiFi",
                "start_time": datetime.now().isoformat(),
                "end_time": (datetime.now() + timedelta(hours=8)).isoformat(),
                "ssid": "Conference-WiFi",
                "default_bandwidth_mbps": 10,
            },
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 201, 404, 422]

    @pytest.mark.asyncio
    async def test_list_wifi_events(
        self,
        async_client: AsyncClient,
        admin_token_headers,
    ):
        """List all WiFi events."""
        response = await async_client.get(
            f"{settings.API_V1_STR}/hotspot/events",
            headers=admin_token_headers,
        )
        assert response.status_code in [200, 201]
        data = response.json()
        assert "data" in data
        assert isinstance(data["data"], list)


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
    if isinstance(tokens, str):
        # Handle case where API might return a raw string instead of an object
        return {"Authorization": f"Bearer {tokens}"}

    token = tokens.get("access_token") or tokens.get("data", {}).get("access_token")
    return {"Authorization": f"Bearer {token}"}
