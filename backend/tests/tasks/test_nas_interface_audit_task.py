# [DATE: 2026-07-16] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add regression coverage for scheduled NAS interface monthly audit persistence.
# REASON  : Monthly interface audit rows were only refreshed manually, allowing the long-term ledger to become stale.
# IMPACT  : TaskIQ NAS interface audit scheduler and monthly aggregation service.
# REF     : NAS-INTERFACE-AUDIT-PERSISTENCE-2026-07-16

from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest


def passthrough_task(*args, **kwargs):
    def decorator(func):
        func.original_func = func
        return func

    return decorator


class AsyncContextManagerMock:
    def __init__(self, value):
        self.value = value

    async def __aenter__(self):
        return self.value

    async def __aexit__(self, *args):
        return None


with patch("app.core.taskiq_broker.broker.task", side_effect=passthrough_task):
    from app.tasks.nas_interface_audit import refresh_nas_interface_monthly_audit_task


@pytest.mark.asyncio
async def test_monthly_interface_audit_task_refreshes_and_commits():
    mock_session = AsyncMock()

    with (
        patch("app.tasks.nas_interface_audit.cache") as mock_cache,
        patch("app.tasks.nas_interface_audit.get_async_session") as mock_get_session,
        patch(
            "app.tasks.nas_interface_audit.compute_daily_ledger",
            new_callable=AsyncMock,
            return_value={"days_refreshed": 31},
        ) as mock_daily,
        patch(
            "app.tasks.nas_interface_audit.compute_monthly_from_daily",
            new_callable=AsyncMock,
            return_value={"buckets_refreshed": 115},
        ) as mock_monthly,
        patch(
            "app.tasks.nas_interface_audit.refresh_monthly_interface_stats",
            new_callable=AsyncMock,
            return_value={"buckets_refreshed": 115},
        ) as mock_refresh,
    ):
        mock_cache.distributed_lock.return_value = AsyncContextManagerMock(True)
        mock_get_session.return_value = AsyncContextManagerMock(mock_session)

        result = await refresh_nas_interface_monthly_audit_task()

    assert result == {
        "status": "success",
        "daily": {"days_refreshed": 31},
        "monthly": {"buckets_refreshed": 115},
    }
    mock_daily.assert_awaited_once_with(mock_session)
    mock_monthly.assert_awaited_once()
    mock_refresh.assert_not_awaited()
    mock_session.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_monthly_interface_audit_task_falls_back_when_daily_ledger_fails():
    mock_session = AsyncMock()

    with (
        patch("app.tasks.nas_interface_audit.cache") as mock_cache,
        patch("app.tasks.nas_interface_audit.get_async_session") as mock_get_session,
        patch(
            "app.tasks.nas_interface_audit.compute_daily_ledger",
            new_callable=AsyncMock,
            side_effect=RuntimeError("daily ledger unavailable"),
        ),
        patch(
            "app.tasks.nas_interface_audit.refresh_monthly_interface_stats",
            new_callable=AsyncMock,
            return_value={"buckets_refreshed": 115},
        ) as mock_refresh,
    ):
        mock_cache.distributed_lock.return_value = AsyncContextManagerMock(True)
        mock_get_session.return_value = AsyncContextManagerMock(mock_session)

        result = await refresh_nas_interface_monthly_audit_task()

    assert result == {
        "status": "fallback",
        "daily": {},
        "monthly": {"buckets_refreshed": 115},
    }
    mock_refresh.assert_awaited_once_with(mock_session)
    mock_session.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_monthly_interface_audit_task_skips_when_lock_is_held():
    with (
        patch("app.tasks.nas_interface_audit.cache") as mock_cache,
        patch("app.tasks.nas_interface_audit.get_async_session") as mock_get_session,
        patch(
            "app.tasks.nas_interface_audit.refresh_monthly_interface_stats",
            new_callable=AsyncMock,
        ) as mock_refresh,
    ):
        mock_cache.distributed_lock.return_value = AsyncContextManagerMock(False)

        result = await refresh_nas_interface_monthly_audit_task()

    assert result == {"status": "skipped", "reason": "lock_not_acquired"}
    mock_get_session.assert_not_called()
    mock_refresh.assert_not_awaited()


@pytest.mark.asyncio
async def test_monthly_interface_refresh_is_bounded_to_recent_months_and_upserts():
    from app.domains.radius.services.nas_interface_audit_service import (
        refresh_monthly_interface_stats,
    )

    month_rows = MagicMock()
    month_rows.fetchone.return_value = (1, 7)
    daily_rows = MagicMock()
    daily_rows.fetchall.return_value = [
        SimpleNamespace(
            nas_id=1,
            interface_index=7,
            total_in=100,
            total_out=200,
            avg_in_mbps=1.25,
            avg_out_mbps=2.5,
            peak_in_mbps=3.75,
            peak_out_mbps=5.0,
            avg_util=10.0,
            peak_util=20.0,
            sample_count=12,
            first_sample_at=datetime(2026, 7, 1, tzinfo=UTC),
            last_sample_at=datetime(2026, 7, 1, 11, tzinfo=UTC),
        ),
    ]
    empty_daily_rows = MagicMock()
    empty_daily_rows.fetchall.return_value = []
    mock_session = AsyncMock()
    mock_session.execute.side_effect = [
        month_rows,
        daily_rows,
        *([empty_daily_rows] * 7),
        MagicMock(),
    ]

    result = await refresh_monthly_interface_stats(
        mock_session,
        now=datetime(2026, 7, 8, 12, tzinfo=UTC),
    )

    assert result == {"buckets_refreshed": 1}
    statements = [str(call.args[0]) for call in mock_session.execute.await_args_list]
    assert "FROM nas_interface_monitoring" in statements[0]
    assert "PARTITION BY nas_id, interface_index" in statements[1]
    upsert_statement = next(
        statement
        for statement in statements
        if "INSERT INTO nas_interface_monthly_stats" in statement
    )
    assert "first_sample_at" in upsert_statement
    assert "last_sample_at" in upsert_statement
