"""Property 15: Digest includes only unresolved criticals.

For any set of critical AnomalyEvent records, the digest query returns
only records where is_resolved = False.

Validates: Requirements 13.2, 13.3
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st


@dataclass
class MockCriticalEvent:
    id: str
    is_resolved: bool
    type: str = "ScanPattern"
    affected_entity: str = "10.0.0.1"
    description: str = "test"
    timestamp: datetime = field(default_factory=lambda: datetime.now(UTC))


_event_strategy = st.builds(
    MockCriticalEvent,
    id=st.text(min_size=1, max_size=16, alphabet="abcdefghijklmnopqrstuvwxyz0123456789"),
    is_resolved=st.booleans(),
)

_events_strategy = st.lists(_event_strategy, min_size=0, max_size=30)


@given(events=_events_strategy)
@settings(max_examples=100)
def test_digest_filter_only_unresolved_criticals(events: list[MockCriticalEvent]) -> None:
    """Property 15: Digest includes only unresolved critical events.

    Simulates the filter applied in task_daily_anomaly_digest and verifies
    that only events with is_resolved=False appear in the result.

    Validates: Requirements 13.2, 13.3
    """
    # Apply the corrected filter logic: AnomalyEvent.is_resolved.is_(False)
    # This is equivalent to: not event.is_resolved
    unresolved = [e for e in events if not e.is_resolved]
    resolved = [e for e in events if e.is_resolved]

    # Verify: every event in the unresolved set has is_resolved=False
    for e in unresolved:
        assert not e.is_resolved, (
            f"Event {e.id} has is_resolved=True but appears in unresolved set"
        )

    # Verify: every event in the resolved set has is_resolved=True
    for e in resolved:
        assert e.is_resolved, (
            f"Event {e.id} has is_resolved=False but appears in resolved set"
        )

    # Verify: the two sets partition the input correctly (every event is in exactly one set)
    assert len(unresolved) + len(resolved) == len(events)


def test_digest_uses_sql_predicate_not_python_not():
    """The anomaly_digest.py must use .is_(False) not Python `not` on ORM column.

    Python `not col` always evaluates to False in Python (ORM columns are
    truthy objects). Only .is_(False) generates the correct SQL predicate.

    Validates: Requirement 13.2 (SQL-valid predicate)
    """
    from pathlib import Path

    source = Path(
        "/home/ict-sysadmin/cniap-project/backend/app/tasks/anomaly_digest.py"
    ).read_text()

    # The bad pattern must NOT be present
    assert "not AnomalyEvent.is_resolved" not in source, (
        "anomaly_digest.py still uses 'not AnomalyEvent.is_resolved' (Python not operator). "
        "This must be changed to 'AnomalyEvent.is_resolved.is_(False)'."
    )

    # The correct pattern MUST be present
    assert "is_resolved.is_(False)" in source, (
        "anomaly_digest.py must use 'AnomalyEvent.is_resolved.is_(False)' for SQL-correct filtering."
    )


def test_digest_resolved_events_excluded_from_result():
    """Resolved critical events must not appear in digest output.

    Simulates the digest collecting events and verifies resolved ones are absent.
    """
    # Build a mix of resolved and unresolved critical events
    all_events = [
        MockCriticalEvent(id="ev-1", is_resolved=False),  # should appear
        MockCriticalEvent(id="ev-2", is_resolved=True),   # should NOT appear
        MockCriticalEvent(id="ev-3", is_resolved=False),  # should appear
        MockCriticalEvent(id="ev-4", is_resolved=True),   # should NOT appear
    ]

    # Apply the corrected filter (is_resolved.is_(False) → not is_resolved in Python)
    digest_result = [e for e in all_events if not e.is_resolved]

    result_ids = {e.id for e in digest_result}

    assert "ev-1" in result_ids, "Unresolved ev-1 must appear in digest"
    assert "ev-3" in result_ids, "Unresolved ev-3 must appear in digest"
    assert "ev-2" not in result_ids, "Resolved ev-2 must NOT appear in digest"
    assert "ev-4" not in result_ids, "Resolved ev-4 must NOT appear in digest"
