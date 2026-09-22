"""Unit tests for ADR-0004 Fase 5 CoA dispatch idempotency key builder."""

from __future__ import annotations

from unittest.mock import AsyncMock

import pytest
from app.domains.radius.services.radius_coa_service import (
    build_dispatch_idempotency_key,
    radius_coa_service,
)
from pydantic import SecretStr


class TestBuildDispatchIdempotencyKey:
    def test_deterministic_for_same_inputs(self) -> None:
        kwargs = {
            "action": "disconnect",
            "nas_ip": "10.0.0.1",
            "session_id": "sess-1",
            "username": "user@example.com",
        }
        assert build_dispatch_idempotency_key(**kwargs) == (
            build_dispatch_idempotency_key(**kwargs)
        )

    def test_diverges_across_actions(self) -> None:
        base = {"nas_ip": "10.0.0.1", "session_id": "s", "username": "u"}
        disconnect = build_dispatch_idempotency_key(action="disconnect", **base)
        bandwidth = build_dispatch_idempotency_key(action="change_bandwidth", **base)
        quarantine = build_dispatch_idempotency_key(action="quarantine:20", **base)
        assert len({disconnect, bandwidth, quarantine}) == 3

    def test_diverges_across_targets_and_identities(self) -> None:
        a = build_dispatch_idempotency_key(
            action="disconnect",
            nas_ip="10.0.0.1",
            session_id="s",
        )
        b = build_dispatch_idempotency_key(
            action="disconnect",
            nas_ip="10.0.0.2",
            session_id="s",
        )
        c = build_dispatch_idempotency_key(
            action="disconnect",
            nas_ip="10.0.0.1",
            session_id="other",
        )
        d = build_dispatch_idempotency_key(
            action="disconnect",
            nas_ip="10.0.0.1",
            framed_ip="192.168.1.9",
        )
        assert len({a, b, c, d}) == 4

    def test_returns_none_without_any_identity(self) -> None:
        assert (
            build_dispatch_idempotency_key(action="disconnect", nas_ip="10.0.0.1")
            is None
        )

    def test_identity_fallback_precedence(self) -> None:
        with_session = build_dispatch_idempotency_key(
            action="disconnect",
            nas_ip="10.0.0.1",
            session_id="sess",
            framed_ip="192.168.1.9",
            calling_station_id="AA-BB",
            username="u",
        )
        without_session = build_dispatch_idempotency_key(
            action="disconnect",
            nas_ip="10.0.0.1",
            framed_ip="192.168.1.9",
            calling_station_id="AA-BB",
            username="u",
        )
        assert with_session != without_session


@pytest.mark.asyncio
async def test_change_bandwidth_key_includes_requested_rates(monkeypatch) -> None:
    """Different rate changes for one target must remain distinct operations."""
    send = AsyncMock(return_value=True)
    monkeypatch.setattr(radius_coa_service, "send_coa_request_async", send)

    common = {
        "nas_ip": "10.0.0.1",
        "secret": SecretStr("synthetic-secret"),
        "username": "user@example.com",
    }
    await radius_coa_service.change_bandwidth(
        **common,
        max_down_kbps=1024,
        max_up_kbps=512,
    )
    await radius_coa_service.change_bandwidth(
        **common,
        max_down_kbps=2048,
        max_up_kbps=1024,
    )

    first_call = send.await_args_list[0]
    second_call = send.await_args_list[1]
    assert first_call.kwargs["idempotency_key"] != second_call.kwargs["idempotency_key"]
