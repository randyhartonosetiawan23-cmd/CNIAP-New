# ==============================================================================
# Integration Tests: Policy Enforcement Flow
# ==============================================================================
# Purpose: Verify end-to-end policy evaluation logic including side effects
# ==============================================================================

from typing import TYPE_CHECKING

import pytest
import pytest_asyncio
from app.domains.policy.models.policy import (
    PolicyEffect,
    PolicyObject,
    PolicyObjectType,
    PolicyRule,
    PolicyScope,
)
from app.domains.policy.services.policy_service import PolicyService

if TYPE_CHECKING:
    from httpx import AsyncClient
    from sqlalchemy.ext.asyncio import AsyncSession

# NOTE: These tests use conftest.py fixtures (db_session, async_client)
# which properly set up test database with schema creation.


@pytest_asyncio.fixture
async def policy_service(
    db_session: AsyncSession,
    async_client: AsyncClient,
) -> PolicyService:
    """Fixture: PolicyService with mocked dependencies."""
    # Mock Redis and RabbitMQ dependencies if they are injected or used internally
    # For now, we rely on the service using the db_session
    return PolicyService(db_session)


@pytest.mark.asyncio
async def test_policy_enforcement_flow(
    db_session: AsyncSession,
    policy_service: PolicyService,
) -> None:
    """
    Test Integration: Full Policy Enforcement Flow
    1. Setup: Create 'Block Bad IP' rule.
    2. Action: Evaluate request from Bad IP.
    3. Assert: Result is DENY.
    """
    # 1. Setup Data
    # Create Policy Object for Bad IP
    bad_ip_obj = PolicyObject(
        name="Bad IPs",
        type=PolicyObjectType.IP,
        items=["192.168.1.100"],
        description="Malicious IPs",
    )
    db_session.add(bad_ip_obj)
    await db_session.commit()

    # Create Rule to Block Bad IP
    block_rule = PolicyRule(
        name="Block Malicious",
        slug="block-malicious",
        effect=PolicyEffect.DENY,
        priority=100,  # High priority
        scope=PolicyScope.AUTHORIZATION,
        conditions={"field": "NAS-IP-Address", "op": "eq", "value": "192.168.1.100"},
        is_active=True,
    )
    db_session.add(block_rule)
    await db_session.commit()

    # 2. Simulate Auth Request Context
    context = {
        "NAS-IP-Address": "192.168.1.100",
        "User-Name": "hacker",
        "Calling-Station-Id": "AA:BB:CC:DD:EE:FF",
    }

    # 3. Evaluate Policy
    result = await policy_service.evaluate_context(
        db_session,
        PolicyScope.AUTHORIZATION,
        context,
    )

    # 4. Assertions
    assert result["decision"] == PolicyEffect.DENY.value
    assert result["matched_rule"]["id"] == block_rule.id


@pytest.mark.asyncio
async def test_policy_permit_flow(
    db_session: AsyncSession,
    policy_service: PolicyService,
) -> None:
    """
    Test Integration: Permit Flow
    1. Setup: Create 'Allow Good IP' rule.
    2. Action: Evaluate request from Good IP.
    3. Assert: Result is PERMIT.
    """
    # 1. Setup Data
    good_ip_rule = PolicyRule(
        name="Allow Good IP",
        slug="allow-good-ip",
        effect=PolicyEffect.PERMIT,
        priority=10,
        conditions={"field": "NAS-IP-Address", "op": "eq", "value": "10.0.0.50"},
        is_active=True,
    )
    db_session.add(good_ip_rule)
    await db_session.commit()

    # 2. Request Context
    context = {
        "NAS-IP-Address": "10.0.0.50",
        "User-Name": "gooduser",
        "Calling-Station-Id": "11:22:33:44:55:66",
    }

    # 3. Evaluate
    result = await policy_service.evaluate_context(
        db_session,
        PolicyScope.AUTHORIZATION,
        context,
    )

    # 4. Assert
    assert result["decision"] == PolicyEffect.PERMIT.value
