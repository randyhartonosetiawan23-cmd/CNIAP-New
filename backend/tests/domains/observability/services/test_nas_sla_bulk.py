# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Add active monitored registry scope coverage for aggregate NAS SLA.
# REASON      : Historical DeviceStatus rows can inflate SLA totals after a NAS is disabled or deleted.
# RISK        : A regression could report compliance for devices outside the active monitoring scope.
# MITIGATION  : Assert the generated query joins the canonical NAS registry and filters its flags.
# TESTING     : Focused NAS SLA pytest and Ruff checks.
# APPROVAL    : Pending repository review; no deployment authorized.
# REF         : NAS-SLA-ACTIVE-SCOPE-2026-09-21
# ============================================================

# [DATE: 2026-09-03] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add regression coverage for bulk SLA query cardinality.
# REASON  : The bulk endpoint must not issue one incident query per NAS and period.
# IMPACT  : SLA calculator performance contract only; response values remain unchanged.
# REF     : none

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest import mock

import pytest
from app.domains.observability.models.nas_outage_model import (
    OutageSeverity,
    OutageStatus,
)
from app.domains.observability.services.nas_outage_service import SlaCalculator


@pytest.mark.asyncio
async def test_bulk_sla_fetches_incidents_once_per_period() -> None:
    now = datetime.now(UTC)
    incident = SimpleNamespace(
        nas_id=1,
        opened_at=now - timedelta(hours=1),
        closed_at=now - timedelta(minutes=30),
        status=OutageStatus.CLOSED,
        severity=OutageSeverity.CRITICAL,
        sla_impact_seconds=1800,
        duration_seconds=1800,
    )
    result = SimpleNamespace(
        scalars=lambda: SimpleNamespace(all=lambda: [incident]),
    )
    session = mock.AsyncMock()
    session.execute.side_effect = [result] * 6

    responses = await SlaCalculator().get_bulk_nas_sla(
        [(1, "nas-a"), (2, "nas-b")],
        session,
    )

    assert session.execute.await_count == 3
    assert [response.nas_id for response in responses] == [1, 2]
    assert responses[0].periods[0].total_downtime_seconds == 1800
    assert responses[1].periods[0].total_downtime_seconds == 0


@pytest.mark.asyncio
async def test_overall_sla_scope_joins_active_monitored_nas_registry() -> None:
    """Aggregate SLA counts only active NAS records with monitoring enabled."""
    result = SimpleNamespace(
        scalars=lambda: SimpleNamespace(
            all=lambda: [SimpleNamespace(nas_id=42)],
        ),
    )
    session = mock.AsyncMock()
    session.execute.return_value = result

    period = SimpleNamespace(uptime_percentage=100.0, sla_met=True)
    with mock.patch.object(
        SlaCalculator,
        "_compute_period",
        new=mock.AsyncMock(return_value=period),
    ):
        summary = await SlaCalculator().get_overall_summary(session)

    statement = session.execute.await_args.args[0]
    compiled_sql = str(statement.compile()).lower()

    assert "join nas" in compiled_sql
    assert "nas.is_deleted is false" in compiled_sql
    assert "nas.is_monitored is true" in compiled_sql
    assert summary["total_nas"] == 1
    assert summary["monitored_nas"] == 1
    assert summary["within_sla_24h"] == 1
