# ==============================================================================
# Tests: AI Core Models - CNIAP Enterprise v0.9
# ==============================================================================
# Purpose: Test AnomalyEvent CRUD, defaults, enums
# ==============================================================================

from typing import TYPE_CHECKING
from uuid import UUID

import pytest
from app.domains.ai.models.ai_core_models import AnomalyEvent
from app.domains.ai.schemas import AnomalySeverity
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# Enum Tests
# ==============================================================================


class TestAnomalySeverityEnum:
    """Tests for AnomalySeverity enum."""

    def test_enum_values(self):
        assert AnomalySeverity.UNKNOWN == "unknown"
        assert AnomalySeverity.INFO == "info"
        assert AnomalySeverity.LOW == "low"
        assert AnomalySeverity.MEDIUM == "medium"
        assert AnomalySeverity.HIGH == "high"
        assert AnomalySeverity.CRITICAL == "critical"

    def test_enum_members_count(self):
        assert len(AnomalySeverity) == 6


# ==============================================================================
# Model Instantiation Tests
# ==============================================================================


class TestAnomalyEventInstantiation:
    """Tests for AnomalyEvent model instantiation."""

    def test_create_minimal(self):
        event = AnomalyEvent(
            type="traffic_spike",
            severity=AnomalySeverity.HIGH,
            description="Traffic spike detected on subnet 10.0.1.0/24",
            affected_entity="10.0.1.0/24",
        )
        assert isinstance(event.id, UUID)
        assert event.type == "traffic_spike"
        assert event.severity == AnomalySeverity.HIGH
        assert event.confidence_score == 0.0
        assert event.source == "rust_engine"
        assert event.is_resolved is False
        assert event.narrative_report is None
        assert event.raw_event_id is None
        assert event.action_taken is None

    def test_create_full(self):
        event = AnomalyEvent(
            type="port_scan",
            severity=AnomalySeverity.CRITICAL,
            description="Port scan detected from 192.168.1.50",
            affected_entity="192.168.1.50",
            confidence_score=0.95,
            narrative_report="Full AI analysis report...",
            source="manual",
            raw_event_id="zabbix-12345",
            action_taken="auto_blocked",
            is_resolved=True,
        )
        assert event.confidence_score == 0.95
        assert event.source == "manual"
        assert event.is_resolved is True
        assert event.action_taken == "auto_blocked"

    def test_uuid_unique(self):
        e1 = AnomalyEvent(
            type="a",
            severity=AnomalySeverity.LOW,
            description="d",
            affected_entity="x",
        )
        e2 = AnomalyEvent(
            type="b",
            severity=AnomalySeverity.LOW,
            description="d",
            affected_entity="y",
        )
        assert e1.id != e2.id


# ==============================================================================
# CRUD Tests (DB Integration)
# ==============================================================================


class TestAnomalyEventCRUD:
    """Database integration tests for AnomalyEvent."""

    @pytest.mark.asyncio
    async def test_create_and_read(self, db_session: AsyncSession):
        event = AnomalyEvent(
            type="traffic_spike",
            severity=AnomalySeverity.HIGH,
            description="Spike on VLAN 10",
            affected_entity="10.0.10.0/24",
            confidence_score=0.87,
        )
        db_session.add(event)
        await db_session.commit()
        await db_session.refresh(event)

        assert event.id is not None
        assert event.timestamp is not None

    @pytest.mark.asyncio
    async def test_query_by_severity(self, db_session: AsyncSession):
        for sev in [
            AnomalySeverity.LOW,
            AnomalySeverity.HIGH,
            AnomalySeverity.CRITICAL,
        ]:
            db_session.add(
                AnomalyEvent(
                    type="test",
                    severity=sev,
                    description="test",
                    affected_entity="x",
                ),
            )
        await db_session.commit()

        stmt = select(AnomalyEvent).where(
            AnomalyEvent.severity == AnomalySeverity.CRITICAL,
        )
        result = await db_session.execute(stmt)
        found = result.scalars().all()
        assert len(found) == 1

    @pytest.mark.asyncio
    async def test_resolve_event(self, db_session: AsyncSession):
        event = AnomalyEvent(
            type="auth_brute_force",
            severity=AnomalySeverity.HIGH,
            description="Brute force attempt",
            affected_entity="user@campus.edu",
        )
        db_session.add(event)
        await db_session.commit()

        event.is_resolved = True
        event.action_taken = "account_locked"
        await db_session.commit()
        await db_session.refresh(event)

        assert event.is_resolved is True
        assert event.action_taken == "account_locked"

    @pytest.mark.asyncio
    async def test_query_unresolved(self, db_session: AsyncSession):
        db_session.add(
            AnomalyEvent(
                type="a",
                severity=AnomalySeverity.LOW,
                description="d",
                affected_entity="x",
                is_resolved=False,
            ),
        )
        db_session.add(
            AnomalyEvent(
                type="b",
                severity=AnomalySeverity.LOW,
                description="d",
                affected_entity="y",
                is_resolved=True,
            ),
        )
        await db_session.commit()

        stmt = select(AnomalyEvent).where(AnomalyEvent.is_resolved.is_(False))
        result = await db_session.execute(stmt)
        unresolved = result.scalars().all()
        assert all(not e.is_resolved for e in unresolved)
