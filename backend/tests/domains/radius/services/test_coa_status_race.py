# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-02] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Cover terminal-status races, API idempotency replay, and
#               publish failure handling for direct CoA dispatch.
# REASON      : The dispatch-completion marker must not overwrite a terminal
#               result, retries must not re-publish, and broker failures must
#               remain auditable.
# RISK        : Without these guards, audit history can report SENT after the
#               NAS returned a terminal outcome or a retry can re-dispatch it.
# MITIGATION  : Tests use an in-memory session double and never touch shared data.
# TESTING     : Red phase failed on the missing API failure guard and key propagation;
#               the green phase remains required after implementation.
# APPROVAL    : Pending repository review.
# REF         : COA-AUDIT-RACE-CONDITION
# ============================================================

"""Regression tests for CoA dispatch/audit status ordering."""

from __future__ import annotations

from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import AsyncMock, MagicMock

import app.domains.radius.services.radius_coa_service as service_module
import pytest
from app.api.v1.endpoints import coa_api
from app.api.v1.endpoints.coa_api import CoABandwidthRequest, _DispatchReference
from app.domains.radius.models.coa_audit import CoAAudit, CoAStatus
from app.domains.radius.models.radius_models import RadAcct
from app.domains.radius.services.radius_coa_service import (
    build_dispatch_idempotency_key,
    radius_coa_service,
)
from fastapi import HTTPException
from pydantic import SecretStr
from sqlalchemy.exc import IntegrityError


class _FakeResult:
    def __init__(self, audit: CoAAudit | None) -> None:
        self._audit = audit

    def scalars(self) -> _FakeResult:
        return self

    def first(self) -> CoAAudit | None:
        return self._audit

    @property
    def rowcount(self) -> int:
        """Model the conditional SQL update used by the production guard."""
        return int(
            self._audit is not None and self._audit.status == CoAStatus.PENDING,
        )


class _FakeCollectionResult:
    def __init__(self, audits: list[CoAAudit]) -> None:
        self._audits = audits

    def scalars(self) -> _FakeCollectionResult:
        return self

    def all(self) -> list[CoAAudit]:
        return self._audits


class _FakeSession:
    def __init__(self) -> None:
        self.audit: CoAAudit | None = None

    def add(self, audit: CoAAudit) -> None:
        self.audit = audit

    async def commit(self) -> None:
        return None

    # [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Model rollback after a duplicate audit insert.
    # REASON  : The service must clear the failed transaction before replay lookup.
    # IMPACT  : CoA status-race test fixture only.
    # REF     : COA-API-IDEMPOTENCY-PUBLISH-FAILURE
    async def rollback(self) -> None:
        return None

    async def execute(self, _statement: Any) -> _FakeResult:
        return _FakeResult(self.audit)


class _DuplicateInsertSession(_FakeSession):
    """Raise once to model the database unique-index race."""

    def __init__(self) -> None:
        super().__init__()
        self._fail_commit = True

    async def commit(self) -> None:
        if self._fail_commit:
            self._fail_commit = False
            raise IntegrityError(
                "coa_audit insert",
                {},
                RuntimeError("duplicate idempotency key"),
            )


@asynccontextmanager
async def _session_scope(session: _FakeSession):
    yield session


@pytest.mark.asyncio
async def test_api_dispatch_does_not_regress_terminal_audit_status(monkeypatch):
    """A result received before SENT marking must remain terminal."""
    fake_session = _FakeSession()

    async def publish_and_complete(**_kwargs: Any) -> None:
        assert fake_session.audit is not None
        fake_session.audit.status = CoAStatus.SUCCESS
        fake_session.audit.latency_ms = 42.0

    monkeypatch.setattr(
        coa_api,
        "get_async_session",
        lambda: _session_scope(fake_session),
    )
    monkeypatch.setattr(
        coa_api,
        "send_to_go_engine",
        AsyncMock(side_effect=publish_and_complete),
    )

    await coa_api._audit_dispatch(
        username="race-api-user",
        nas_ip="192.0.2.10",
        request_type="change_bandwidth",
        task_id="race-api-task",
        queue="go.coa.generic",
        message=MagicMock(),
        attributes={},
    )

    assert fake_session.audit is not None
    assert fake_session.audit.status == CoAStatus.SUCCESS
    assert fake_session.audit.latency_ms == 42.0
    assert fake_session.audit.dispatched_at is None


@pytest.mark.asyncio
async def test_api_duplicate_idempotency_reuses_existing_audit(monkeypatch):
    """An exact duplicate must not publish a second Go Engine message."""
    attributes = {
        "User-Name": "replay-user",
        "WISPr-Bandwidth-Max-Down": 1_048_576,
        "WISPr-Bandwidth-Max-Up": 524_288,
    }
    fake_session = _FakeSession()
    fake_session.audit = CoAAudit(
        username="replay-user",
        nas_ip="192.0.2.16",
        request_type="change_bandwidth",
        attributes=attributes,
        status=CoAStatus.SUCCESS,
        request_id="original-replay-task",
        idempotency_key="replay-key",
        latency_ms=8.0,
    )
    publish = AsyncMock()
    monkeypatch.setattr(
        coa_api,
        "get_async_session",
        lambda: _session_scope(fake_session),
    )
    monkeypatch.setattr(coa_api, "send_to_go_engine", publish)

    dispatch = await coa_api._audit_dispatch(
        username="replay-user",
        nas_ip="192.0.2.16",
        request_type="change_bandwidth",
        task_id="duplicate-replay-task",
        queue="go.coa.generic",
        message=MagicMock(),
        attributes=attributes,
        idempotency_key="replay-key",
    )

    assert dispatch == _DispatchReference(
        task_id="original-replay-task",
        replayed=True,
        status=CoAStatus.SUCCESS,
        latency_ms=8.0,
        nas_ip="192.0.2.16",
    )
    publish.assert_not_awaited()


@pytest.mark.asyncio
async def test_api_duplicate_idempotency_rejects_payload_mismatch(monkeypatch):
    """A key reused for a different payload must remain a conflict."""
    fake_session = _FakeSession()
    fake_session.audit = CoAAudit(
        username="replay-user",
        nas_ip="192.0.2.17",
        request_type="change_vlan",
        attributes={"Tunnel-Private-Group-Id": "20"},
        status=CoAStatus.SUCCESS,
        request_id="original-vlan-task",
        idempotency_key="shared-key",
    )
    publish = AsyncMock()
    monkeypatch.setattr(
        coa_api,
        "get_async_session",
        lambda: _session_scope(fake_session),
    )
    monkeypatch.setattr(coa_api, "send_to_go_engine", publish)

    with pytest.raises(HTTPException) as raised:
        await coa_api._audit_dispatch(
            username="replay-user",
            nas_ip="192.0.2.17",
            request_type="change_vlan",
            task_id="mismatched-replay-task",
            queue="go.coa.generic",
            message=MagicMock(),
            attributes={"Tunnel-Private-Group-Id": "30"},
            idempotency_key="shared-key",
        )

    assert raised.value.status_code == 409
    publish.assert_not_awaited()


@pytest.mark.asyncio
async def test_api_duplicate_integrity_race_replays_winning_audit(monkeypatch):
    """The unique-index loser must reload and reuse the winning audit row."""
    attributes = {
        "User-Name": "race-replay-user",
        "Tunnel-Private-Group-Id": "50",
    }
    insert_session = _DuplicateInsertSession()
    winning_session = _FakeSession()
    winning_session.audit = CoAAudit(
        username="race-replay-user",
        nas_ip="192.0.2.21",
        request_type="change_vlan",
        attributes=attributes,
        status=CoAStatus.SUCCESS,
        request_id="winning-task",
        idempotency_key="race-key",
        latency_ms=5.0,
    )
    sessions = iter(
        [
            _session_scope(insert_session),
            _session_scope(winning_session),
        ],
    )
    publish = AsyncMock()
    monkeypatch.setattr(coa_api, "get_async_session", lambda: next(sessions))
    monkeypatch.setattr(coa_api, "send_to_go_engine", publish)

    dispatch = await coa_api._audit_dispatch(
        username="race-replay-user",
        nas_ip="192.0.2.21",
        request_type="change_vlan",
        task_id="losing-task",
        queue="go.coa.generic",
        message=MagicMock(),
        attributes=attributes,
        idempotency_key="race-key",
    )

    assert dispatch.task_id == "winning-task"
    assert dispatch.replayed is True
    publish.assert_not_awaited()


@pytest.mark.asyncio
async def test_replay_falls_back_to_terminal_audit_when_result_is_missing(monkeypatch):
    """A terminal audit remains replayable after Redis result expiry."""
    fake_session = _FakeSession()
    fake_session.audit = CoAAudit(
        username="expired-result-user",
        nas_ip="192.0.2.18",
        request_type="change_vlan",
        attributes={"Tunnel-Private-Group-Id": "40"},
        status=CoAStatus.SUCCESS,
        request_id="expired-result-task",
        idempotency_key="expired-result-key",
        latency_ms=11.0,
    )
    monkeypatch.setattr(
        coa_api,
        "get_async_session",
        lambda: _session_scope(fake_session),
    )
    wait = AsyncMock(return_value=None)
    monkeypatch.setattr(coa_api, "wait_for_result", wait)

    result, current = await coa_api._wait_for_dispatch_result(
        _DispatchReference(
            task_id="expired-result-task",
            replayed=True,
            status=CoAStatus.PENDING,
        ),
        "go.coa.results",
    )

    assert result == {"success": True, "latency_ms": 11.0}
    assert current.status == CoAStatus.SUCCESS
    wait.assert_awaited_once()


# [DATE: 2026-09-02] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add regression coverage for fresh-request audit fallback and
#           disconnect-session fingerprint comparison.
# REASON  : Redis result expiry must not turn a terminal audit into a timeout;
#           legacy disconnect audits must not accept a changed session identity.
# IMPACT  : CoA API idempotency and durable audit replay tests only.
# REF     : COA-API-IDEMPOTENCY-PUBLISH-FAILURE


@pytest.mark.asyncio
async def test_fresh_dispatch_falls_back_to_terminal_audit_when_result_is_missing(
    monkeypatch,
):
    """A fresh dispatch also returns terminal durable state after cache expiry."""
    fake_session = _FakeSession()
    fake_session.audit = CoAAudit(
        username="fresh-expired-result-user",
        nas_ip="192.0.2.23",
        request_type="change_vlan",
        attributes={"Tunnel-Private-Group-Id": "60"},
        status=CoAStatus.SUCCESS,
        request_id="fresh-expired-result-task",
        latency_ms=12.0,
    )
    monkeypatch.setattr(
        coa_api,
        "get_async_session",
        lambda: _session_scope(fake_session),
    )
    monkeypatch.setattr(coa_api, "wait_for_result", AsyncMock(return_value=None))

    result, current = await coa_api._wait_for_dispatch_result(
        _DispatchReference(
            task_id="fresh-expired-result-task",
            status=CoAStatus.PENDING,
        ),
        "go.coa.results",
    )

    assert result == {"success": True, "latency_ms": 12.0}
    assert current.status == CoAStatus.SUCCESS
    assert current.replayed is False


@pytest.mark.asyncio
async def test_result_cache_miss_retries_durable_audit_until_terminal(
    monkeypatch,
):
    """A delayed consumer commit is observed during the bounded audit grace period."""
    terminal_audit = CoAAudit(
        username="delayed-audit-user",
        nas_ip="192.0.2.43",
        request_type="change_vlan",
        attributes={"Tunnel-Private-Group-Id": "80"},
        status=CoAStatus.SUCCESS,
        request_id="delayed-audit-task",
        latency_ms=14.0,
    )
    load_audit = AsyncMock(side_effect=[None, terminal_audit])
    monkeypatch.setattr(coa_api, "_load_audit_by_request_id", load_audit)
    monkeypatch.setattr(coa_api, "wait_for_result", AsyncMock(return_value=None))
    monkeypatch.setattr(coa_api.asyncio, "sleep", AsyncMock())

    result, current = await coa_api._wait_for_dispatch_result(
        _DispatchReference(task_id="delayed-audit-task", status=CoAStatus.PENDING),
        "go.coa.results",
    )

    assert result == {"success": True, "latency_ms": 14.0}
    assert current.status == CoAStatus.SUCCESS
    assert load_audit.await_count == 2


def test_disconnect_fingerprint_rejects_changed_legacy_audit() -> None:
    """A legacy row without a marker must still compare session identity."""
    audit = CoAAudit(
        username="disconnect-fingerprint-user",
        nas_ip="192.0.2.24",
        request_type="disconnect",
        attributes={
            "User-Name": "disconnect-fingerprint-user",
            "Acct-Session-Id": "old-session",
            "Framed-IP-Address": "192.0.2.25",
            "Calling-Station-Id": "AA-BB-CC-00-11-22",
        },
        status=CoAStatus.SUCCESS,
        request_id="disconnect-fingerprint-task",
        idempotency_key="disconnect-fingerprint-key",
    )

    assert not coa_api._audit_matches_dispatch(
        audit,
        username="disconnect-fingerprint-user",
        nas_ip="192.0.2.24",
        request_type="disconnect",
        attributes={},
        compare_attributes=False,
        fingerprint={
            "User-Name": "disconnect-fingerprint-user",
            "Acct-Session-Id": "new-session",
            "Framed-IP-Address": "192.0.2.25",
            "Calling-Station-Id": "AA-BB-CC-00-11-22",
        },
    )


def test_disconnect_legacy_audit_without_marker_is_rejected_when_matching() -> None:
    """Pre-fingerprint disconnect rows cannot prove durable replay identity."""
    audit = CoAAudit(
        username="legacy-exact-user",
        nas_ip="192.0.2.34",
        request_type="disconnect",
        attributes={
            "User-Name": "legacy-exact-user",
            "Acct-Session-Id": "legacy-session",
            "Framed-IP-Address": "192.0.2.35",
            "Calling-Station-Id": "AA-BB-CC-34-34-34",
        },
        status=CoAStatus.SUCCESS,
        request_id="legacy-exact-task",
        idempotency_key="legacy-exact-key",
    )

    assert not coa_api._audit_matches_dispatch(
        audit,
        username="legacy-exact-user",
        nas_ip="192.0.2.34",
        request_type="disconnect",
        attributes={},
        fingerprint={
            "User-Name": "legacy-exact-user",
            "Acct-Session-Id": "legacy-session",
            "Framed-IP-Address": "192.0.2.35",
            "Calling-Station-Id": "AA-BB-CC-34-34-34",
        },
    )


@pytest.mark.asyncio
async def test_disconnect_replay_rejects_legacy_audit_without_current_session(
    monkeypatch,
):
    """A missing current session cannot validate a legacy PoD fingerprint."""
    fake_session = _FakeSession()
    fake_session.audit = CoAAudit(
        username="missing-session-user",
        nas_ip="192.0.2.29",
        request_type="disconnect",
        attributes={
            "User-Name": "missing-session-user",
            "Acct-Session-Id": "old-session",
        },
        status=CoAStatus.SUCCESS,
        request_id="missing-session-task",
        idempotency_key="missing-session-key",
    )
    monkeypatch.setattr(
        coa_api,
        "get_async_session",
        lambda: _session_scope(fake_session),
    )

    with pytest.raises(HTTPException) as raised:
        await coa_api._preflight_replay(
            idempotency_key="missing-session-key",
            username="missing-session-user",
            nas_ip_input=None,
            request_type="disconnect",
            attributes={},
        )

    assert raised.value.status_code == 409


@pytest.mark.asyncio
async def test_disconnect_replay_accepts_durable_fingerprint_without_current_session(
    monkeypatch,
):
    """A terminal PoD can replay after its active session has been cleaned up."""
    fake_session = _FakeSession()
    fake_session.audit = CoAAudit(
        username="unverifiable-session-user",
        nas_ip="192.0.2.31",
        request_type="disconnect",
        attributes={
            "_idempotency": {
                "User-Name": "unverifiable-session-user",
                "Acct-Session-Id": "old-session",
                "Framed-IP-Address": "192.0.2.32",
                "Calling-Station-Id": "AA-BB-CC-31-31-31",
            },
        },
        status=CoAStatus.SUCCESS,
        request_id="unverifiable-session-task",
        idempotency_key="unverifiable-session-key",
    )
    monkeypatch.setattr(
        coa_api,
        "get_async_session",
        lambda: _session_scope(fake_session),
    )

    replay = await coa_api._preflight_replay(
        idempotency_key="unverifiable-session-key",
        username="unverifiable-session-user",
        nas_ip_input=None,
        request_type="disconnect",
        attributes={},
    )

    assert replay is not None
    assert replay.task_id == "unverifiable-session-task"


@pytest.mark.asyncio
async def test_no_header_disconnect_replay_finds_session_scoped_audit_after_cleanup(
    monkeypatch,
):
    """A generated PoD key can be recovered from its durable fingerprint."""
    fingerprint = {
        "User-Name": "generated-cleanup-user",
        "Acct-Session-Id": "generated-session",
        "Framed-IP-Address": "192.0.2.40",
        "Calling-Station-Id": "AA-BB-CC-40-40-40",
    }
    audit = CoAAudit(
        username="generated-cleanup-user",
        nas_ip="192.0.2.41",
        request_type="disconnect",
        attributes={"_idempotency": fingerprint},
        status=CoAStatus.SUCCESS,
        request_id="generated-cleanup-task",
        idempotency_key=build_dispatch_idempotency_key(
            action="disconnect",
            nas_ip="192.0.2.41",
            session_id="generated-session",
            framed_ip="192.0.2.40",
            calling_station_id="AA-BB-CC-40-40-40",
            username="generated-cleanup-user",
        ),
    )
    fake_session = _FakeSession()
    monkeypatch.setattr(
        coa_api,
        "get_async_session",
        lambda: _session_scope(fake_session),
    )
    fake_session.execute = AsyncMock(
        return_value=_FakeCollectionResult([audit]),
    )

    replay = await coa_api._preflight_disconnect_replay_without_active_session(
        username="generated-cleanup-user",
        nas_ip_input=None,
    )

    assert replay is not None
    assert replay.task_id == "generated-cleanup-task"
    assert replay.nas_ip == "192.0.2.41"


@pytest.mark.asyncio
async def test_no_header_disconnect_replay_ignores_expired_audit(monkeypatch):
    """Cleanup fallback must not select an audit outside the retry grace period."""
    fingerprint = {
        "User-Name": "expired-cleanup-user",
        "Acct-Session-Id": "expired-session",
        "Framed-IP-Address": "192.0.2.44",
        "Calling-Station-Id": "AA-BB-CC-44-44-44",
    }
    audit = CoAAudit(
        username="expired-cleanup-user",
        nas_ip="192.0.2.45",
        request_type="disconnect",
        attributes={"_idempotency": fingerprint},
        status=CoAStatus.SUCCESS,
        request_id="expired-cleanup-task",
        idempotency_key=build_dispatch_idempotency_key(
            action="disconnect",
            nas_ip="192.0.2.45",
            session_id="expired-session",
            framed_ip="192.0.2.44",
            calling_station_id="AA-BB-CC-44-44-44",
            username="expired-cleanup-user",
        ),
        created_at=datetime.now(UTC) - timedelta(minutes=6),
    )
    fake_session = _FakeSession()
    monkeypatch.setattr(
        coa_api,
        "get_async_session",
        lambda: _session_scope(fake_session),
    )
    fake_session.execute = AsyncMock(
        return_value=_FakeCollectionResult([audit]),
    )

    replay = await coa_api._preflight_disconnect_replay_without_active_session(
        username="expired-cleanup-user",
        nas_ip_input=None,
    )

    assert replay is None


@pytest.mark.asyncio
async def test_no_header_disconnect_replay_rejects_recent_legacy_audit(monkeypatch):
    """A recent legacy PoD audit cannot safely identify a replacement session."""
    audit = CoAAudit(
        username="legacy-cleanup-user",
        nas_ip="192.0.2.55",
        request_type="disconnect",
        attributes={
            "User-Name": "legacy-cleanup-user",
            "Acct-Session-Id": "legacy-session",
        },
        status=CoAStatus.SUCCESS,
        request_id="legacy-cleanup-task",
        idempotency_key="legacy-cleanup-key",
        created_at=datetime.now(UTC),
    )
    fake_session = _FakeSession()
    monkeypatch.setattr(
        coa_api,
        "get_async_session",
        lambda: _session_scope(fake_session),
    )
    fake_session.execute = AsyncMock(
        return_value=_FakeCollectionResult([audit]),
    )

    with pytest.raises(HTTPException) as raised:
        await coa_api._preflight_disconnect_replay_without_active_session(
            username="legacy-cleanup-user",
            nas_ip_input=None,
        )

    assert raised.value.status_code == 409


@pytest.mark.asyncio
async def test_no_header_disconnect_replay_fails_closed_for_ambiguous_audits(
    monkeypatch,
):
    """Two recent session candidates cannot be safely replayed without a key."""
    first_fingerprint = {
        "User-Name": "ambiguous-cleanup-user",
        "Acct-Session-Id": "first-session",
        "Framed-IP-Address": "192.0.2.46",
        "Calling-Station-Id": "AA-BB-CC-46-46-46",
    }
    second_fingerprint = {
        "User-Name": "ambiguous-cleanup-user",
        "Acct-Session-Id": "second-session",
        "Framed-IP-Address": "192.0.2.47",
        "Calling-Station-Id": "AA-BB-CC-47-47-47",
    }

    def make_audit(
        fingerprint: dict[str, str],
        nas_ip: str,
        request_id: str,
    ) -> CoAAudit:
        return CoAAudit(
            username="ambiguous-cleanup-user",
            nas_ip=nas_ip,
            request_type="disconnect",
            attributes={"_idempotency": fingerprint},
            status=CoAStatus.SUCCESS,
            request_id=request_id,
            idempotency_key=build_dispatch_idempotency_key(
                action="disconnect",
                nas_ip=nas_ip,
                session_id=fingerprint["Acct-Session-Id"],
                framed_ip=fingerprint["Framed-IP-Address"],
                calling_station_id=fingerprint["Calling-Station-Id"],
                username=fingerprint["User-Name"],
            ),
        )

    fake_session = _FakeSession()
    monkeypatch.setattr(
        coa_api,
        "get_async_session",
        lambda: _session_scope(fake_session),
    )
    fake_session.execute = AsyncMock(
        return_value=_FakeCollectionResult(
            [
                make_audit(first_fingerprint, "192.0.2.48", "first-task"),
                make_audit(second_fingerprint, "192.0.2.49", "second-task"),
            ],
        ),
    )

    with pytest.raises(HTTPException) as raised:
        await coa_api._preflight_disconnect_replay_without_active_session(
            username="ambiguous-cleanup-user",
            nas_ip_input=None,
        )

    assert raised.value.status_code == 409


@pytest.mark.asyncio
async def test_disconnect_api_replays_generated_audit_after_session_cleanup(
    monkeypatch,
):
    """The route replays a generated audit instead of returning a stale 404."""
    query_result = MagicMock()
    query_result.scalars.return_value.first.return_value = None
    session = MagicMock()
    session.execute = AsyncMock(return_value=query_result)
    replay = _DispatchReference(
        task_id="generated-route-cleanup-task",
        replayed=True,
        status=CoAStatus.SUCCESS,
        latency_ms=21.0,
        nas_ip="192.0.2.42",
    )
    primary_preflight = AsyncMock(return_value=None)
    cleanup_preflight = AsyncMock(return_value=replay)
    monkeypatch.setattr(coa_api, "_preflight_replay", primary_preflight)
    monkeypatch.setattr(
        coa_api,
        "_preflight_disconnect_replay_without_active_session",
        cleanup_preflight,
    )
    monkeypatch.setattr(
        coa_api,
        "_resolve_nas_context",
        AsyncMock(side_effect=AssertionError("cleanup replay must not resolve NAS")),
    )
    monkeypatch.setattr(
        coa_api,
        "_audit_dispatch",
        AsyncMock(side_effect=AssertionError("cleanup replay must not publish")),
    )

    result = await coa_api.disconnect_user(
        coa_api.DisconnectRequest(username="generated-cleanup-user"),
        session,
    )

    assert result["success"] is True
    primary_preflight.assert_awaited_once()
    cleanup_preflight.assert_awaited_once_with(
        username="generated-cleanup-user",
        nas_ip_input=None,
    )


@pytest.mark.asyncio
async def test_disconnect_api_rejects_cleanup_replay_for_reconnected_session(
    monkeypatch,
):
    """A stale no-header retry must not disconnect a replacement session."""
    active_session = MagicMock(spec=RadAcct)
    active_session.acctsessionid = "replacement-session"
    active_session.framedipaddress = "192.0.2.52"
    active_session.callingstationid = "AA-BB-CC-52-52-52"
    active_session.nasipaddress = "192.0.2.53"
    query_result = MagicMock()
    query_result.scalars.return_value.first.return_value = active_session
    session = MagicMock()
    session.execute = AsyncMock(return_value=query_result)
    primary_preflight = AsyncMock(return_value=None)
    cleanup_preflight = AsyncMock(
        return_value=_DispatchReference(
            task_id="old-session-disconnect-task",
            replayed=True,
            status=CoAStatus.SUCCESS,
            nas_ip="192.0.2.54",
        ),
    )
    resolve_nas = AsyncMock(
        side_effect=AssertionError("stale retry must not resolve or publish"),
    )
    audit_dispatch = AsyncMock(
        side_effect=AssertionError("stale retry must not publish"),
    )
    monkeypatch.setattr(coa_api, "_preflight_replay", primary_preflight)
    monkeypatch.setattr(
        coa_api,
        "_preflight_disconnect_replay_without_active_session",
        cleanup_preflight,
    )
    monkeypatch.setattr(coa_api, "_resolve_nas_context", resolve_nas)
    monkeypatch.setattr(coa_api, "_audit_dispatch", audit_dispatch)

    with pytest.raises(HTTPException) as raised:
        await coa_api.disconnect_user(
            coa_api.DisconnectRequest(username="reconnected-cleanup-user"),
            session,
        )

    assert raised.value.status_code == 409
    cleanup_preflight.assert_awaited_once_with(
        username="reconnected-cleanup-user",
        nas_ip_input=None,
    )
    resolve_nas.assert_not_awaited()
    audit_dispatch.assert_not_awaited()


@pytest.mark.asyncio
async def test_disconnect_replay_preflight_receives_current_session_fingerprint(
    monkeypatch,
):
    """Auto-target retries pass current disconnect identity to replay checks."""
    active_session = MagicMock(spec=RadAcct)
    active_session.acctsessionid = "session-42"
    active_session.framedipaddress = "192.0.2.26"
    active_session.callingstationid = "AA-BB-CC-42-42-42"
    active_session.nasipaddress = "192.0.2.27"

    query_result = MagicMock()
    query_result.scalars.return_value.first.return_value = active_session
    session = MagicMock()
    session.execute = AsyncMock(return_value=query_result)

    replay = _DispatchReference(
        task_id="disconnect-preflight-task",
        replayed=True,
        status=CoAStatus.SUCCESS,
        latency_ms=18.0,
        nas_ip="192.0.2.27",
    )
    preflight = AsyncMock(return_value=replay)
    monkeypatch.setattr(coa_api, "_preflight_replay", preflight)
    monkeypatch.setattr(
        coa_api,
        "_resolve_nas_context",
        AsyncMock(side_effect=AssertionError("replay must not resolve NAS")),
    )
    monkeypatch.setattr(
        coa_api,
        "_audit_dispatch",
        AsyncMock(side_effect=AssertionError("replay must not publish")),
    )

    result = await coa_api.disconnect_user(
        coa_api.DisconnectRequest(username="disconnect-fingerprint-user"),
        session,
    )

    assert result["success"] is True
    assert preflight.await_args is not None
    assert preflight.await_args.kwargs["fingerprint"] == {
        "User-Name": "disconnect-fingerprint-user",
        "Acct-Session-Id": "session-42",
        "Framed-IP-Address": "192.0.2.26",
        "Calling-Station-Id": "AA-BB-CC-42-42-42",
    }
    assert preflight.await_args.kwargs["idempotency_key"] == (
        build_dispatch_idempotency_key(
            action="disconnect",
            nas_ip="192.0.2.27",
            session_id="session-42",
            framed_ip="192.0.2.26",
            calling_station_id="AA-BB-CC-42-42-42",
            username="disconnect-fingerprint-user",
        )
    )


@pytest.mark.asyncio
async def test_bandwidth_api_replays_terminal_audit_response_without_waiting(
    monkeypatch,
):
    """An exact duplicate returns the durable success without polling Redis."""
    monkeypatch.setattr(
        coa_api,
        "_preflight_replay",
        AsyncMock(
            return_value=_DispatchReference(
                task_id="original-terminal-task",
                replayed=True,
                status=CoAStatus.SUCCESS,
                latency_ms=13.0,
                nas_ip="192.0.2.19",
            ),
        ),
    )
    wait = AsyncMock(side_effect=AssertionError("terminal replay must not wait"))
    monkeypatch.setattr(coa_api, "wait_for_result", wait)

    result = await coa_api.change_bandwidth_live(
        CoABandwidthRequest(
            username="terminal-replay-user",
            nas_ip="192.0.2.19",
            max_down_kbps=2048,
            max_up_kbps=1024,
        ),
        MagicMock(),
    )

    assert result["success"] is True
    assert result["latency_ms"] == 13.0
    wait.assert_not_awaited()


@pytest.mark.asyncio
async def test_bandwidth_api_replays_publish_failure_without_republishing(
    monkeypatch,
):
    """A replayed broker failure keeps its original 503 response contract."""
    monkeypatch.setattr(
        coa_api,
        "_preflight_replay",
        AsyncMock(
            return_value=_DispatchReference(
                task_id="original-publish-failure-task",
                replayed=True,
                status=CoAStatus.FAILED,
                error_message="Go Engine publish failed (RuntimeError)",
                nas_ip="192.0.2.20",
            ),
        ),
    )
    wait = AsyncMock(side_effect=AssertionError("terminal replay must not wait"))
    monkeypatch.setattr(coa_api, "wait_for_result", wait)

    with pytest.raises(HTTPException) as raised:
        await coa_api.change_bandwidth_live(
            CoABandwidthRequest(
                username="publish-replay-user",
                nas_ip="192.0.2.20",
                max_down_kbps=2048,
                max_up_kbps=1024,
            ),
            MagicMock(),
        )

    assert raised.value.status_code == 503
    assert raised.value.detail == "CoA dispatch unavailable; request was not published."
    wait.assert_not_awaited()


@pytest.mark.asyncio
async def test_auto_target_replay_reuses_original_nas_without_resolution(monkeypatch):
    """Retries without nas_ip must not re-resolve mutable session state."""
    replay = _DispatchReference(
        task_id="auto-target-task",
        replayed=True,
        status=CoAStatus.SUCCESS,
        latency_ms=17.0,
        nas_ip="192.0.2.22",
    )
    preflight = AsyncMock(return_value=replay)
    monkeypatch.setattr(coa_api, "_preflight_replay", preflight)
    monkeypatch.setattr(
        coa_api,
        "_resolve_nas_context",
        AsyncMock(side_effect=AssertionError("replay must not resolve NAS")),
    )
    monkeypatch.setattr(
        coa_api,
        "_audit_dispatch",
        AsyncMock(side_effect=AssertionError("replay must not publish")),
    )

    result = await coa_api.change_bandwidth_live(
        CoABandwidthRequest(
            username="auto-target-user",
            max_down_kbps=4096,
            max_up_kbps=2048,
        ),
        MagicMock(),
        "auto-target-client-key",
    )

    assert result["success"] is True
    assert "192.0.2.22" in result["message"]
    preflight.assert_awaited_once()


@pytest.mark.asyncio
async def test_auto_target_generated_key_tracks_active_session_identity(monkeypatch):
    """Generated auto-target keys must diverge when the active session changes."""
    first_session = MagicMock(spec=RadAcct)
    first_session.acctsessionid = "session-first"
    first_session.framedipaddress = "192.0.2.35"
    first_session.callingstationid = "AA-BB-CC-35-35-35"
    first_session.nasipaddress = "192.0.2.36"
    second_session = MagicMock(spec=RadAcct)
    second_session.acctsessionid = "session-second"
    second_session.framedipaddress = "192.0.2.37"
    second_session.callingstationid = "AA-BB-CC-37-37-37"
    second_session.nasipaddress = "192.0.2.38"

    first_result = MagicMock()
    first_result.scalars.return_value.first.return_value = first_session
    second_result = MagicMock()
    second_result.scalars.return_value.first.return_value = second_session
    session = MagicMock()
    session.execute = AsyncMock(side_effect=[first_result, second_result])

    monkeypatch.setattr(coa_api, "_preflight_replay", AsyncMock(return_value=None))
    monkeypatch.setattr(
        coa_api,
        "_resolve_nas_context",
        AsyncMock(
            side_effect=[
                ("192.0.2.36", "synthetic-secret"),
                ("192.0.2.38", "synthetic-secret"),
            ],
        ),
    )
    dispatch = AsyncMock(
        side_effect=[
            _DispatchReference(task_id="first-auto-task"),
            _DispatchReference(task_id="second-auto-task"),
        ],
    )
    monkeypatch.setattr(coa_api, "_audit_dispatch", dispatch)
    monkeypatch.setattr(
        coa_api,
        "wait_for_result",
        AsyncMock(return_value={"success": True}),
    )
    request = CoABandwidthRequest(
        username="auto-key-user",
        max_down_kbps=4096,
        max_up_kbps=2048,
    )

    await coa_api.change_bandwidth_live(request, session)
    await coa_api.change_bandwidth_live(request, session)

    first_key = dispatch.await_args_list[0].kwargs["idempotency_key"]
    second_key = dispatch.await_args_list[1].kwargs["idempotency_key"]
    assert first_key != second_key


@pytest.mark.asyncio
async def test_service_dispatch_does_not_regress_terminal_audit_status(monkeypatch):
    """The shared service path must preserve an early terminal result too."""
    fake_session = _FakeSession()

    async def publish_and_complete(**_kwargs: Any) -> None:
        assert fake_session.audit is not None
        fake_session.audit.status = CoAStatus.FAILED
        fake_session.audit.error_message = "synthetic NAS rejection"

    monkeypatch.setattr(
        "app.core.db.get_async_session",
        lambda: _session_scope(fake_session),
    )
    monkeypatch.setattr(
        service_module,
        "send_to_go_engine",
        AsyncMock(side_effect=publish_and_complete),
    )

    sent = await radius_coa_service.send_coa_request_async(
        nas_ip="192.0.2.11",
        secret=SecretStr("synthetic-secret"),
        task_id="race-service-task",
        attributes={},
        username="race-service-user",
        request_type="change_bandwidth",
    )

    assert sent is True
    assert fake_session.audit is not None
    assert fake_session.audit.status == CoAStatus.FAILED
    assert fake_session.audit.error_message == "synthetic NAS rejection"
    assert fake_session.audit.dispatched_at is None


@pytest.mark.asyncio
async def test_service_publish_failure_does_not_regress_terminal_audit_status(
    monkeypatch,
):
    """A publish exception must not overwrite a terminal result already stored."""
    fake_session = _FakeSession()

    async def publish_and_fail(**_kwargs: Any) -> None:
        assert fake_session.audit is not None
        fake_session.audit.status = CoAStatus.SUCCESS
        raise RuntimeError("synthetic publish race")

    monkeypatch.setattr(
        "app.core.db.get_async_session",
        lambda: _session_scope(fake_session),
    )
    monkeypatch.setattr(
        service_module,
        "send_to_go_engine",
        AsyncMock(side_effect=publish_and_fail),
    )

    sent = await radius_coa_service.send_coa_request_async(
        nas_ip="192.0.2.15",
        secret=SecretStr("synthetic-secret"),
        task_id="race-service-publish-failure-task",
        attributes={},
        username="race-service-publish-failure-user",
        request_type="change_bandwidth",
    )

    assert sent is False
    assert fake_session.audit is not None
    assert fake_session.audit.status == CoAStatus.SUCCESS


@pytest.mark.asyncio
async def test_service_duplicate_idempotency_reuses_successful_audit(monkeypatch):
    """A service duplicate must report the original success without publishing."""
    insert_session = _DuplicateInsertSession()
    winning_session = _FakeSession()
    winning_session.audit = CoAAudit(
        username="service-replay-user",
        nas_ip="192.0.2.28",
        request_type="change_bandwidth",
        attributes={"list": []},
        status=CoAStatus.SUCCESS,
        request_id="service-winning-task",
        idempotency_key="service-replay-key",
    )
    sessions = iter(
        [
            _session_scope(insert_session),
            _session_scope(winning_session),
        ],
    )
    publish = AsyncMock()
    monkeypatch.setattr(
        "app.core.db.get_async_session",
        lambda: next(sessions),
    )
    monkeypatch.setattr(service_module, "send_to_go_engine", publish)

    sent = await radius_coa_service.send_coa_request_async(
        nas_ip="192.0.2.28",
        secret=SecretStr("synthetic-secret"),
        task_id="service-losing-task",
        attributes=[],
        username="service-replay-user",
        request_type="change_bandwidth",
        idempotency_key="service-replay-key",
    )

    assert sent is True
    publish.assert_not_awaited()


@pytest.mark.asyncio
async def test_service_duplicate_pending_audit_is_not_reported_as_sent(monkeypatch):
    """An in-flight winner must not be reported as a completed service send."""
    insert_session = _DuplicateInsertSession()
    winning_session = _FakeSession()
    winning_session.audit = CoAAudit(
        username="service-pending-user",
        nas_ip="192.0.2.30",
        request_type="change_bandwidth",
        attributes={"list": []},
        status=CoAStatus.PENDING,
        request_id="service-pending-task",
        idempotency_key="service-pending-key",
    )
    sessions = iter(
        [
            _session_scope(insert_session),
            _session_scope(winning_session),
        ],
    )
    publish = AsyncMock()
    monkeypatch.setattr(
        "app.core.db.get_async_session",
        lambda: next(sessions),
    )
    monkeypatch.setattr(service_module, "send_to_go_engine", publish)

    sent = await radius_coa_service.send_coa_request_async(
        nas_ip="192.0.2.30",
        secret=SecretStr("synthetic-secret"),
        task_id="service-pending-loser-task",
        attributes=[],
        username="service-pending-user",
        request_type="change_bandwidth",
        idempotency_key="service-pending-key",
    )

    assert sent is False
    publish.assert_not_awaited()


@pytest.mark.asyncio
async def test_api_dispatch_returns_structured_error_when_publish_fails(monkeypatch):
    """A broker failure must fail the audit and return a stable API error."""
    fake_session = _FakeSession()

    monkeypatch.setattr(
        coa_api,
        "get_async_session",
        lambda: _session_scope(fake_session),
    )
    monkeypatch.setattr(
        coa_api,
        "send_to_go_engine",
        AsyncMock(side_effect=RuntimeError("synthetic broker failure")),
    )
    mark_failed = AsyncMock(return_value=True)
    monkeypatch.setattr(coa_api, "mark_audit_failed", mark_failed)

    with pytest.raises(HTTPException) as raised:
        await coa_api._audit_dispatch(
            username="publish-failure-user",
            nas_ip="192.0.2.12",
            request_type="change_bandwidth",
            task_id="publish-failure-task",
            queue="go.coa.generic",
            message=MagicMock(),
            attributes={},
        )

    assert raised.value.status_code == 503
    assert raised.value.detail == "CoA dispatch unavailable; request was not published."
    mark_failed.assert_awaited_once_with(
        session=fake_session,
        request_id="publish-failure-task",
        error_message="Go Engine publish failed (RuntimeError)",
    )


@pytest.mark.asyncio
async def test_api_non_duplicate_integrity_error_fails_closed(monkeypatch):
    """A constraint error without a winning audit is not reported as a duplicate."""
    insert_session = _DuplicateInsertSession()
    empty_session = _FakeSession()
    sessions = iter(
        [
            _session_scope(insert_session),
            _session_scope(empty_session),
        ],
    )
    publish = AsyncMock()
    monkeypatch.setattr(coa_api, "get_async_session", lambda: next(sessions))
    monkeypatch.setattr(coa_api, "send_to_go_engine", publish)

    with pytest.raises(HTTPException) as raised:
        await coa_api._audit_dispatch(
            username="integrity-error-user",
            nas_ip="192.0.2.33",
            request_type="change_vlan",
            task_id="integrity-error-task",
            queue="go.coa.generic",
            message=MagicMock(),
            attributes={"Tunnel-Private-Group-Id": "70"},
            idempotency_key="integrity-error-key",
        )

    assert raised.value.status_code == 503
    assert raised.value.detail == (
        "Audit persistence constraint rejected dispatch; request was not published."
    )
    publish.assert_not_awaited()


@pytest.mark.asyncio
async def test_bandwidth_api_uses_stable_generated_idempotency_key(monkeypatch):
    """Retries of the same API payload must reuse its audit idempotency key."""
    monkeypatch.setattr(
        coa_api,
        "_resolve_nas_context",
        AsyncMock(return_value=("192.0.2.13", "synthetic-secret")),
    )
    dispatch = AsyncMock(
        return_value=_DispatchReference(task_id="stable-idempotency-task"),
    )
    monkeypatch.setattr(coa_api, "_audit_dispatch", dispatch)
    monkeypatch.setattr(coa_api, "_preflight_replay", AsyncMock(return_value=None))
    monkeypatch.setattr(
        coa_api,
        "wait_for_result",
        AsyncMock(return_value={"success": True, "latency_ms": 4.0}),
    )
    request = CoABandwidthRequest(
        username="stable-idempotency-user",
        nas_ip="192.0.2.13",
        max_down_kbps=1024,
        max_up_kbps=512,
    )

    await coa_api.change_bandwidth_live(request, MagicMock())
    await coa_api.change_bandwidth_live(request, MagicMock())

    first_key = dispatch.await_args_list[0].kwargs["idempotency_key"]
    second_key = dispatch.await_args_list[1].kwargs["idempotency_key"]
    assert first_key == second_key
    assert first_key


@pytest.mark.asyncio
async def test_bandwidth_api_preserves_client_idempotency_key(monkeypatch):
    """A caller-provided key remains the contract-level retry identity."""
    monkeypatch.setattr(
        coa_api,
        "_resolve_nas_context",
        AsyncMock(return_value=("192.0.2.14", "synthetic-secret")),
    )
    dispatch = AsyncMock(
        return_value=_DispatchReference(task_id="client-idempotency-task"),
    )
    monkeypatch.setattr(coa_api, "_audit_dispatch", dispatch)
    monkeypatch.setattr(coa_api, "_preflight_replay", AsyncMock(return_value=None))
    monkeypatch.setattr(
        coa_api,
        "wait_for_result",
        AsyncMock(return_value={"success": True}),
    )
    request = CoABandwidthRequest(
        username="client-idempotency-user",
        nas_ip="192.0.2.14",
        max_down_kbps=1024,
        max_up_kbps=512,
    )

    await coa_api.change_bandwidth_live(request, MagicMock(), "client-retry-001")

    call = dispatch.await_args
    assert call is not None
    assert call.kwargs["idempotency_key"] == "client-retry-001"
