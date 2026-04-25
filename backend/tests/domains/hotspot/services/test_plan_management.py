from typing import TYPE_CHECKING

import pytest
from app.core.config import settings
from app.domains.system.models.feature_flag import FeatureFlag
from sqlmodel import select

if TYPE_CHECKING:
    from httpx import AsyncClient
    from sqlalchemy.ext.asyncio import AsyncSession


@pytest.fixture
async def admin_token_headers(async_client: AsyncClient, superuser) -> dict[str, str]:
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


@pytest.mark.asyncio
async def test_create_and_list_voucher_plans(
    async_client: AsyncClient,
    admin_token_headers,
    db_session: AsyncSession,
):
    """
    Test the full lifecycle of a voucher plan:
    1. Create a new plan (VoucherTemplate) via POST /hotspot/templates
    2. List all plans via GET /hotspot/templates
    3. Verify the created plan exists in the list
    """

    # 0. ENABLE FEATURE FLAG (Prerequisite)
    # -------------------------------------------------------------------------
    # The endpoint is protected by FeatureGuard("voucher").
    # We must ensure it's enabled in the DB for this test session.
    query = select(FeatureFlag).where(FeatureFlag.name == "voucher")
    result = await db_session.execute(query)
    feature = result.scalars().one_or_none()

    if feature:
        feature.is_enabled = True
        feature.is_core = False  # Ensure we can toggle it
        db_session.add(feature)
    else:
        feature = FeatureFlag(
            name="voucher",
            display_name="Voucer System",
            description="Test Voucher",
            category="billing",
            is_enabled=True,
            is_core=False,
        )
        db_session.add(feature)

    await db_session.commit()
    # -------------------------------------------------------------------------

    # 1. Create Plan
    payload = {
        "name": "Platinum Plan Test",
        "description": "Integration Test Plan",
        "price": 100000.0,
        "simultaneous_use": 3,
        "session_timeout_minutes": 1440,  # 24 hours
        "max_down_kbps": 50000,
        "max_up_kbps": 20000,
    }

    response = await async_client.post(
        f"{settings.API_V1_STR}/hotspot/templates",
        json=payload,
        headers=admin_token_headers,
    )

    assert response.status_code in [201, 409], f"Failed to create plan: {response.text}"
    resp_json = response.json()
    if isinstance(resp_json, dict):
        data = resp_json.get("data", resp_json)
    else:
        data = resp_json

    assert isinstance(data, dict), f"Expected dict response, got {type(data)}: {data}"
    assert data.get("name") == payload["name"]
    assert data.get("price") == payload["price"]

    # 2. List Plans
    response = await async_client.get(
        f"{settings.API_V1_STR}/hotspot/templates",
        headers=admin_token_headers,
    )

    assert response.status_code in [200, 201]
    list_body = response.json()
    # Handle standard API response {"data": [...]} or direct list
    if isinstance(list_body, dict):
        templates = list_body.get("data", [])
    elif isinstance(list_body, list):
        templates = list_body
    else:
        templates = []

    # 3. Verify existence
    found = False
    for t in templates:
        # Robustly handle if t is not a dict (should not happen in valid API)
        if isinstance(t, dict) and t.get("name") == payload["name"]:
            found = True
            break

    assert found, f"Created plan '{payload['name']}' not found in response: {templates}"
