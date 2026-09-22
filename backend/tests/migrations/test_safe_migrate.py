# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-04] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Add migration bootstrap safety and subprocess regression tests.
# REASON      : Startup migration helpers must not construct dynamic SQL or rely
#               on PATH-sensitive subprocess execution.
# RISK        : Incorrect bootstrap behavior can block application startup or
#               create incompatible PostgreSQL enum types.
# MITIGATION  : Use SQLAlchemy's PostgreSQL ENUM DDL API and explicit interpreter
#               invocation with non-raising subprocess result handling.
# TESTING     : Mocked enum DDL and Alembic command contract tests; no shared DB migration executed.
# APPROVAL    : Pending repository review.
# REF         : SAFE-MIGRATE-LINT-AND-DDL-2026-09-04
# ============================================================

from __future__ import annotations

import sys
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from scripts import safe_migrate


class _FakeAsyncConnection:
    def __init__(self) -> None:
        self.run_sync = AsyncMock()
        self.commit = AsyncMock()

    async def __aenter__(self) -> _FakeAsyncConnection:
        return self

    async def __aexit__(self, *_args: object) -> None:
        return None


class _FakeEngine:
    def __init__(self, connection: object) -> None:
        self._connection = connection

    def connect(self) -> object:
        return self._connection


class _FakeRepairConnection:
    async def __aenter__(self) -> _FakeRepairConnection:
        return self

    async def __aexit__(self, *_args: object) -> None:
        return None

    async def execute(self, _statement: object) -> SimpleNamespace:
        return SimpleNamespace(fetchall=lambda: [("head-a",), ("head-b",)])


@pytest.mark.asyncio
async def test_ensure_enums_uses_typed_postgresql_ddl() -> None:
    """Enum bootstrap must pass trusted values to SQLAlchemy's ENUM API."""
    connection = _FakeAsyncConnection()

    with patch.object(safe_migrate, "engine", _FakeEngine(connection)):
        await safe_migrate.ensure_enums()

    assert connection.run_sync.await_count == len(safe_migrate.REQUIRED_ENUMS)
    assert all(
        item.args[0] is safe_migrate._create_enum_type
        for item in connection.run_sync.await_args_list
    )
    assert [call.args[1:] for call in connection.run_sync.await_args_list] == list(
        safe_migrate.REQUIRED_ENUMS,
    )
    connection.commit.assert_awaited_once()


def test_create_enum_type_uses_checkfirst() -> None:
    """Typed enum creation remains idempotent for existing database types."""
    sync_connection = object()

    with patch.object(safe_migrate, "PostgreSQLEnum") as enum_factory:
        safe_migrate._create_enum_type(
            sync_connection,
            "alertstatus",
            ("active", "acknowledged", "resolved"),
        )

    enum_factory.assert_called_once_with(
        "active",
        "acknowledged",
        "resolved",
        name="alertstatus",
    )
    enum_factory.return_value.create.assert_called_once_with(
        sync_connection,
        checkfirst=True,
    )


# [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Cover structured-log filtering for Alembic head discovery.
# REASON  : Startup logs were parsed as migration revisions and caused unsafe metadata deletion.
# IMPACT  : Safe migration parser regression coverage only.
# REF     : SAFE-MIGRATE-ALEMBIC-HEAD-PARSER-2026-09-18
def test_parse_alembic_heads_ignores_structured_logs() -> None:
    """Only explicit Alembic head lines may be treated as revisions."""
    output = "\n".join(
        (
            "2026-09-18 13:22:27 [info] python314.patch.loaded",
            "2026_09_04_device_status_traffic_bigint (head)",
        ),
    )

    assert safe_migrate._parse_alembic_heads(output) == [
        "2026_09_04_device_status_traffic_bigint",
    ]


@pytest.mark.asyncio
async def test_repair_alembic_version_uses_explicit_heads_command() -> None:
    """Multi-head inspection must use the same deterministic command contract."""
    connection = _FakeRepairConnection()
    result = SimpleNamespace(
        returncode=0,
        stdout="head-a (head)\nhead-b (head)\n",
        stderr="",
    )

    with (
        patch.object(safe_migrate, "engine", _FakeEngine(connection)),
        patch.object(safe_migrate.subprocess, "run", return_value=result) as run,
    ):
        with pytest.raises(RuntimeError, match="manual reconciliation"):
            await safe_migrate._repair_alembic_version()

    run.assert_called_once_with(
        [sys.executable, "-m", "alembic", "heads"],
        capture_output=True,
        text=True,
        timeout=20,
        check=False,
    )


@pytest.mark.parametrize(
    ("function_name", "arguments"),
    [
        ("stamp_alembic", ("stamp", "head")),
        ("run_alembic_upgrade", ("upgrade", "head")),
    ],
)
def test_alembic_commands_use_explicit_interpreter_and_check_false(
    function_name: str,
    arguments: tuple[str, str],
) -> None:
    """Alembic subprocess calls must be deterministic and inspect return codes."""
    result = SimpleNamespace(returncode=0, stdout="", stderr="")
    function = getattr(safe_migrate, function_name)

    with patch.object(safe_migrate.subprocess, "run", return_value=result) as run:
        if function_name == "stamp_alembic":
            function("head")
        else:
            function()

    run.assert_called_once_with(
        [sys.executable, "-m", "alembic", *arguments],
        capture_output=True,
        text=True,
        check=False,
        timeout=60,
    )


def test_stamp_alembic_rejects_non_head_revision() -> None:
    """Startup stamping must not pass caller-controlled revisions to a command."""
    with patch.object(safe_migrate.subprocess, "run") as run:
        with pytest.raises(ValueError, match="head"):
            safe_migrate.stamp_alembic("../../unexpected")

    run.assert_not_called()
