# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Add regression coverage for expected CoA idempotency races.
# REASON      : A handled duplicate commit escaped the session scope and was logged as an error.
# RISK        : Noisy database errors can hide real failures and trigger false incident response.
# MITIGATION  : Assert the losing transaction is rolled back without a second publish.
# TESTING     : This test must fail before the service catches IntegrityError inside the scope.
# APPROVAL    : Randy Hartono Setiawan
# REF         : COA-API-IDEMPOTENCY-PUBLISH-FAILURE
# ============================================================

"""Regression coverage for expected duplicate CoA audit inserts."""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Any
from unittest.mock import AsyncMock

import app.domains.radius.services.radius_coa_service as service_module
import pytest
from app.domains.radius.models.coa_audit import CoAAudit, CoAStatus
from app.domains.radius.services.radius_coa_service import radius_coa_service
from pydantic import SecretStr
from sqlalchemy.exc import IntegrityError


class _Result:
    def __init__(self, audit: CoAAudit | None) -> None:
        self._audit = audit

    def scalars(self) -> _Result:
        return self

    def first(self) -> CoAAudit | None:
        return self._audit


class _Session:
    def __init__(self, audit: CoAAudit | None = None, *, duplicate: bool = False):
        self.audit = audit
        self._duplicate = duplicate

    def add(self, audit: CoAAudit) -> None:
        self.audit = audit

    async def commit(self) -> None:
        if self._duplicate:
            self._duplicate = False
            raise IntegrityError(
                "coa_audit insert",
                {},
                RuntimeError("duplicate idempotency key"),
            )

    async def rollback(self) -> None:
        return None

    async def execute(self, _statement: Any) -> _Result:
        return _Result(self.audit)


@asynccontextmanager
async def _session_scope(
    session: _Session,
    escaped_errors: list[BaseException],
):
    try:
        yield session
    except BaseException as exc:
        escaped_errors.append(exc)
        raise


@pytest.mark.asyncio
async def test_duplicate_service_request_stays_inside_session_scope(monkeypatch):
    """A duplicate replay must not escape its database context as an error."""
    insert_session = _Session(duplicate=True)
    winning_session = _Session(
        CoAAudit(
            username="synthetic-user",
            nas_ip="192.0.2.28",
            request_type="change_bandwidth",
            attributes={"list": []},
            status=CoAStatus.SUCCESS,
            request_id="winning-task",
            idempotency_key="synthetic-key",
        ),
    )
    escaped_errors: list[BaseException] = []
    sessions = iter(
        (
            _session_scope(insert_session, escaped_errors),
            _session_scope(winning_session, escaped_errors),
        ),
    )
    publish = AsyncMock()
    monkeypatch.setattr("app.core.db.get_async_session", lambda: next(sessions))
    monkeypatch.setattr(service_module, "send_to_go_engine", publish)

    sent = await radius_coa_service.send_coa_request_async(
        nas_ip="192.0.2.28",
        secret=SecretStr("synthetic-secret"),
        task_id="losing-task",
        attributes=[],
        username="synthetic-user",
        request_type="change_bandwidth",
        idempotency_key="synthetic-key",
    )

    assert sent is True
    publish.assert_not_awaited()
    assert escaped_errors == []
