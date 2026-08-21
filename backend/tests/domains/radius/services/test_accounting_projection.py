"""Unit tests for the ADR-0004 Fase 3 accounting projection primitives."""

from __future__ import annotations

import pytest
from app.domains.radius.services.accounting_projection_consumer import (
    AccountingEventV2,
    newest_wins,
    reconcile_plan,
    validate_event,
)


def _v2_payload(**overrides: object) -> dict[str, object]:
    payload: dict[str, object] = {
        "schema_version": 2,
        "event_id": "acct-deadbeefdeadbeef",
        "acct_unique_id": "uid-123",
        "acct_session_id": "sess-1",
        "username": "user@example.com",
        "nas_ip": "10.0.0.1",
        "status_type": "Interim-Update",
        "session_time": 120,
        "input_octets": 1000,
        "output_octets": 2000,
        "event_timestamp": "",
    }
    payload.update(overrides)
    return payload


class TestValidateEvent:
    def test_accepts_minimal_v2_payload(self) -> None:
        event = validate_event(_v2_payload())
        assert isinstance(event, AccountingEventV2)
        assert event.event_id == "acct-deadbeefdeadbeef"
        assert event.acct_unique_id == "uid-123"
        assert event.session_time == 120
        assert event.event_timestamp == ""

    def test_rejects_wrong_schema_version(self) -> None:
        assert validate_event(_v2_payload(schema_version=1)) is None
        assert validate_event(_v2_payload(schema_version=None)) is None

    def test_rejects_missing_required_identity_fields(self) -> None:
        for field in (
            "event_id",
            "acct_unique_id",
            "acct_session_id",
            "username",
            "nas_ip",
        ):
            payload = _v2_payload()
            payload[field] = ""  # type: ignore[literal-required]
            assert validate_event(payload) is None

    def test_rejects_unknown_status_type(self) -> None:
        assert validate_event(_v2_payload(status_type="Mystery")) is None

    @pytest.mark.parametrize("field", ["session_time", "input_octets", "output_octets"])
    def test_rejects_negative_and_non_numeric_counters(self, field: str) -> None:
        assert validate_event(_v2_payload(**{field: -1})) is None
        assert validate_event(_v2_payload(**{field: "abc"})) is None

    def test_rejects_non_dict_payload(self) -> None:
        assert validate_event(None) is None
        assert validate_event([1, 2, 3]) is None


class TestNewestWins:
    def test_absent_state_always_accepts(self) -> None:
        assert newest_wins(None, 5) is True

    @pytest.mark.parametrize(
        ("stored", "incoming", "expected"),
        [
            ("100", 100, True),  # equal progress replaces (fresher arrival)
            ("100", 101, True),
            ("100", 99, False),  # stale packet must not regress
            (b"100", 101, True),  # redis bytes form
            ("garbage", 1, True),  # unusable state fails open to accept
        ],
    )
    def test_merge_guard_matrix(
        self,
        stored: str | bytes | None,
        incoming: int,
        expected: bool,
    ) -> None:
        assert newest_wins(stored, incoming) is expected


class TestReconcilePlan:
    def test_empty_sides_produce_empty_plan(self) -> None:
        assert reconcile_plan(set(), set()) == (set(), set())

    def test_missing_and_stale_are_disjoint_diffs(self) -> None:
        db = {"a", "b", "c"}
        projected = {"b", "d"}
        missing, stale = reconcile_plan(db, projected)
        assert missing == {"a", "c"}
        assert stale == {"d"}

    def test_perfect_match_yields_no_actions(self) -> None:
        ids = {"x", "y"}
        assert reconcile_plan(ids, ids) == (set(), set())
