# ruff: noqa: I001
from unittest.mock import AsyncMock, patch

import pytest

from app.domains.radius.schemas.radius_common import (
    RadiusAttribute,
    RadiusAttributeKind,
)
from app.domains.radius.schemas.radius_user import RadiusUserCreate
from app.domains.radius.services.radius_service import RadiusService

# Enterprise QA: 4. Integrations (Radius CRUD)


@pytest.fixture
def radius_service():
    return RadiusService()


@pytest.mark.asyncio
async def test_radius_user_lifecycle(radius_service, db_session):
    """
    Test: RADIUS User Lifecycle (Create, Read, Update, Delete).
    Ensures that NMS correctly configures FreeRADIUS DB.
    """
    # 1. Create
    user_in = RadiusUserCreate(
        username="test_auth_user",
        password="securePassword123!",
        groups=[],
        custom_attributes=[
            RadiusAttribute(
                kind=RadiusAttributeKind.CHECK,
                attribute="Simultaneous-Use",
                op=":=",
                value="1",
            )
        ],
        comment="Integration Test",
    )

    # We fake "created_by"
    await radius_service.create_user(db_session, user_in, created_by="tester")

    # 2. Verify creation (Read)
    user = await radius_service.get_user_details(db_session, "test_auth_user")
    assert user is not None
    assert user.username == "test_auth_user"
    assert any(
        a.attribute == "Simultaneous-Use" and a.value == "1"
        for a in user.custom_attributes
    )

    # 3. Verify Auth Check (Simulate internal check)
    # The service has a helper _get_radchecks_for_user or user_exists
    exists = await radius_service.user_exists(db_session, "test_auth_user")
    assert exists is True

    # 4. Clean up (Delete)
    await radius_service.delete_user(db_session, "test_auth_user")
    exists_after = await radius_service.user_exists(db_session, "test_auth_user")
    assert exists_after is False


@pytest.mark.asyncio
@patch("app.core.cache.cache")
async def test_radius_bulk_fetch(mock_cache, radius_service, db_session):
    """
    Test: Bulk fetch performance/correctness.
    """
    # [FIX] Make cache.delete() awaitable with AsyncMock
    mock_cache.delete = AsyncMock(return_value=None)
    mock_cache.get = AsyncMock(return_value=None)  # Force cache miss
    
    users = ["user1", "user2", "user3"]
    for u in users:
        await radius_service.create_user(
            db_session,
            RadiusUserCreate(username=u, password="securePassword123!"),
            created_by="tester",
        )

    results = await radius_service.get_users_details_bulk(db_session, users)
    assert len(results) == 3

    # Clean up
    for u in users:
        await radius_service.delete_user(db_session, u)
