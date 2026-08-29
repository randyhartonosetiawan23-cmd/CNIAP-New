#!/usr/bin/env python3
"""Phase 1d tests: Freshness policy and metric_meta schema validation.

Tests the centralized freshness policy service and PortMetricMeta schema
to prevent regressions in NAS telemetry freshness logic.

Run: docker exec cniap-v2-core-backend-v2 python3 -m pytest /app/tests/domains/radius/services/test_freshness_policy.py -v
Or standalone: docker exec cniap-v2-core-backend-v2 python3 /tmp/test_freshness_policy.py
"""

import sys
from datetime import UTC, datetime, timedelta

sys.path.insert(0, "/app")

# ============================================================
# Test Framework (lightweight, no pytest dependency)
# ============================================================
_pass_count = 0
_fail_count = 0
_errors = []


def assert_equal(actual, expected, msg=""):
    global _pass_count, _fail_count
    if actual == expected:
        _pass_count += 1
    else:
        _fail_count += 1
        _errors.append(
            f"ASSERT_EQUAL FAILED: {msg} | expected={expected!r}, got={actual!r}",
        )


def assert_true(condition, msg=""):
    global _pass_count, _fail_count
    if condition:
        _pass_count += 1
    else:
        _fail_count += 1
        _errors.append(f"ASSERT_TRUE FAILED: {msg}")


def assert_false(condition, msg=""):
    assert_true(not condition, msg)


def assert_in(item, container, msg=""):
    global _pass_count, _fail_count
    if item in container:
        _pass_count += 1
    else:
        _fail_count += 1
        _errors.append(f"ASSERT_IN FAILED: {msg} | {item!r} not in {container!r}")


# ============================================================
# Tests: FreshnessPolicy
# ============================================================
def test_freshness_policy_creation():
    """Test default policy creation with all channels."""
    from app.domains.radius.services.nas_freshness_policy import create_default_policy

    policy = create_default_policy()
    channels = policy.get_all_channels()

    assert_equal(len(channels), 5, "policy should have 5 channels")
    assert_in("snmp", channels, "snmp channel registered")
    assert_in("icmp", channels, "icmp channel registered")
    assert_in("flow", channels, "flow channel registered")
    assert_in("radius", channels, "radius channel registered")
    assert_in(
        "timescaledb_fallback",
        channels,
        "timescaledb_fallback channel registered",
    )


def test_freshness_policy_thresholds():
    """Test threshold values match expected defaults."""
    from app.domains.radius.services.nas_freshness_policy import create_default_policy

    policy = create_default_policy()

    assert_equal(
        policy.get_threshold("snmp").stale_after_seconds,
        450,
        "SNMP threshold",
    )
    assert_equal(
        policy.get_threshold("icmp").stale_after_seconds,
        360,
        "ICMP threshold",
    )
    assert_equal(
        policy.get_threshold("flow").stale_after_seconds,
        300,
        "Flow threshold",
    )
    assert_equal(
        policy.get_threshold("radius").stale_after_seconds,
        600,
        "RADIUS threshold",
    )
    assert_equal(
        policy.get_threshold("timescaledb_fallback").stale_after_seconds,
        900,
        "TDB fallback threshold",
    )


def test_freshness_policy_custom_thresholds():
    """Test custom threshold overrides."""
    from app.domains.radius.services.nas_freshness_policy import create_default_policy

    policy = create_default_policy(icmp_stale_seconds=120, flow_stale_seconds=60)
    assert_equal(policy.get_threshold("icmp").stale_after_seconds, 120, "custom ICMP")
    assert_equal(policy.get_threshold("flow").stale_after_seconds, 60, "custom flow")
    assert_equal(
        policy.get_threshold("snmp").stale_after_seconds,
        450,
        "SNMP unchanged",
    )


def test_is_fresh_recent_sample():
    """Test fresh state for recent sample within threshold."""
    from app.domains.radius.services.nas_freshness_policy import create_default_policy

    policy = create_default_policy()
    now = datetime(2026, 7, 16, 15, 0, 0, tzinfo=UTC)
    # 2 minutes ago — within 450s SNMP threshold
    recent = now - timedelta(minutes=2)

    assert_true(
        policy.is_fresh(recent, "snmp", now=now),
        "2min old sample should be fresh for SNMP",
    )


def test_is_stale_old_sample():
    """Test stale state for old sample beyond threshold."""
    from app.domains.radius.services.nas_freshness_policy import create_default_policy

    policy = create_default_policy()
    now = datetime(2026, 7, 16, 15, 0, 0, tzinfo=UTC)
    # 10 minutes ago — beyond 450s SNMP threshold
    old = now - timedelta(minutes=10)

    assert_false(
        policy.is_fresh(old, "snmp", now=now),
        "10min old sample should NOT be fresh for SNMP",
    )


# [2026-08-25] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Regression coverage for the SNMP scheduling-grace window.
# REASON  : The Rust hardware poller emits every 300s, but observed inter-sample
#           gaps reached 321s (cycle jitter + HOST-RESOURCES discovery). A 300s
#           freshness threshold equals the producer interval with zero grace, so
#           healthy devices flapped snmp=stale in the tail of every cycle.
#           Native assert statements are used deliberately: the legacy counter
#           helpers below never raise, so pytest cannot enforce them.
# IMPACT  : telemetry_channels.snmp stability on NAS table/detail and KPI states.
# REF     : NAS-SNMP-FRESHNESS-GRACE-2026-08-25
def test_snmp_window_covers_poll_cycle_jitter():
    """A 330s-old SNMP sample must stay fresh; only true producer death goes stale."""
    from app.domains.radius.services.nas_freshness_policy import create_default_policy

    policy = create_default_policy()
    now = datetime(2026, 7, 16, 15, 0, 0, tzinfo=UTC)
    jittered = now - timedelta(seconds=330)

    assert policy.is_fresh(jittered, "snmp", now=now), (
        "330s-old SNMP sample must remain fresh under scheduling grace"
    )
    state, reason = policy.derive_state(jittered, "snmp", now=now)
    assert state == "fresh", f"330s-old SNMP derive_state must be fresh, got {state}"
    assert reason is None, "fresh state carries no reason"


def test_snmp_window_grace_boundary():
    """Samples within interval+grace are fresh; beyond it they go stale."""
    from app.domains.radius.services.nas_freshness_policy import (
        _SNMP_STALE_AFTER_SECONDS,
        create_default_policy,
    )

    policy = create_default_policy()
    now = datetime(2026, 7, 16, 15, 0, 0, tzinfo=UTC)
    inside = now - timedelta(seconds=_SNMP_STALE_AFTER_SECONDS)
    outside = now - timedelta(seconds=_SNMP_STALE_AFTER_SECONDS + 1)

    assert policy.is_fresh(inside, "snmp", now=now), "threshold edge is fresh"
    state, _ = policy.derive_state(outside, "snmp", now=now)
    assert state == "stale", f"beyond grace window must be stale, got {state}"


def test_nas_service_snmp_window_matches_policy():
    """nas_service must derive its SNMP window from the freshness policy."""
    from app.domains.radius.services.nas_freshness_policy import (
        create_default_policy,
        get_freshness_policy,
    )
    from app.domains.radius.services.nas_service import NasService

    service_window = NasService._snmp_stale_after()
    assert service_window == get_freshness_policy().get_threshold("snmp").stale_after, (
        "service SNMP window must come from the centralized policy"
    )
    assert (
        service_window == create_default_policy().get_threshold("snmp").stale_after
    ), "service SNMP window must match default policy"


def test_derive_state_no_sample():
    """Test no_sample state for None observed_at."""
    from app.domains.radius.services.nas_freshness_policy import create_default_policy

    policy = create_default_policy()
    state, reason = policy.derive_state(None, "snmp")
    assert_equal(state, "no_sample", "None observed_at -> no_sample")
    assert_true(reason is not None, "no_sample should have a reason")


def test_derive_state_fresh():
    """Test fresh state derivation."""
    from app.domains.radius.services.nas_freshness_policy import create_default_policy

    policy = create_default_policy()
    now = datetime(2026, 7, 16, 15, 0, 0, tzinfo=UTC)
    recent = now - timedelta(minutes=1)

    state, reason = policy.derive_state(recent, "icmp", now=now)
    assert_equal(state, "fresh", "1min old ICMP -> fresh")
    assert_true(reason is None, "fresh should have no reason")


def test_derive_state_stale():
    """Test stale state derivation."""
    from app.domains.radius.services.nas_freshness_policy import create_default_policy

    policy = create_default_policy()
    now = datetime(2026, 7, 16, 15, 0, 0, tzinfo=UTC)
    old = now - timedelta(minutes=10)

    state, reason = policy.derive_state(old, "icmp", now=now)
    assert_equal(state, "stale", "10min old ICMP -> stale")
    assert_true(reason is not None, "stale should have a reason")


def test_derive_state_naive_datetime():
    """Test that naive datetimes are treated as UTC."""
    from app.domains.radius.services.nas_freshness_policy import create_default_policy

    policy = create_default_policy()
    now = datetime(2026, 7, 16, 15, 0, 0, tzinfo=UTC)
    # Naive datetime 2 min ago (should be treated as UTC)
    naive = datetime.fromisoformat("2026-07-16T14:58:00")

    state, _ = policy.derive_state(naive, "snmp", now=now)
    assert_equal(state, "fresh", "naive 2min ago should be fresh")


def test_derive_overall_state_all_fresh():
    """Test overall state when all channels are fresh."""
    from app.domains.radius.services.nas_freshness_policy import create_default_policy

    policy = create_default_policy()
    result = policy.derive_overall_state(["fresh", "fresh", "fresh"])
    assert_equal(result, "fresh", "all fresh -> fresh")


def test_derive_overall_state_mixed():
    """Test overall state with mixed freshness."""
    from app.domains.radius.services.nas_freshness_policy import create_default_policy

    policy = create_default_policy()
    result = policy.derive_overall_state(["fresh", "stale", "fresh"])
    assert_equal(result, "stale", "mixed (has fresh + stale) -> stale")


def test_derive_overall_state_all_stale():
    """Test overall state when all channels are stale."""
    from app.domains.radius.services.nas_freshness_policy import create_default_policy

    policy = create_default_policy()
    result = policy.derive_overall_state(["stale", "stale", "stale"])
    assert_equal(result, "stale", "all stale -> stale")


def test_derive_overall_state_all_no_sample():
    """Test overall state when all channels have no sample."""
    from app.domains.radius.services.nas_freshness_policy import create_default_policy

    policy = create_default_policy()
    result = policy.derive_overall_state(["no_sample", "no_sample"])
    assert_equal(result, "no_sample", "all no_sample -> no_sample")


def test_derive_overall_state_empty():
    """Test overall state with empty states list."""
    from app.domains.radius.services.nas_freshness_policy import create_default_policy

    policy = create_default_policy()
    result = policy.derive_overall_state([])
    assert_equal(result, "no_sample", "empty states -> no_sample")


def test_derive_overall_state_stale_and_no_sample():
    """Test overall state when some are stale and others no_sample."""
    from app.domains.radius.services.nas_freshness_policy import create_default_policy

    policy = create_default_policy()
    result = policy.derive_overall_state(["stale", "no_sample"])
    assert_equal(result, "stale", "stale + no_sample -> stale")


# ============================================================
# Tests: PortMetricMeta Schema
# ============================================================
def test_port_metric_meta_schema():
    """Test PortMetricMeta schema accepts valid data."""
    from app.domains.radius.models.nas_interface import PortMetricMeta

    meta = PortMetricMeta(
        source="redis_live",
        observed_at=datetime.now(UTC),
        state="fresh",
        reason=None,
        quality="complete",
        scope=None,
        calculation_version="v1",
    )
    assert_equal(meta.source, "redis_live")
    assert_equal(meta.state, "fresh")
    assert_equal(meta.quality, "complete")
    assert_equal(meta.calculation_version, "v1")


def test_port_metric_meta_defaults():
    """Test PortMetricMeta default values."""
    from app.domains.radius.models.nas_interface import PortMetricMeta

    meta = PortMetricMeta()
    assert_equal(meta.source, "none", "default source should be 'none'")
    assert_equal(meta.state, "no_sample", "default state should be 'no_sample'")
    assert_true(meta.observed_at is None, "default observed_at is None")
    assert_true(meta.reason is None, "default reason is None")


def test_port_metric_meta_serialization():
    """Test PortMetricMeta JSON serialization."""
    from app.domains.radius.models.nas_interface import PortMetricMeta

    now = datetime.now(UTC)
    meta = PortMetricMeta(
        source="timescaledb_fallback",
        observed_at=now,
        state="stale",
        reason="telemetry_sample_exceeds_freshness_window",
        quality="partial",
        calculation_version="v1",
    )
    d = meta.model_dump()
    assert_in("source", d, "serialized has source")
    assert_in("observed_at", d, "serialized has observed_at")
    assert_in("quality", d, "serialized has quality")
    assert_in("calculation_version", d, "serialized has calculation_version")


def test_nas_port_stats_response_has_new_fields():
    """Test NasPortStatsResponse includes new metadata fields."""
    from app.domains.radius.models.nas_interface import NasPortStatsResponse

    resp = NasPortStatsResponse(
        nas_id=1,
        nas_name="test-nas",
        ports=[],
        total_throughput_mbps=0.0,
        total_errors=0,
        total_discards=0,
        timestamp=datetime.now(UTC),
        overall_sample_state="fresh",
        metric_calculation_version="v1",
    )
    assert_equal(resp.overall_sample_state, "fresh")
    assert_equal(resp.metric_calculation_version, "v1")


def test_nas_port_stats_response_defaults():
    """Test NasPortStatsResponse default values for new fields."""
    from app.domains.radius.models.nas_interface import NasPortStatsResponse

    resp = NasPortStatsResponse(
        nas_id=1,
        nas_name="test-nas",
        ports=[],
        total_throughput_mbps=0.0,
        total_errors=0,
        total_discards=0,
        timestamp=datetime.now(UTC),
    )
    assert_equal(resp.overall_sample_state, "no_sample", "default overall_sample_state")
    assert_equal(
        resp.metric_calculation_version,
        "v1",
        "default metric_calculation_version",
    )


# ============================================================
# Run all tests
# ============================================================
if __name__ == "__main__":
    tests = [
        test_freshness_policy_creation,
        test_freshness_policy_thresholds,
        test_freshness_policy_custom_thresholds,
        test_is_fresh_recent_sample,
        test_is_stale_old_sample,
        test_snmp_window_covers_poll_cycle_jitter,
        test_snmp_window_grace_boundary,
        test_nas_service_snmp_window_matches_policy,
        test_derive_state_no_sample,
        test_derive_state_fresh,
        test_derive_state_stale,
        test_derive_state_naive_datetime,
        test_derive_overall_state_all_fresh,
        test_derive_overall_state_mixed,
        test_derive_overall_state_all_stale,
        test_derive_overall_state_all_no_sample,
        test_derive_overall_state_empty,
        test_derive_overall_state_stale_and_no_sample,
        test_port_metric_meta_schema,
        test_port_metric_meta_defaults,
        test_port_metric_meta_serialization,
        test_nas_port_stats_response_has_new_fields,
        test_nas_port_stats_response_defaults,
    ]

    print(f"Running {len(tests)} tests...\n")
    for test in tests:
        try:
            test()
            print(f"  PASS: {test.__name__}")
        except Exception as e:
            _fail_count += 1
            _errors.append(f"EXCEPTION in {test.__name__}: {e}")
            print(f"  FAIL: {test.__name__} -> {e}")

    print(f"\nResults: {_pass_count} passed, {_fail_count} failed")
    if _errors:
        print("\nFailures:")
        for err in _errors:
            print(f"  - {err}")
    sys.exit(0 if _fail_count == 0 else 1)
