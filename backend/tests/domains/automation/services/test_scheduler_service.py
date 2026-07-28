from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.automation.services.scheduler_service import SchedulerService


@pytest.fixture
def scheduler():
    return SchedulerService()


@pytest.mark.asyncio
async def test_start_stop(scheduler):
    """Test starting and stopping the scheduler."""
    with (
        patch("apscheduler.schedulers.asyncio.AsyncIOScheduler.start") as mock_start,
        patch(
            "apscheduler.schedulers.asyncio.AsyncIOScheduler.shutdown",
        ) as mock_shutdown,
    ):
        scheduler.start()
        assert scheduler._running is True
        mock_start.assert_called_once()
        # Verify jobs registered
        assert len(scheduler.scheduler.get_jobs()) > 0

        # Start again should warn
        scheduler.start()
        assert mock_start.call_count == 1

        scheduler.shutdown()
        assert scheduler._running is False
        mock_shutdown.assert_called_once()


@pytest.mark.asyncio
@patch("app.domains.automation.services.scheduler_service.async_session_maker")
async def test_job_quota_enforcement(mock_session_maker, scheduler):
    """Test quota enforcement job."""
    mock_session = AsyncMock()
    mock_session_maker.return_value.__aenter__.return_value = mock_session

    with patch(
        "app.domains.radius.services.quota_service.quota_service.enforce_quotas",
        new_callable=AsyncMock,
    ) as mock_enforce:
        mock_enforce.return_value = {"checked": 10, "disconnected": 1}

        await scheduler._job_quota_enforcement()

        mock_enforce.assert_awaited_once_with(mock_session)


@pytest.mark.asyncio
@patch("app.domains.automation.services.scheduler_service.async_session_maker")
async def test_job_nas_health_check(mock_session_maker, scheduler):
    """Test NAS health check job."""
    mock_session = AsyncMock()
    mock_session_maker.return_value.__aenter__.return_value = mock_session

    # Explicitly exercise the disabled-by-default rollback path.
    from app.core.config import settings
    previous = settings.LEGACY_NAS_PING_ENABLED
    settings.LEGACY_NAS_PING_ENABLED = True

    # Mock NAS objects
    mock_nas1 = MagicMock()
    mock_nas1.nasname = "192.168.1.1"
    mock_nas1.is_active = True

    mock_nas2 = MagicMock()
    mock_nas2.nasname = "192.168.1.2"
    mock_nas2.is_active = True

    # Mock DB result
    mock_result = MagicMock()
    mock_result.scalars.return_value.all.return_value = [mock_nas1, mock_nas2]
    mock_session.execute.return_value = mock_result

    # Mock ping to fail for 1 and succeed for 2
    with patch.object(scheduler, "_ping_host", side_effect=[True, False]) as mock_ping:
        await scheduler._job_nas_health_check()

        assert mock_ping.call_count == 2
        assert mock_nas1.status == "online"
        assert mock_nas2.status == "offline"

        mock_session.commit.assert_awaited_once()

    settings.LEGACY_NAS_PING_ENABLED = previous


@pytest.mark.asyncio
@patch("app.domains.automation.services.scheduler_service.async_session_maker")
async def test_job_cleanup_old_sessions(mock_session_maker, scheduler):
    """Test cleanup old sessions job."""
    mock_session = AsyncMock()
    mock_session_maker.return_value.__aenter__.return_value = mock_session

    # Mock Sessions
    mock_sess1 = MagicMock()
    mock_result = MagicMock()
    mock_result.scalars.return_value.all.return_value = [mock_sess1]
    mock_session.execute.return_value = mock_result

    await scheduler._job_cleanup_old_sessions()

    mock_session.delete.assert_awaited_once_with(mock_sess1)
    mock_session.commit.assert_awaited_once()


@pytest.mark.asyncio
@patch("app.domains.automation.services.scheduler_service.async_session_maker")
async def test_job_analytics_aggregation(mock_session_maker, scheduler):
    """Test analytics aggregation job."""
    mock_session = AsyncMock()
    mock_session_maker.return_value.__aenter__.return_value = mock_session

    with patch(
        "app.domains.analytics.services.aggregation_service.aggregation_service.aggregate_hourly",
        new_callable=AsyncMock,
    ) as mock_agg:
        await scheduler._job_analytics_aggregation()

        mock_agg.assert_awaited_once()
        args, _ = mock_agg.await_args
        assert args[0] == mock_session  # Verify session passed


@pytest.mark.asyncio
async def test_ping_host(scheduler):
    """Test ping host helper."""
    with patch("asyncio.create_subprocess_exec") as mock_exec:
        # Mock success
        mock_proc = AsyncMock()
        mock_proc.wait.return_value = 0
        mock_exec.return_value = mock_proc

        assert await scheduler._ping_host("1.1.1.1") is True

        # Mock failure
        mock_proc.wait.return_value = 1
        assert await scheduler._ping_host("1.1.1.1") is False

        # Mock exception
        mock_exec.side_effect = Exception("Ping failed")
        assert await scheduler._ping_host("1.1.1.1") is False

# [DATE: 2026-07-28] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add regression coverage for Rust-exclusive ICMP ownership.
# REASON  : APScheduler and TaskIQ duplicated Rust pings and could overwrite authoritative state.
# IMPACT  : Legacy NAS health scheduler tests only.
# REF     : CNIAP-0155


@pytest.mark.asyncio
async def test_legacy_nas_ping_is_disabled_by_default(scheduler):
    with patch(
        "app.domains.automation.services.scheduler_service.settings.LEGACY_NAS_PING_ENABLED",
        False,
        create=True,
    ), patch.object(scheduler, "_ping_host", new=AsyncMock()) as mock_ping:
        await scheduler._job_nas_health_check()

    mock_ping.assert_not_awaited()
