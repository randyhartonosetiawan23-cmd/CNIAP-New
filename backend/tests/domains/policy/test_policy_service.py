# ==============================================================================
# Tests: Policy Service - CNIAP Enterprise v0.9
# ==============================================================================
# Purpose: Comprehensive tests for PolicyService matching updated Models
# Coverage: PolicyRule, PolicyObject, PolicySchedule CRUD
# ==============================================================================

from datetime import time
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
from app.domains.policy.models.time import (
    PolicyAction,
    PolicySchedule,
    TimeBasedPolicy,
)
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# Fixtures
# ==============================================================================


@pytest_asyncio.fixture
async def sample_policy_object(db_session: AsyncSession) -> PolicyObject:
    """Fixture: Create a sample PolicyObject."""
    obj = PolicyObject(
        name="Test Network",
        type=PolicyObjectType.IP,
        items=["10.20.0.0/24", "192.168.1.0/24"],
        description="Test network object",
    )
    db_session.add(obj)
    await db_session.commit()
    await db_session.refresh(obj)
    return obj


@pytest_asyncio.fixture
async def sample_policy_rule(
    db_session: AsyncSession,
    sample_policy_object: PolicyObject,
) -> PolicyRule:
    """Fixture: Create a sample PolicyRule."""
    rule = PolicyRule(
        name="Block Guest Network",
        slug="block-guest-network",
        effect=PolicyEffect.DENY,
        priority=100,
        scope=PolicyScope.AUTHORIZATION,
        conditions={"source_ip": sample_policy_object.name, "operator": "IN"},
        description="Block guest network access",
        is_active=True,
    )
    db_session.add(rule)
    await db_session.commit()
    await db_session.refresh(rule)
    return rule


@pytest_asyncio.fixture
async def sample_schedule(db_session: AsyncSession) -> PolicySchedule:
    """Fixture: Create a sample PolicySchedule."""
    schedule = PolicySchedule(
        name="Business Hours",
        days_of_week=["monday", "tuesday", "wednesday", "thursday", "friday"],
        start_time=time(8, 0),
        end_time=time(17, 0),
    )
    db_session.add(schedule)
    await db_session.commit()
    await db_session.refresh(schedule)
    return schedule


# ==============================================================================
# PolicyObject CRUD Tests
# ==============================================================================


class TestPolicyObjectCRUD:
    """Test suite for PolicyObject CRUD operations."""

    @pytest.mark.asyncio
    async def test_create_policy_object(self, db_session: AsyncSession) -> None:
        """Test: Create policy object with valid data."""
        obj = PolicyObject(
            name="VIP Users",
            type=PolicyObjectType.STRING,
            items=["admin@campus.edu", "vip@campus.edu"],
        )
        db_session.add(obj)
        await db_session.commit()
        await db_session.refresh(obj)

        assert obj.id is not None
        assert obj.name == "VIP Users"
        assert obj.type == PolicyObjectType.STRING
        assert len(obj.items) == 2

    @pytest.mark.asyncio
    async def test_read_policy_object(
        self,
        db_session: AsyncSession,
        sample_policy_object: PolicyObject,
    ) -> None:
        """Test: Read policy object by ID."""
        stmt = select(PolicyObject).where(PolicyObject.id == sample_policy_object.id)
        result = await db_session.execute(stmt)
        obj = result.scalar_one_or_none()

        assert obj is not None
        assert obj.name == sample_policy_object.name

    @pytest.mark.asyncio
    async def test_update_policy_object(
        self,
        db_session: AsyncSession,
        sample_policy_object: PolicyObject,
    ) -> None:
        """Test: Update policy object values."""
        sample_policy_object.items = ["10.30.0.0/16"]
        sample_policy_object.description = "Updated description"
        db_session.add(sample_policy_object)
        await db_session.commit()
        await db_session.refresh(sample_policy_object)

        assert sample_policy_object.items == ["10.30.0.0/16"]
        assert sample_policy_object.description == "Updated description"

    @pytest.mark.asyncio
    async def test_delete_policy_object(
        self,
        db_session: AsyncSession,
        sample_policy_object: PolicyObject,
    ) -> None:
        """Test: Soft delete policy object (Simulated via regular delete as is_deleted is missing)."""
        await db_session.delete(sample_policy_object)
        await db_session.commit()

        stmt = select(PolicyObject).where(PolicyObject.id == sample_policy_object.id)
        result = await db_session.execute(stmt)
        assert result.scalar_one_or_none() is None


# ==============================================================================
# PolicyRule CRUD Tests
# ==============================================================================


class TestPolicyRuleCRUD:
    """Test suite for PolicyRule CRUD operations."""

    @pytest.mark.asyncio
    async def test_create_policy_rule(
        self,
        db_session: AsyncSession,
        sample_policy_object: PolicyObject,
    ) -> None:
        """Test: Create policy rule with valid data."""
        rule = PolicyRule(
            name="Allow VPN",
            slug="allow-vpn",
            effect=PolicyEffect.PERMIT,
            priority=50,
            conditions={"network": sample_policy_object.name},
            is_active=True,
        )
        db_session.add(rule)
        await db_session.commit()
        await db_session.refresh(rule)

        assert rule.id is not None
        assert rule.name == "Allow VPN"
        assert rule.effect == PolicyEffect.PERMIT
        assert rule.priority == 50

    @pytest.mark.asyncio
    async def test_policy_rule_priority_ordering(
        self,
        db_session: AsyncSession,
    ) -> None:
        """Test: Rules are ordered by priority."""
        rule_high = PolicyRule(
            name="High Priority",
            slug="high-prio",
            effect=PolicyEffect.PERMIT,
            priority=10,
        )
        rule_low = PolicyRule(
            name="Low Priority",
            slug="low-prio",
            effect=PolicyEffect.DENY,
            priority=100,
        )

        db_session.add_all([rule_low, rule_high])
        await db_session.commit()

        stmt = (
            select(PolicyRule)
            .where(PolicyRule.id.in_([rule_high.id, rule_low.id]))
            .order_by(PolicyRule.priority)
        )
        result = await db_session.execute(stmt)
        sorted_rules = list(result.scalars().all())

        assert sorted_rules[0].id == rule_high.id
        assert sorted_rules[1].id == rule_low.id

    @pytest.mark.asyncio
    async def test_policy_rule_toggle_active(
        self,
        db_session: AsyncSession,
        sample_policy_rule: PolicyRule,
    ) -> None:
        """Test: Toggle rule enabled state."""
        assert sample_policy_rule.is_active is True

        sample_policy_rule.is_active = False
        db_session.add(sample_policy_rule)
        await db_session.commit()
        await db_session.refresh(sample_policy_rule)

        assert sample_policy_rule.is_active is False


# ==============================================================================
# TimeBasedPolicy Tests
# ==============================================================================


class TestTimeBasedPolicy:
    """Test suite for TimeBasedPolicy model."""

    @pytest.mark.asyncio
    async def test_create_time_policy(self, db_session: AsyncSession) -> None:
        """Test: Create time-based policy."""
        time_policy = TimeBasedPolicy(
            name="Business Hours Only",
            start_time=time(9, 0),
            end_time=time(17, 0),
            days_of_week=["monday", "tuesday", "wednesday", "thursday", "friday"],
            action=PolicyAction.ALLOW,
            target_groups=["staff"],
            priority=50,
        )
        db_session.add(time_policy)
        await db_session.commit()
        await db_session.refresh(time_policy)

        assert time_policy.id is not None
        assert time_policy.action == PolicyAction.ALLOW
        assert "monday" in time_policy.days_of_week

    @pytest.mark.asyncio
    async def test_schedule_model_parsing(self, db_session: AsyncSession) -> None:
        """Test: PolicySchedule model creation."""
        schedule = PolicySchedule(
            name="Weekend Only",
            start_time=time(0, 0),
            end_time=time(23, 59),
            days_of_week=["saturday", "sunday"],
        )
        db_session.add(schedule)
        await db_session.commit()

        assert schedule.id is not None
        assert "sunday" in schedule.days_of_week


# ==============================================================================
# Edge Cases
# ==============================================================================


class TestPolicyEdgeCases:
    """Test suite for edge cases and boundary conditions."""

    @pytest.mark.asyncio
    async def test_policy_object_empty_values(self, db_session: AsyncSession) -> None:
        """Test: Create policy object with empty values list."""
        obj = PolicyObject(
            name="Empty Object",
            type=PolicyObjectType.IP,
            items=[],
        )
        db_session.add(obj)
        await db_session.commit()
        await db_session.refresh(obj)

        assert obj.items == []

    @pytest.mark.asyncio
    async def test_policy_rule_zero_priority(self, db_session: AsyncSession) -> None:
        """Test: Rule with priority 1 (lowest valid priority usually, but model allows ge=1)."""
        rule = PolicyRule(
            name="Emergency Block",
            slug="emergency-block",
            effect=PolicyEffect.DENY,
            priority=1,
        )
        db_session.add(rule)
        await db_session.commit()

        assert rule.priority == 1
