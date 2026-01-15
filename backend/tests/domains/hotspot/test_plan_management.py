import pytest
from app.core.config import settings
from app.domains.system.models.feature_flag import FeatureFlag
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select


@pytest.fixture
async def admin_token_headers(async_client: AsyncClient, superuser) -> dict[str, str]:
    login_data = {
        "username": superuser.username,
        "password": settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
    }
    response = await async_client.post(
        f"{settings.API_V1_STR}/login/access-token", json=login_data
    )
    tokens = response.json()
    return {
        "Authorization": f"Bearer {(tokens.get('access_token') or tokens.get('data', {}).get('access_token'))}"
    }


@pytest.mark.asyncio
async def test_create_and_list_voucher_plans(
    async_client: AsyncClient, admin_token_headers, db_session: AsyncSession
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

    assert response.status_code == 200, f"Failed to create plan: {response.text}"
    data = response.json()
    assert data["status"] == "success"
    created_plan = data["data"]
    assert created_plan["name"] == payload["name"]
    assert created_plan["price"] == payload["price"]

    # 2. List Plans
    response = await async_client.get(
        f"{settings.API_V1_STR}/hotspot/templates", headers=admin_token_headers
    )

    assert response.status_code == 200
    list_data = response.json()
    assert list_data["status"] == "success"
    templates = list_data["data"]

    # 3. Verify existence
    found = False
    for t in templates:
        if t["name"] == payload["name"]:
            found = True
            break

    assert found, "Created plan was not found in the list response"
