# ============================================================
# CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Add regression coverage for NAS trend source selection and CIDR-safe filtering.
# REASON      : The NAS detail trend request was reading RADIUS accounting aggregates instead of
#               Rust flow aggregates, and hourly NAS filters compared inet text including /32.
# RISK        : Incorrect source selection can show an empty or misleading NAS traffic chart;
#               a bad filter can silently drop valid accounting samples.
# MITIGATION  : Keep the generic network trend contract unchanged and exercise the NAS-specific
#               flow path plus the existing accounting fallback in isolation.
# TESTING     : This file must fail before the corresponding service change, then pass with the
#               focused backend pytest command.
# APPROVAL    : Pending repository review.
# REF         : NAS-FLOW-TREND-SOURCE-2026-08-29
# ============================================================

from datetime import UTC, datetime, timedelta
from typing import Self
from unittest.mock import AsyncMock, MagicMock

import pytest
from app.domains.radius.services.radius_service import radius_service
from sqlalchemy.exc import SQLAlchemyError


class _NasLookupResult:
    def __init__(self, nas_id: int | None) -> None:
        self.nas_id = nas_id

    def first(self) -> tuple[int] | None:
        return (self.nas_id,) if self.nas_id is not None else None


class _EmptyResult:
    def all(self) -> list[object]:
        return []

    def mappings(self) -> Self:
        return self

    def scalar_one_or_none(self) -> str | None:
        return None


class _FlowResult:
    def mappings(self) -> Self:
        return self

    def all(self) -> list[dict[str, object]]:
        return [
            {
                "time": datetime(2026, 8, 29, 12, tzinfo=UTC),
                "upload": 100,
                "download": 200,
            },
        ]


class _ProjectionResult(_EmptyResult):
    def scalar_one_or_none(self) -> str:
        return "flow_stats_nas_hourly"


class _NestedTransaction:
    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(self, *_args: object) -> None:
        return None


@pytest.mark.asyncio
async def test_nas_trend_prefers_rust_flow_aggregates_for_known_nas() -> None:
    session = AsyncMock()
    session.execute = AsyncMock(return_value=_NasLookupResult(17))
    session.begin_nested = MagicMock(return_value=_NestedTransaction())
    connection = AsyncMock()

    def execute(
        statement: object,
        _params: object = None,
    ) -> _EmptyResult | _FlowResult | _ProjectionResult:
        if "to_regclass" in str(statement):
            return _ProjectionResult()
        if "flow_stats_nas_hourly" in str(statement):
            return _FlowResult()
        return _EmptyResult()

    connection.execute = AsyncMock(side_effect=execute)
    session.connection = AsyncMock(return_value=connection)

    result = await radius_service.get_network_usage_stats(
        session,
        granularity="day",
        limit=30,
        nas_ip="192.0.2.10",
        start_date=datetime.now(UTC) - timedelta(days=1),
        end_date=datetime.now(UTC),
    )

    assert result == [
        {
            "time": datetime(2026, 8, 29, 12, tzinfo=UTC),
            "upload": 100,
            "download": 200,
            "total": 300,
            "sessions": 0,
        },
    ]
    flow_statements = [
        str(call.args[0])
        for call in connection.execute.await_args_list
        if "FROM flow_stats_nas_hourly" in str(call.args[0])
    ]
    assert len(flow_statements) == 1
    assert "flow_stats_nas_hourly" in flow_statements[0]
    assert "device_id" in flow_statements[0]


@pytest.mark.asyncio
async def test_hourly_accounting_filter_matches_bare_ip_to_inet_host() -> None:
    session = AsyncMock()
    session.execute = AsyncMock(return_value=_NasLookupResult(None))
    session.begin_nested = MagicMock(return_value=_NestedTransaction())
    connection = AsyncMock()
    connection.execute = AsyncMock(return_value=_EmptyResult())
    session.connection = AsyncMock(return_value=connection)

    await radius_service.get_network_usage_stats(
        session,
        granularity="hour",
        limit=24,
        nas_ip="20.10.10.6",
        start_date=datetime.now(UTC) - timedelta(hours=24),
        end_date=datetime.now(UTC),
    )

    trend_sql = str(connection.execute.await_args.args[0])
    assert "host(nas_ip)" in trend_sql
    assert "host(r.nasipaddress)" in trend_sql


@pytest.mark.asyncio
async def test_nas_trend_falls_back_without_flow_projection() -> None:
    session = AsyncMock()
    session.execute = AsyncMock(return_value=_NasLookupResult(17))
    session.begin_nested = MagicMock(return_value=_NestedTransaction())
    connection = AsyncMock()
    connection.execute = AsyncMock(return_value=_EmptyResult())
    session.connection = AsyncMock(return_value=connection)

    result = await radius_service.get_network_usage_stats(
        session,
        granularity="day",
        limit=30,
        nas_ip="192.0.2.10",
        start_date=datetime.now(UTC) - timedelta(days=1),
        end_date=datetime.now(UTC),
    )

    assert result == []
    assert not any(
        "FROM flow_stats_5min" in str(call.args[0])
        for call in connection.execute.await_args_list
    )


@pytest.mark.asyncio
async def test_nas_trend_falls_back_when_flow_projection_query_fails() -> None:
    session = AsyncMock()
    session.execute = AsyncMock(return_value=_NasLookupResult(17))
    session.begin_nested = MagicMock(return_value=_NestedTransaction())
    connection = AsyncMock()

    def execute(statement: object, _params: object = None) -> _EmptyResult:
        if "FROM flow_stats_nas_hourly" in str(statement):
            raise SQLAlchemyError("simulated projection timeout")
        if "to_regclass" in str(statement):
            return _ProjectionResult()
        return _EmptyResult()

    connection.execute = AsyncMock(side_effect=execute)
    session.connection = AsyncMock(return_value=connection)

    result = await radius_service.get_network_usage_stats(
        session,
        granularity="day",
        limit=30,
        nas_ip="192.0.2.10",
        start_date=datetime.now(UTC) - timedelta(days=1),
        end_date=datetime.now(UTC),
    )

    assert result == []
