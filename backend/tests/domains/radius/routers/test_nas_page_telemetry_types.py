# [DATE: 2026-08-23] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Regression coverage for /nas/page Redis telemetry numeric coercion.
# REASON  : Raw Redis hash strings bypassed Pydantic validation via setattr() and serialized as
#           JSON strings, producing frontend artifacts such as the "00300" Active Sessions KPI.
# IMPACT  : Telemetry coercion contract consumed by the NAS inventory page endpoint.
# REF     : NAS-PAGE-NUMERIC-BOUNDARY-2026-08-23

from app.domains.radius.router import _coerce_metric_float, _coerce_metric_int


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
