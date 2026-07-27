# [DATE: 2026-07-27] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add session-scoped accounting policy deduplication regression tests.
# REASON  : Concurrent sessions for one username must each receive initial CoA evaluation.
# IMPACT  : RADIUS accounting idempotency and queue initialization.
# REF     : RADIUS-COA-SESSION-DEDUP-2026-07-27

from app.domains.radius.services.radius_accounting_consumer import (
    RadiusAccountingConsumer,
)


def test_policy_dedup_key_is_stable_for_same_session() -> None:
    payload = {"Acct-Session-Id": "session-a", "NAS-IP-Address": "192.0.2.1"}

    first = RadiusAccountingConsumer._policy_dedup_key(
        "guest-user",
        "accounting.start",
        payload,
    )
    second = RadiusAccountingConsumer._policy_dedup_key(
        "guest-user",
        "accounting.start",
        payload,
    )

    assert first == second
    assert "guest-user" not in first


def test_policy_dedup_key_differs_between_sessions() -> None:
    first = RadiusAccountingConsumer._policy_dedup_key(
        "guest-user",
        "accounting.start",
        {"Acct-Session-Id": "session-a"},
    )
    second = RadiusAccountingConsumer._policy_dedup_key(
        "guest-user",
        "accounting.start",
        {"Acct-Session-Id": "session-b"},
    )

    assert first != second
