# [DATE: 2026-09-01] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add regression coverage for nested Go CoA result latency.
# REASON  : Go Engine wraps latency_ms inside the result data object, while
#           the consumer must persist that value in CoAAudit.
# IMPACT  : CoA result consumer contract and audit observability.
# REF     : none

"""Regression tests for the FastAPI CoA result consumer."""

import json
from contextlib import asynccontextmanager
from unittest.mock import AsyncMock

import app.domains.radius.services.coa_consumer as consumer_module
import pytest
from app.domains.radius.services.coa_consumer import CoAResultConsumer
from app.domains.radius.services.radius_coa_service import radius_coa_service


@pytest.mark.asyncio
async def test_result_consumer_reads_nested_latency_from_go_result(monkeypatch):
    """Persist the latency nested in Go Engine's result data payload."""
    update_request_outcome = AsyncMock(return_value=True)
    monkeypatch.setattr(
        radius_coa_service,
        "update_request_outcome",
        update_request_outcome,
    )

    body = json.dumps(
        {
            "message_type": "GoEngineResult",
            "payload": {
                "task_id": "latency-contract-test",
                "success": False,
                "error": "rejected by test",
                "data": {"latency_ms": 123.4},
            },
        },
    ).encode()

    await CoAResultConsumer()._process_message(body)

    update_request_outcome.assert_awaited_once()
    call = update_request_outcome.await_args
    assert call is not None
    assert call.kwargs["latency_ms"] == pytest.approx(
        123.4,
    )


@pytest.mark.asyncio
async def test_result_consumer_prefers_top_level_latency(monkeypatch):
    """Preserve the legacy top-level latency field when it is present."""
    update_request_outcome = AsyncMock(return_value=True)
    monkeypatch.setattr(
        radius_coa_service,
        "update_request_outcome",
        update_request_outcome,
    )

    body = json.dumps(
        {
            "message_type": "GoEngineResult",
            "payload": {
                "task_id": "top-level-latency-contract-test",
                "success": False,
                "error": "rejected by test",
                "latency_ms": 7.5,
                "data": {"latency_ms": 123.4},
            },
        },
    ).encode()

    await CoAResultConsumer()._process_message(body)

    update_request_outcome.assert_awaited_once()
    call = update_request_outcome.await_args
    assert call is not None
    assert call.kwargs["latency_ms"] == pytest.approx(7.5)


# [DATE: 2026-09-02] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Cover durable result rejection when audit correlation never appears.
# REASON  : A valid Go result must not be ACKed while its audit remains absent.
# IMPACT  : CoA result consumer retry and RabbitMQ dead-letter behavior.
# REF     : COA-AUDIT-RACE-CONDITION
@pytest.mark.asyncio
async def test_result_consumer_rejects_message_when_audit_never_becomes_visible(
    monkeypatch,
):
    """An unpersisted result must reach the configured RabbitMQ DLX."""
    update_request_outcome = AsyncMock(return_value=False)
    monkeypatch.setattr(
        radius_coa_service,
        "update_request_outcome",
        update_request_outcome,
    )

    @asynccontextmanager
    async def fake_session():
        yield AsyncMock()

    monkeypatch.setattr(consumer_module, "get_async_session", fake_session)
    monkeypatch.setattr(consumer_module.asyncio, "sleep", AsyncMock())

    body = json.dumps(
        {
            "message_type": "GoEngineResult",
            "payload": {
                "task_id": "audit-never-visible",
                "success": True,
            },
        },
    ).encode()

    with pytest.raises(RuntimeError, match="audit-never-visible"):
        await CoAResultConsumer()._process_message(body)

    assert update_request_outcome.await_count == 5


@pytest.mark.asyncio
async def test_result_consumer_propagates_database_exception_to_dead_letter_path(
    monkeypatch,
):
    """A database exception must not be swallowed before RabbitMQ rejects it."""
    update_request_outcome = AsyncMock(side_effect=RuntimeError("db unavailable"))
    monkeypatch.setattr(
        radius_coa_service,
        "update_request_outcome",
        update_request_outcome,
    )

    @asynccontextmanager
    async def fake_session():
        yield AsyncMock()

    monkeypatch.setattr(consumer_module, "get_async_session", fake_session)

    body = json.dumps(
        {
            "message_type": "GoEngineResult",
            "payload": {
                "task_id": "audit-db-error",
                "success": True,
            },
        },
    ).encode()

    with pytest.raises(RuntimeError, match="db unavailable"):
        await CoAResultConsumer()._process_message(body)

    update_request_outcome.assert_awaited_once()
