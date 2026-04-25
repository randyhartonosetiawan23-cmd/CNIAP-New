# ==============================================================================
# Tests: Academic Graduate Model - CNIAP Enterprise v0.9
# ==============================================================================
# Purpose: Test GraduateRule CRUD, defaults, enums, constraints
# ==============================================================================

import uuid
from datetime import datetime, timedelta
from typing import TYPE_CHECKING

import pytest
from app.domains.academic.models.graduate_model import (
    GraduateRule,
    GraduateRuleStatus,
)
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# Enum Tests
# ==============================================================================


class TestGraduateRuleStatusEnum:
    """Tests for GraduateRuleStatus enum."""

    def test_enum_values(self):
        assert GraduateRuleStatus.PENDING == "pending"
        assert GraduateRuleStatus.PROCESSED == "processed"
        assert GraduateRuleStatus.FAILED == "failed"

    def test_enum_is_string(self):
        assert isinstance(GraduateRuleStatus.PENDING, str)

    def test_enum_members_count(self):
        assert len(GraduateRuleStatus) == 3


# ==============================================================================
# Model Instantiation Tests
# ==============================================================================


class TestGraduateRuleInstantiation:
    """Tests for GraduateRule model instantiation and defaults."""

    def test_create_minimal(self):
        rule = GraduateRule(
            name="Batch 2021",
            target_batch_year=2021,
            scheduled_date=datetime.now(),
        )
        assert rule.name == "Batch 2021"
        assert rule.target_batch_year == 2021
        assert rule.is_active is True
        assert rule.status == GraduateRuleStatus.PENDING
        assert rule.affected_count == 0
        assert rule.description is None
        assert rule.executed_at is None

    def test_uuid_auto_generation(self):
        rule = GraduateRule(
            name="Test",
            target_batch_year=2022,
            scheduled_date=datetime.now(),
        )
        assert isinstance(rule.id, uuid.UUID)

    def test_uuid_unique_per_instance(self):
        r1 = GraduateRule(
            name="R1",
            target_batch_year=2021,
            scheduled_date=datetime.now(),
        )
        r2 = GraduateRule(
            name="R2",
            target_batch_year=2022,
            scheduled_date=datetime.now(),
        )
        assert r1.id != r2.id

    def test_all_fields(self):
        now = datetime.now()
        rule = GraduateRule(
            name="Full Rule",
            description="Complete test",
            target_batch_year=2020,
            scheduled_date=now,
            is_active=False,
            status=GraduateRuleStatus.PROCESSED,
            executed_at=now,
            affected_count=150,
        )
        assert rule.description == "Complete test"
        assert rule.is_active is False
        assert rule.status == GraduateRuleStatus.PROCESSED
        assert rule.executed_at == now
        assert rule.affected_count == 150


# ==============================================================================
# CRUD Tests (DB Integration)
# ==============================================================================


class TestGraduateRuleCRUD:
    """Database integration tests for GraduateRule."""

    @pytest.mark.asyncio
    async def test_create_and_read(self, db_session: AsyncSession):
        rule = GraduateRule(
            name="Batch 2021 Deactivation",
            target_batch_year=2021,
            scheduled_date=datetime.now() + timedelta(days=30),
        )
        db_session.add(rule)
        await db_session.commit()
        await db_session.refresh(rule)

        assert rule.id is not None
        assert isinstance(rule.id, uuid.UUID)
        assert rule.created_at is not None

    @pytest.mark.asyncio
    async def test_query_by_batch_year(self, db_session: AsyncSession):
        for year in [2020, 2021, 2022]:
            rule = GraduateRule(
                name=f"Batch {year}",
                target_batch_year=year,
                scheduled_date=datetime.now(),
            )
            db_session.add(rule)
        await db_session.commit()

        stmt = select(GraduateRule).where(GraduateRule.target_batch_year == 2021)
        result = await db_session.execute(stmt)
        found = result.scalars().all()
        assert len(found) == 1
        assert found[0].name == "Batch 2021"

    @pytest.mark.asyncio
    async def test_update_status(self, db_session: AsyncSession):
        rule = GraduateRule(
            name="Pending Rule",
            target_batch_year=2023,
            scheduled_date=datetime.now(),
        )
        db_session.add(rule)
        await db_session.commit()
        await db_session.refresh(rule)

        rule.status = GraduateRuleStatus.PROCESSED
        rule.executed_at = datetime.now()
        rule.affected_count = 42
        await db_session.commit()
        await db_session.refresh(rule)

        assert rule.status == GraduateRuleStatus.PROCESSED
        assert rule.affected_count == 42
        assert rule.executed_at is not None

    @pytest.mark.asyncio
    async def test_delete(self, db_session: AsyncSession):
        rule = GraduateRule(
            name="To Delete",
            target_batch_year=2024,
            scheduled_date=datetime.now(),
        )
        db_session.add(rule)
        await db_session.commit()
        rid = rule.id

        await db_session.delete(rule)
        await db_session.commit()

        stmt = select(GraduateRule).where(GraduateRule.id == rid)
        result = await db_session.execute(stmt)
        assert result.scalars().first() is None

    @pytest.mark.asyncio
    async def test_filter_active_rules(self, db_session: AsyncSession):
        active = GraduateRule(
            name="Active Rule",
            target_batch_year=2021,
            scheduled_date=datetime.now(),
            is_active=True,
        )
        inactive = GraduateRule(
            name="Inactive Rule",
            target_batch_year=2022,
            scheduled_date=datetime.now(),
            is_active=False,
        )
        db_session.add_all([active, inactive])
        await db_session.commit()

        stmt = select(GraduateRule).where(GraduateRule.is_active.is_(True))
        result = await db_session.execute(stmt)
        active_rules = result.scalars().all()
        assert all(r.is_active for r in active_rules)
