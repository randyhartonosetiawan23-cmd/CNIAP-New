# ============================================================
# CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-04] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Regress outage-target selection and duplicate detector-loop prevention.
# REASON      : Historical DeviceStatus rows must not keep creating or updating incidents for decommissioned devices.
# RISK        : A missing registry filter grows the immutable outage ledger and presents stale incidents in NAS Detail.
# MITIGATION  : Assert the SQL target selection joins NAS and requires active monitored records.
# TESTING     : Focused async unit tests for target selection and detector lifecycle state.
# APPROVAL    : Pending repository review.
# REF         : NAS-OUTAGE-TARGET-SELECTION-2026-09-04
# ============================================================

import asyncio
from unittest.mock import AsyncMock, Mock

import pytest
from app.tasks import nas_outage_tasks
from app.tasks.nas_outage_tasks import get_monitored_nas_ids


@pytest.mark.asyncio
async def test_outage_targets_exclude_deleted_and_unmonitored_nas() -> None:
    result = Mock()
    result.scalars.return_value.all.return_value = [42]
    session = Mock()
    session.exec = AsyncMock(return_value=result)

    assert await get_monitored_nas_ids(session) == [42]

    statement = session.exec.await_args.args[0]
    compiled_sql = str(statement.compile()).lower()

    assert "join nas" in compiled_sql
    assert "nas.is_deleted is false" in compiled_sql
    assert "nas.is_monitored is true" in compiled_sql


@pytest.mark.asyncio
async def test_outage_detector_prevents_duplicate_loop(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    await nas_outage_tasks.stop_outage_detection()
    monkeypatch.setattr(nas_outage_tasks.settings, "NAS_OUTAGE_AUDIT_ENABLED", True)

    async def pending_detection_cycle() -> None:
        await asyncio.Event().wait()

    monkeypatch.setattr(
        nas_outage_tasks,
        "run_detection_cycle",
        pending_detection_cycle,
    )

    try:
        await nas_outage_tasks.start_outage_detection()
        first_task = nas_outage_tasks._detection_runtime.task

        await nas_outage_tasks.start_outage_detection()

        assert nas_outage_tasks._detection_runtime.running is True
        assert nas_outage_tasks._detection_runtime.task is first_task
    finally:
        await nas_outage_tasks.stop_outage_detection()

    assert nas_outage_tasks._detection_runtime.running is False
    assert nas_outage_tasks._detection_runtime.task is None
