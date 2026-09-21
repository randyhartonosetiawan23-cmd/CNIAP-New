# ============================================================
# CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-31] OpenCode
# CHANGE      : Add regression coverage for projection-first NAS flow summaries.
# REASON      : NAS detail totals must avoid raw hypertable scans without using
#               an hourly bucket as the exact telemetry freshness timestamp.
# RISK        : A regression could either reintroduce expensive raw aggregation
#               or incorrectly label current flow telemetry as stale.
# MITIGATION  : Exercise projection preference, bounded raw fallback, and the
#               exact raw timestamp probe independently.
# TESTING     : This file must fail before the corresponding service change, then
#               pass with the focused backend pytest command.
# APPROVAL    : Pending repository review.
# REF         : NAS-FLOW-FRESHNESS-CONSISTENCY-2026-08-31
# ============================================================

from datetime import UTC, datetime, timedelta
from typing import Any, Self
from unittest.mock import AsyncMock, MagicMock

import pytest
from app.domains.radius.services.nas_service import nas_service
from sqlalchemy.exc import SQLAlchemyError


class _NasRow:
    nasname = "20.10.10.14"


class _NasResult:
    def first(self) -> _NasRow:
        return _NasRow()


class _MappingResult:
    def __init__(
        self,
        first_row: dict[str, Any] | None = None,
        rows: list[dict[str, Any]] | None = None,
    ) -> None:
        self._first_row = first_row
        self._rows = rows or []

    def mappings(self) -> Self:
        return self

    def first(self) -> dict[str, Any] | None:
        return self._first_row

    def all(self) -> list[dict[str, Any]]:
        return self._rows


class _NestedTransaction:
    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(self, *_args: object) -> None:
        return None


class _AbortAwareNestedTransaction:
    def __init__(self, session: Any) -> None:
        self.session = session

    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(self, exc_type: object, *_args: object) -> None:
        if exc_type is not None:
            self.session.aborted = False


@pytest.mark.asyncio
async def test_flow_summary_uses_projection_totals_and_raw_exact_freshness() -> None:
    now = datetime.now(UTC)
    exact_latest = now - timedelta(minutes=1)
    session = AsyncMock()
    session.begin_nested = MagicMock(return_value=_NestedTransaction())
    statements: list[str] = []

    def execute(
        statement: object,
        _params: object = None,
    ) -> _NasResult | _MappingResult:
        sql = str(statement)
        statements.append(sql)
        if len(statements) == 1:
            return _NasResult()
        if "flow_stats_nas_hourly" in sql:
            return _MappingResult(
                first_row={
                    "latest_bucket": now - timedelta(hours=1),
                    "bytes": 1200,
                    "packets": 34,
                    "flows": 7,
                },
            )
        if "ORDER BY time DESC" in sql:
            return _MappingResult(first_row={"latest_seen": exact_latest})
        return _MappingResult()

    session.execute = AsyncMock(side_effect=execute)

    result = await nas_service.get_flow_summary(session, nas_id=157, hours=168)

    assert result is not None
    assert result.window_hours == 168
    assert result.bytes == 1200
    assert result.packets == 34
    assert result.flows == 7
    assert result.latest_seen == exact_latest
    assert result.state == "healthy"
    assert result.reason is None
    assert any("FROM flow_stats_nas_hourly" in sql for sql in statements)
    assert not any(
        "FROM flow_stats_1min" in sql
        and "SUM(flow_count)" in sql
        and "GROUP BY" not in sql
        for sql in statements
    )
    latest_call = next(
        call
        for call in session.execute.await_args_list
        if "ORDER BY time DESC" in str(call.args[0])
    )
    assert latest_call.args[1]["nas_id"] == 157
    assert latest_call.args[1]["cutoff"] > now - timedelta(hours=24, seconds=1)
    peer_statements = [sql for sql in statements if "GROUP BY" in sql]
    assert len(peer_statements) == 2
    assert all("FROM flow_stats_5min" in sql for sql in peer_statements)
    assert (
        sum("SET LOCAL statement_timeout = '750ms'" in sql for sql in statements) == 2
    )


@pytest.mark.asyncio
async def test_flow_summary_falls_back_to_raw_totals_when_projection_fails() -> None:
    session = AsyncMock()
    session.begin_nested = MagicMock(return_value=_NestedTransaction())
    statements: list[str] = []
    raw_totals = {"bytes": 90, "packets": 10, "flows": 2}
    exact_latest = datetime.now(UTC) - timedelta(minutes=6)

    def execute(
        statement: object,
        _params: object = None,
    ) -> _NasResult | _MappingResult:
        sql = str(statement)
        statements.append(sql)
        if len(statements) == 1:
            return _NasResult()
        if "flow_stats_nas_hourly" in sql:
            raise SQLAlchemyError("simulated missing projection")
        if "ORDER BY time DESC" in sql:
            return _MappingResult(first_row={"latest_seen": exact_latest})
        if "SUM(flow_count)" in sql:
            return _MappingResult(first_row=raw_totals)
        return _MappingResult()

    session.execute = AsyncMock(side_effect=execute)

    result = await nas_service.get_flow_summary(session, nas_id=157, hours=24)

    assert result is not None
    assert result.bytes == 90
    assert result.packets == 10
    assert result.flows == 2
    assert result.latest_seen == exact_latest
    assert result.state == "stale"
    assert result.reason == "stale_sample"
    assert any("FROM flow_stats_1min" in sql for sql in statements)


# ============================================================
# CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-04] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Reproduce rollback isolation after a timed-out flow projection.
# REASON      : A failed PostgreSQL statement can abort the transaction and make
#               the raw fallback fail unless the optional query uses a savepoint.
# RISK        : NAS flow summaries could return unknown state despite usable raw data.
# MITIGATION  : Keep projection, fallback, freshness, and peer reads in nested
#               transactions; only the failed optional operation is rolled back.
# TESTING     : Transaction-aware unit regression; no shared DB query executed.
# APPROVAL    : Pending repository review.
# REF         : NAS-FLOW-FALLBACK-TRANSACTION-2026-09-04
# ============================================================
@pytest.mark.asyncio
async def test_flow_summary_rolls_back_projection_before_raw_fallback() -> None:
    """A failed projection must not poison the raw fallback transaction."""
    session = MagicMock()
    session.aborted = False
    session.begin_nested = MagicMock(
        side_effect=lambda: _AbortAwareNestedTransaction(session),
    )
    statements: list[str] = []
    raw_totals = {"bytes": 90, "packets": 10, "flows": 2}

    def execute(
        statement: object,
        _params: object = None,
    ) -> _NasResult | _MappingResult:
        sql = str(statement)
        statements.append(sql)
        if session.aborted:
            raise SQLAlchemyError("current transaction is aborted")
        if len(statements) == 1:
            return _NasResult()
        if "flow_stats_nas_hourly" in sql:
            session.aborted = True
            raise SQLAlchemyError("simulated statement timeout")
        if "SUM(flow_count)" in sql and "flow_stats_1min" in sql:
            return _MappingResult(first_row=raw_totals)
        if "ORDER BY time DESC" in sql:
            return _MappingResult(
                first_row={"latest_seen": datetime.now(UTC) - timedelta(minutes=6)},
            )
        return _MappingResult()

    session.execute = AsyncMock(side_effect=execute)

    result = await nas_service.get_flow_summary(session, nas_id=157, hours=24)

    assert result is not None
    assert result.bytes == 90
    assert result.packets == 10
    assert result.flows == 2
    assert session.aborted is False
    assert session.begin_nested.call_count == 5
    assert any("FROM flow_stats_nas_hourly" in sql for sql in statements)
    assert any("FROM flow_stats_1min" in sql for sql in statements)


# ============================================================
# CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-31] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Cover optional top-peer enrichment failure independently from summary state.
# REASON      : A peer query timeout must not discard valid NAS totals or freshness state.
# RISK        : The response omits peer details when the bounded enrichment query fails.
# MITIGATION  : Keep totals/freshness authoritative and degrade only the optional peer lists.
# TESTING     : This regression must fail before peer-error isolation is implemented.
# APPROVAL    : Pending repository review.
# REF         : NAS-FLOW-TREND-SOURCE-2026-08-31
# ============================================================
@pytest.mark.asyncio
async def test_flow_summary_keeps_summary_state_when_peer_enrichment_fails() -> None:
    now = datetime.now(UTC)
    session = AsyncMock()
    session.begin_nested = MagicMock(return_value=_NestedTransaction())
    statements: list[str] = []

    def execute(
        statement: object,
        _params: object = None,
    ) -> _NasResult | _MappingResult:
        sql = str(statement)
        statements.append(sql)
        if len(statements) == 1:
            return _NasResult()
        if "flow_stats_nas_hourly" in sql:
            return _MappingResult(
                first_row={
                    "latest_bucket": now - timedelta(hours=1),
                    "bytes": 1200,
                    "packets": 34,
                    "flows": 7,
                },
            )
        if "ORDER BY time DESC" in sql:
            return _MappingResult(first_row={"latest_seen": now})
        if "FROM flow_stats_5min" in sql:
            raise SQLAlchemyError("simulated peer enrichment timeout")
        return _MappingResult()

    session.execute = AsyncMock(side_effect=execute)

    result = await nas_service.get_flow_summary(session, nas_id=157, hours=24)

    assert result is not None
    assert result.bytes == 1200
    assert result.packets == 34
    assert result.flows == 7
    assert result.state == "healthy"
    assert result.reason is None
    assert result.top_sources == []
    assert result.top_destinations == []
