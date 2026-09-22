# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-01] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Add regression coverage for the Go result Redis DB fallback.
# REASON      : Existing development Go workers write legacy result keys in DB0
#               while the canonical TaskIQ result path is DB1.
# RISK        : Without an explicit compatibility read, completed CoA operations
#               can be reported as timeouts and remain misleadingly unresolved.
# MITIGATION  : The test uses a mocked cache and does not write Redis or PostgreSQL.
# TESTING     : Red phase must fail before the DB1-first/DB0-fallback logic exists.
# APPROVAL    : Pending repository review.
# REF         : COA-REDIS-RESULT-DB-CONTRACT
# ============================================================

from unittest.mock import patch

import pytest
from app.core.config import settings
from app.core.messaging import wait_for_result


@pytest.mark.asyncio
async def test_wait_for_result_falls_back_to_legacy_go_database(monkeypatch):
    """Read a legacy Go result from DB0 after the canonical DB1 miss."""
    monkeypatch.setattr(settings, "REDIS_DB_GO", 1)
    monkeypatch.setattr(settings, "REDIS_DB", 0)
    calls: list[int | None] = []

    async def get_result(_key: str, *, db_index: int | None = None):
        calls.append(db_index)
        if db_index == 0:
            return {"success": True, "latency_ms": 9.5}
        return None

    with patch("app.core.cache.cache.get", side_effect=get_result):
        result = await wait_for_result(
            task_id="legacy-go-result",
            result_queue="go.coa.results",
            timeout=1.0,
        )

    assert result == {"success": True, "latency_ms": 9.5}
    assert calls == [1, 0]
