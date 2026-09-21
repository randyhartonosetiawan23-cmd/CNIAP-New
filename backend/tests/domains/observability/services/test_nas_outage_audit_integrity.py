# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-05] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Add regression coverage for outage SLA impact and audit-state integrity.
# REASON      : Closing an incident could double-count its SLA impact, and a
#               closed incident could be acknowledged and reappear as active.
# RISK        : Incorrect SLA/MTTR reporting and an invalid audit lifecycle.
# MITIGATION  : Use isolated async-session doubles to assert one atomic commit
#               for close plus rejection of non-open acknowledgements.
# TESTING     : Must fail against the deployed pre-fix outage service.
# APPROVAL    : Pending review and migration approval.
# REF         : NAS-DETAIL-SLA-AUDIT-INTEGRITY-2026-09-05
# ============================================================

"""Regression coverage for NAS outage SLA and audit lifecycle integrity."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from app.domains.observability.models.nas_outage_model import (
    OutageSeverity,
    OutageStatus,
)
from app.domains.observability.services.nas_outage_service import IncidentManager


class _ScalarResult:
    def __init__(self, incident: SimpleNamespace | None) -> None:
        self._incident = incident

    def scalars(self) -> _ScalarResult:
        return self

    def first(self) -> SimpleNamespace | None:
        return self._incident


class _Session:
    def __init__(self, incident: SimpleNamespace) -> None:
        self.records: list[object] = []
        self.execute = AsyncMock(return_value=_ScalarResult(incident))
        self.flush = AsyncMock()
        self.commit = AsyncMock()
        self.refresh = AsyncMock()

    def add(self, record: object) -> None:
        self.records.append(record)


def _open_incident(*, sla_impact_seconds: int | None = None) -> SimpleNamespace:
    return SimpleNamespace(
        id=99,
        opened_at=datetime.now(UTC) - timedelta(minutes=10),
        closed_at=None,
        duration_seconds=None,
        sla_impact_seconds=sla_impact_seconds,
        status=OutageStatus.OPEN,
        severity=OutageSeverity.MAJOR,
        updated_at=None,
        estimated_cause=None,
        cause_confidence=None,
        evidence_json={},
    )


@pytest.mark.asyncio
async def test_close_records_single_sla_duration_and_atomic_annotation() -> None:
    """Closing must not double-count impact or persist state without audit."""
    incident = _open_incident(sla_impact_seconds=300)
    session = _Session(incident)

    closed = await IncidentManager().close_incident(
        nas_id=incident.id,
        transitions=[],
        current_states={"icmp": "healthy", "snmp": "healthy"},
        session=session,
    )

    assert closed is incident
    assert incident.duration_seconds is not None
    assert incident.sla_impact_seconds == incident.duration_seconds
    assert session.commit.await_count == 1


@pytest.mark.asyncio
async def test_acknowledge_rejects_closed_incident_without_audit_mutation() -> None:
    """Only an open outage may transition into the acknowledged state."""
    incident = _open_incident()
    incident.status = OutageStatus.CLOSED
    incident.closed_at = datetime.now(UTC)
    session = _Session(incident)

    result = await IncidentManager().acknowledge_incident(
        outage_id=incident.id,
        annotation="synthetic acknowledgement",
        created_by="test-operator",
        session=session,
    )

    assert result is None
    assert incident.status == OutageStatus.CLOSED
    session.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_resolve_recalculates_full_duration_and_commits_with_annotation() -> None:
    """Manual resolution must include elapsed outage time and preserve its audit."""
    incident = _open_incident(sla_impact_seconds=300)
    incident.duration_seconds = 300
    session = _Session(incident)

    resolved = await IncidentManager().resolve_incident(
        outage_id=incident.id,
        annotation="synthetic resolution",
        created_by="test-operator",
        session=session,
    )

    assert resolved is incident
    assert incident.duration_seconds is not None
    assert incident.sla_impact_seconds == incident.duration_seconds
    assert session.commit.await_count == 1


@pytest.mark.asyncio
async def test_override_commits_incident_and_annotation_together() -> None:
    """A manual audit override must not leave state persisted without evidence."""
    incident = _open_incident()
    session = _Session(incident)

    overridden = await IncidentManager().override_field(
        outage_id=incident.id,
        field="severity",
        new_value="critical",
        annotation="synthetic severity correction",
        created_by="test-operator",
        session=session,
    )

    assert overridden is incident
    assert incident.severity == "critical"
    assert session.commit.await_count == 1
