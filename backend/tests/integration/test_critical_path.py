from typing import TYPE_CHECKING

import pytest
from app.core.config import settings

if TYPE_CHECKING:
    from httpx import AsyncClient

# Integration tests use conftest.py fixtures which properly set up test DB.
# Tests run against the shared test database session with auto-rollback.


@pytest.fixture
async def admin_token_headers(async_client: AsyncClient, superuser) -> dict[str, str]:
    """
    Get auth headers for superuser.
    NOTE: Requires a running backend with working auth endpoint or a mock.
    For integration tests, we assume auth flow works.
    """
    login_data = {
        "username": superuser.username,
        "password": settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
    }
    response = await async_client.post(
        f"{settings.API_V1_STR}/login/access-token",
        json=login_data,
    )
    if response.status_code != 200:
        print(f"Login failed: {response.status_code} - {response.text}")  # noqa: T201
    assert response.status_code == 200
    tokens = response.json()
    return {
        "Authorization": f"Bearer {(tokens.get('access_token') or tokens.get('data', {}).get('access_token'))}",
    }


@pytest.mark.asyncio
async def test_critical_user_journey(
    async_client: AsyncClient,
    admin_token_headers,
    superuser,
):
    """
    Critical path integration test covering:
    1. Authentication (via fixture)
    2. NAS CRUD
    3. Billing: BandwidthProfile -> InternetPlan -> Voucher
    4. Dashboard Stats
    """
    # =========================================================================
    # STEP 1: Verify Auth (/me endpoint)
    # =========================================================================
    response = await async_client.get(
        f"{settings.API_V1_STR}/auth/me",
        headers=admin_token_headers,
    )
    assert response.status_code == 200, f"Auth failed: {response.text}"
    assert response.json()["user"]["username"] == superuser.username

    # =========================================================================
    # STEP 2: Create NAS (Network Access Server)
    # =========================================================================
    nas_payload = {
        "nasname": "192.168.88.1",
        "shortname": "router-core",
        "type": "mikrotik",
        "secret": "RadiusS3cret",  # Must have letter + digit per NasCreate schema
        "description": "Core Router Integration Test",
    }
    response = await async_client.post(
        f"{settings.API_V1_STR}/radius/nas",
        json=nas_payload,
        headers=admin_token_headers,
    )
    assert response.status_code == 201, f"NAS creation failed: {response.text}"
    nas_data = response.json()
    nas_id = nas_data["id"]
    assert nas_data["nasname"] == "192.168.88.1"

    # =========================================================================
    # STEP 3: Create Bandwidth Profile
    # =========================================================================
    profile_payload = {
        "name": "Integration Test Profile",
        "upload_limit_kbps": 512,
        "download_limit_kbps": 1024,
        "description": "Integration Test",
    }
    response = await async_client.post(
        f"{settings.API_V1_STR}/billing/bandwidth-profiles",
        json=profile_payload,
        headers=admin_token_headers,
    )
    assert response.status_code == 201, f"Profile creation failed: {response.text}"
    profile_id = response.json()["id"]

    # =========================================================================
    # STEP 4: Create Internet Plan (linked to Bandwidth Profile)
    # Vouchers require a Plan, not just a Profile.
    # =========================================================================
    plan_payload = {
        "name": "Test Plan Integration",
        "slug": "test-plan-integration",
        "price": 50000,
        "validity_days": 7,
        "bandwidth_profile_id": profile_id,
    }
    response = await async_client.post(
        f"{settings.API_V1_STR}/billing/internet-plans",
        json=plan_payload,
        headers=admin_token_headers,
    )
    assert response.status_code == 201, f"Plan creation failed: {response.text}"
    plan_id = response.json()["id"]

    # =========================================================================
    # STEP 5: Generate Voucher Batch (uses plan_id, NOT profile_id)
    # =========================================================================
    voucher_payload = {
        "plan_id": plan_id,
        "quantity": 1,
        "batch_note": "Integration Test Batch",
    }
    response = await async_client.post(
        f"{settings.API_V1_STR}/billing/vouchers/generate",
        json=voucher_payload,
        headers=admin_token_headers,
    )
    assert response.status_code == 200, f"Voucher generation failed: {response.text}"

    # =========================================================================
    # STEP 6: Check Dashboard Stats
    # =========================================================================
    response = await async_client.get(
        f"{settings.API_V1_STR}/dashboard/data/summary",
        headers=admin_token_headers,
    )
    assert response.status_code == 200, f"Dashboard failed: {response.text}"
    stats = response.json()
    assert stats["status"] == "success"
    assert "active_users" in stats["data"]
    assert "active_sessions" in stats["data"]

    # =========================================================================
    # STEP 7: Clean up (DB rollback handles this, but good practice)
    # =========================================================================
    await async_client.delete(
        f"{settings.API_V1_STR}/radius/nas/{nas_id}",
        headers=admin_token_headers,
    )
