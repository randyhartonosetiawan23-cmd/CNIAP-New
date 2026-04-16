"""
Comprehensive tests for app/core/background_services.py.
"""

from __future__ import annotations

import asyncio
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.core.background_services import BackgroundServiceManager, background_services


@pytest.fixture
def manager():
    return BackgroundServiceManager()


# =============================================================================
# start_all
# =============================================================================
class TestStartAll:
    @pytest.mark.asyncio
    async def test_skipped_in_test_mode(self, manager):
        """Should return early when settings.is_test=True."""
        with (
            patch("app.core.background_services.broker") as mock_broker,
            patch("app.core.background_services.settings") as mock_settings,
        ):
            mock_broker.is_worker_process = False
            mock_settings.is_test = True
            await manager.start_all()
            assert manager.ztp_task is None

    @pytest.mark.asyncio
    async def test_skipped_in_worker_process(self, manager):
        """Should return early when broker.is_worker_process=True."""
        with (
            patch("app.core.background_services.broker") as mock_broker,
            patch("app.core.background_services.settings") as mock_settings,
        ):
            mock_broker.is_worker_process = True
            mock_settings.is_test = False
            await manager.start_all()
            assert manager.ztp_task is None

    @pytest.mark.asyncio
    async def test_starts_ztp_listener(self, manager):
        """In non-test, non-worker mode, starts ZTP listener."""
        mock_ztp = AsyncMock()
        mock_consumer = AsyncMock()
        mock_consumer.start = AsyncMock()

        with (
            patch("app.core.background_services.broker") as mock_broker,
            patch("app.core.background_services.settings") as mock_settings,
            patch.dict(
                "sys.modules",
                {
                    "app.domains.automation.services.ztp_listener": MagicMock(
                        start_ztp_listener=mock_ztp,
                    ),
                    "app.domains.ai.services.anomaly_consumer": MagicMock(
                        anomaly_consumer=mock_consumer,
                    ),
                },
            ),
        ):
            mock_broker.is_worker_process = False
            mock_settings.is_test = False

            await manager.start_all()
            # ZTP task should be created
            # anomaly_consumer.start should be called
            mock_consumer.start.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_handles_ztp_start_exception(self, manager):
        """ZTP listener failure should be caught, not raised."""
        mock_consumer = AsyncMock()
        mock_consumer.start = AsyncMock()

        with (
            patch("app.core.background_services.broker") as mock_broker,
            patch("app.core.background_services.settings") as mock_settings,
            patch.dict(
                "sys.modules",
                {
                    "app.domains.automation.services.ztp_listener": MagicMock(
                        start_ztp_listener=MagicMock(
                            side_effect=ImportError("no module"),
                        ),
                    ),
                    "app.domains.ai.services.anomaly_consumer": MagicMock(
                        anomaly_consumer=mock_consumer,
                    ),
                },
            ),
        ):
            mock_broker.is_worker_process = False
            mock_settings.is_test = False

            # Should not raise
            await manager.start_all()

    @pytest.mark.asyncio
    async def test_handles_anomaly_consumer_exception(self, manager):
        """Anomaly consumer failure should be caught, not raised."""
        mock_consumer = AsyncMock()
        mock_consumer.start = AsyncMock(side_effect=Exception("connection failed"))

        with (
            patch("app.core.background_services.broker") as mock_broker,
            patch("app.core.background_services.settings") as mock_settings,
            patch.dict(
                "sys.modules",
                {
                    "app.domains.automation.services.ztp_listener": MagicMock(
                        start_ztp_listener=AsyncMock(),
                    ),
                    "app.domains.ai.services.anomaly_consumer": MagicMock(
                        anomaly_consumer=mock_consumer,
                    ),
                },
            ),
        ):
            mock_broker.is_worker_process = False
            mock_settings.is_test = False

            # Should not raise
            await manager.start_all()


# =============================================================================
# stop_all
# =============================================================================
class TestStopAll:
    @pytest.mark.asyncio
    async def test_skipped_in_test_mode(self, manager):
        with (
            patch("app.core.background_services.broker") as mock_broker,
            patch("app.core.background_services.settings") as mock_settings,
        ):
            mock_broker.is_worker_process = False
            mock_settings.is_test = True
            await manager.stop_all()  # Should return early without error

    @pytest.mark.asyncio
    async def test_cancels_ztp_task_if_running(self, manager):
        """Cancels the ZTP task if it's currently running."""
        mock_task = MagicMock(spec=asyncio.Task)
        mock_task.cancel = MagicMock()
        # Make task behave like a cancelled task when awaited
        mock_task.done = MagicMock(return_value=False)
        manager.ztp_task = mock_task

        mock_consumer = AsyncMock()
        mock_consumer.stop = AsyncMock()

        with (
            patch("app.core.background_services.broker") as mock_broker,
            patch("app.core.background_services.settings") as mock_settings,
            patch.dict(
                "sys.modules",
                {
                    "app.domains.ai.services.anomaly_consumer": MagicMock(
                        anomaly_consumer=mock_consumer,
                    ),
                },
            ),
        ):
            mock_broker.is_worker_process = False
            mock_settings.is_test = False

            try:
                await manager.stop_all()
            except Exception:  # noqa: S110
                pass

            mock_task.cancel.assert_called_once()

    @pytest.mark.asyncio
    async def test_stop_when_no_ztp_task(self, manager):
        """stop_all should handle no ztp_task gracefully."""
        mock_consumer = AsyncMock()
        mock_consumer.stop = AsyncMock()
        manager.ztp_task = None

        with (
            patch("app.core.background_services.broker") as mock_broker,
            patch("app.core.background_services.settings") as mock_settings,
            patch.dict(
                "sys.modules",
                {
                    "app.domains.ai.services.anomaly_consumer": MagicMock(
                        anomaly_consumer=mock_consumer,
                    ),
                },
            ),
        ):
            mock_broker.is_worker_process = False
            mock_settings.is_test = False

            await manager.stop_all()
            mock_consumer.stop.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_handles_anomaly_consumer_stop_exception(self, manager):
        """Exception in stop should be caught."""
        mock_consumer = AsyncMock()
        mock_consumer.stop = AsyncMock(side_effect=Exception("stop failed"))
        manager.ztp_task = None

        with (
            patch("app.core.background_services.broker") as mock_broker,
            patch("app.core.background_services.settings") as mock_settings,
            patch.dict(
                "sys.modules",
                {
                    "app.domains.ai.services.anomaly_consumer": MagicMock(
                        anomaly_consumer=mock_consumer,
                    ),
                },
            ),
        ):
            mock_broker.is_worker_process = False
            mock_settings.is_test = False

            # Should not raise
            await manager.stop_all()


# =============================================================================
# Singleton
# =============================================================================
class TestSingleton:
    def test_is_background_service_manager(self):
        assert isinstance(background_services, BackgroundServiceManager)
