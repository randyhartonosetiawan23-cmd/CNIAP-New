# ==============================================================================
# Tests: Escalation Models - CNIAP Enterprise v0.9
# ==============================================================================
# Purpose: Test EscalationRule, AlertEscalation CRUD, enums, defaults
# ==============================================================================

from datetime import datetime
from typing import TYPE_CHECKING

import pytest
from app.domains.automation.models.escalation_model import (
    AlertEscalation,
    EscalationLevel,
    EscalationRule,
)
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# Enum Tests
# ==============================================================================


class TestEscalationLevelEnum:
    """Tests for EscalationLevel enum."""

    def test_values(self):
        assert EscalationLevel.L1 == "l1"
        assert EscalationLevel.L2 == "l2"
        assert EscalationLevel.L3 == "l3"
        assert EscalationLevel.L4 == "l4"

    def test_count(self):
        assert len(EscalationLevel) == 4


# ==============================================================================
# Instantiation Tests
# ==============================================================================


class TestEscalationRuleInstantiation:
    """Tests for EscalationRule defaults."""

    def test_defaults(self):
        rule = EscalationRule(name="Test Rule")
        assert rule.description is None
        assert rule.severity_filter == []
        assert rule.source_filter == []
        assert rule.l1_delay_minutes == 0
        assert rule.l2_delay_minutes == 15
        assert rule.l3_delay_minutes == 60
        assert rule.l4_delay_minutes == 240
        assert rule.l1_contacts == []
        assert rule.l2_contacts == []
        assert rule.l3_contacts == []
        assert rule.l4_contacts == []
        assert rule.is_active is True

    def test_full_creation(self):
        rule = EscalationRule(
            name="Critical Device Down",
            description="Escalate when critical device goes offline",
            severity_filter=["critical", "high"],
            source_filter=["zabbix"],
            l1_delay_minutes=0,
            l2_delay_minutes=10,
            l3_delay_minutes=30,
            l4_delay_minutes=120,
            l1_contacts=["noc@campus.edu"],
            l2_contacts=["senior@campus.edu"],
            l3_contacts=["manager@campus.edu"],
            l4_contacts=["cto@campus.edu"],
        )
        assert len(rule.severity_filter) == 2
        assert rule.l2_delay_minutes == 10


class TestAlertEscalationInstantiation:
    """Tests for AlertEscalation defaults."""

    def test_defaults(self):
        esc = AlertEscalation(alert_id=1, rule_id=1)
        assert esc.current_level == EscalationLevel.L1
        assert esc.is_resolved is False
        assert esc.l1_notified_at is None
        assert esc.l2_notified_at is None
        assert esc.l3_notified_at is None
        assert esc.l4_notified_at is None
        assert esc.resolved_at is None


# ==============================================================================
# CRUD Tests (DB Integration)
# ==============================================================================


class TestEscalationRuleCRUD:
    """Database integration tests for EscalationRule."""

    @pytest.mark.asyncio
    async def test_create_and_read(self, db_session: AsyncSession):
        rule = EscalationRule(
            name="Network Down Rule",
            severity_filter=["critical"],
            l1_contacts=["noc@campus.edu"],
        )
        db_session.add(rule)
        await db_session.commit()
        await db_session.refresh(rule)

        assert rule.id is not None
        assert rule.created_at is not None

    @pytest.mark.asyncio
    async def test_query_active_rules(self, db_session: AsyncSession):
        db_session.add(EscalationRule(name="Active 1", is_active=True))
        db_session.add(EscalationRule(name="Inactive 1", is_active=False))
        await db_session.commit()

        stmt = select(EscalationRule).where(EscalationRule.is_active.is_(True))
        result = await db_session.execute(stmt)
        active = result.scalars().all()
        assert all(r.is_active for r in active)

    @pytest.mark.asyncio
    async def test_update_contacts(self, db_session: AsyncSession):
        rule = EscalationRule(name="Update Contacts")
        db_session.add(rule)
        await db_session.commit()

        rule.l2_contacts = ["engineer@campus.edu"]
        await db_session.commit()
        await db_session.refresh(rule)

        assert rule.l2_contacts == ["engineer@campus.edu"]


class TestAlertEscalationCRUD:
    """Database integration tests for AlertEscalation."""

    @pytest.mark.asyncio
    async def test_create_escalation(self, db_session: AsyncSession):
        esc = AlertEscalation(alert_id=100, rule_id=200)
        db_session.add(esc)
        await db_session.commit()
        await db_session.refresh(esc)

        assert esc.id is not None
        assert esc.current_level == EscalationLevel.L1

    @pytest.mark.asyncio
    async def test_escalate_level(self, db_session: AsyncSession):
        esc = AlertEscalation(alert_id=101, rule_id=201)
        db_session.add(esc)
        await db_session.commit()

        now = datetime.now()
        esc.current_level = EscalationLevel.L2
        esc.l1_notified_at = now
        esc.l2_notified_at = now
        await db_session.commit()
        await db_session.refresh(esc)

        assert esc.current_level == EscalationLevel.L2
        assert esc.l1_notified_at is not None
        assert esc.l2_notified_at is not None

    @pytest.mark.asyncio
    async def test_resolve_escalation(self, db_session: AsyncSession):
        esc = AlertEscalation(alert_id=102, rule_id=202)
        db_session.add(esc)
        await db_session.commit()

        esc.is_resolved = True
        esc.resolved_at = datetime.now()
        await db_session.commit()
        await db_session.refresh(esc)

        assert esc.is_resolved is True
        assert esc.resolved_at is not None
