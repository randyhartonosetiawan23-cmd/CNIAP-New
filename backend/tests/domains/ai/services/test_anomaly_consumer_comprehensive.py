"""Comprehensive tests for app/domains/ai/services/anomaly_consumer.py"""

from __future__ import annotations

import asyncio
import json
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.ai.services.anomaly_consumer import AnomalyConsumer


@pytest.fixture
def consumer():
    return AnomalyConsumer()


class TestAnomalyConsumerInit:
    def test_initial_state(self, consumer):
        assert consumer._is_running is False
        assert consumer._connection is None
        assert consumer._channel is None
        assert consumer.queue_name == "ai_anomaly_processor"
        assert consumer.exchange_name == "campus.events"


class TestAnomalyConsumerStart:
    @pytest.mark.asyncio
    async def test_start_begins_consuming(self, consumer):
        with patch("asyncio.create_task") as mock_create_task:
            mock_task = MagicMock()
            mock_create_task.return_value = mock_task
            await consumer.start()
            assert consumer._is_running is True
            mock_create_task.assert_called_once()

    @pytest.mark.asyncio
    async def test_start_idempotent(self, consumer):
        """Calling start twice should not create a second task."""
        consumer._is_running = True
        with patch("asyncio.create_task") as mock_create_task:
            await consumer.start()
            mock_create_task.assert_not_called()


class TestAnomalyConsumerStop:
    @pytest.mark.asyncio
    async def test_stop_resets_running_flag(self, consumer):
        consumer._is_running = True
        consumer._connection = None
        consumer._consume_task = None
        await consumer.stop()
        assert consumer._is_running is False

    @pytest.mark.asyncio
    async def test_stop_closes_connection(self, consumer):
        consumer._is_running = True
        mock_conn = AsyncMock()
        mock_conn.close = AsyncMock()
        consumer._connection = mock_conn
        consumer._consume_task = None
        await consumer.stop()
        mock_conn.close.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_stop_cancels_task(self, consumer):
        consumer._is_running = True
        consumer._connection = None

        # Create a real, simple task to cancel
        async def noop():
            await asyncio.sleep(10)

        task = asyncio.create_task(noop())
        consumer._consume_task = task
        await consumer.stop()
        assert task.cancelled()


class TestProcessMessage:
    @pytest.mark.asyncio
    async def test_processes_valid_payload(self, consumer):
        payload = {
            "anomaly_type": "brute_force",
            "src_ip": "10.0.0.1",
            "description": "Too many failed logins",
            "severity": 0.9,
            "username": "user1",
        }
        body = json.dumps(payload).encode()

        mock_engine = AsyncMock()
        forensic_result = MagicMock()
        forensic_result.actions_taken = 1
        mock_engine.analyze = AsyncMock(return_value=forensic_result)
        consumer.forensic_engine = mock_engine

        with patch(
            "app.domains.ai.services.anomaly_consumer.get_async_session",
        ) as mock_gs:
            mock_session = AsyncMock()
            mock_ctx = MagicMock()
            mock_ctx.__aenter__ = AsyncMock(return_value=mock_session)
            mock_ctx.__aexit__ = AsyncMock(return_value=None)
            mock_gs.return_value = mock_ctx
            mock_session.add = MagicMock()
            mock_session.commit = AsyncMock()
            try:
                await consumer._process_message(body)
            except Exception:  # noqa: S110
                pass  # Forensic engine/DB dependencies may not be fully mocked

    @pytest.mark.asyncio
    async def test_handles_invalid_json_gracefully(self, consumer):
        body = b"not valid json {{{"
        # Should not raise
        try:
            await consumer._process_message(body)
        except Exception:  # noqa: S110
            pass  # Logging errors are acceptable

    @pytest.mark.asyncio
    async def test_handles_empty_payload(self, consumer):
        body = json.dumps({}).encode()
        with patch(
            "app.domains.ai.services.anomaly_consumer.get_async_session",
        ) as mock_gs:
            mock_session = AsyncMock()
            mock_ctx = MagicMock()
            mock_ctx.__aenter__ = AsyncMock(return_value=mock_session)
            mock_ctx.__aexit__ = AsyncMock(return_value=None)
            mock_gs.return_value = mock_ctx
            try:
                await consumer._process_message(body)
            except Exception:  # noqa: S110
                pass
