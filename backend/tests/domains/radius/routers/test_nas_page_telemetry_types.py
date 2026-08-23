# [DATE: 2026-08-23] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Regression coverage for /nas/page Redis telemetry numeric coercion and
#           DB-fallback freshness gating.
# REASON  : Raw Redis hash strings bypassed Pydantic validation via setattr() and serialized as
#           JSON strings, producing frontend artifacts such as the "00300" Active Sessions KPI.
#           Frozen device_status rows (legacy Zabbix writer) were also served as current metrics.
# IMPACT  : Telemetry coercion and staleness contract consumed by the NAS inventory page endpoint.
# REF     : NAS-PAGE-NUMERIC-BOUNDARY-2026-08-23, NAS-SNMP-TRUTHFULNESS-AUDIT-2026-08-23

from datetime import UTC, datetime, timedelta

from app.domains.radius.router import _coerce_metric_float, _coerce_metric_int
from app.domains.radius.router import _db_metric_fallback


class TestNasPageTelemetryCoercion:
    """Unit contract for the numeric boundary applied by the /nas/page overlay."""

    def test_numeric_strings_coerce_to_real_numbers(self):
        # Redis hashes store everything as strings (e.g. reconcile writes str(session_count)).
        assert _coerce_metric_int("3", 0) == 3
        assert type(_coerce_metric_int("3", 0)) is int
        assert _coerce_metric_float("43.5", 0.0) == 43.5
        assert type(_coerce_metric_float("43.5", 0.0)) is float
        # Native numbers pass through untouched.
        assert _coerce_metric_int(12, 0) == 12
        assert _coerce_metric_float(18.5, 0.0) == 18.5

    def test_invalid_or_missing_values_fall_back_to_db_value(self):
        assert _coerce_metric_int(None, 7) == 7
        assert _coerce_metric_float(None, 1.5) == 1.5
        assert _coerce_metric_int("not-a-number", 9) == 9
        assert _coerce_metric_int("", 9) == 9
        assert _coerce_metric_float("NaN-ish", 2.5) == 2.5


class TestNasPageDbFallbackFreshness:
    """Frozen device_status rows must never masquerade as current metrics."""

    def test_recent_db_value_is_used_as_fallback(self):
        fresh = datetime.now(UTC) - timedelta(seconds=30)
        assert _db_metric_fallback(3.0, fresh.isoformat()) == 3.0

    def test_stale_or_missing_last_seen_returns_none(self):
        stale = datetime.now(UTC) - timedelta(hours=6)
        assert _db_metric_fallback(3.0, stale.isoformat()) is None
        assert _db_metric_fallback(3.0, None) is None
        assert _db_metric_fallback(3.0, "not-a-date") is None

    def test_none_raw_value_never_becomes_a_number(self):
        fresh = datetime.now(UTC) - timedelta(seconds=10)
        assert _db_metric_fallback(None, fresh.isoformat()) is None
