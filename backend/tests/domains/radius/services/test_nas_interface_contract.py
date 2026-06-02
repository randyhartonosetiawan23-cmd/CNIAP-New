from datetime import UTC, datetime, timedelta

import pytest
from app.api.v1.endpoints.nas_interface_api import (
    _derive_sample_state,
    _validate_port_analytics_preset,
)
from app.domains.radius.models.nas_interface import PortMetrics
from fastapi import HTTPException

# [2026-06-01] Codex
# CHANGE  : Add regression coverage for NAS interface sample-state and analytics preset validation.
# REASON  : Backend NAS interface responses must preserve no-sample semantics and reject unsupported expensive query presets.
# IMPACT  : NAS interface API contract stability.
# REF     : docs/architecture/inter_service_contracts.md


def test_port_metrics_accept_no_sample_null_metrics():
    metric = PortMetrics.model_validate(
        {
            "port_index": 7,
            "port_name": "ether7",
            "enabled": True,
            "sample_state": "no_sample",
            "sample_reason": "no_telemetry_sample",
            "timestamp": None,
            "throughput_in_mbps": None,
            "throughput_out_mbps": None,
            "errors_in": None,
            "errors_out": None,
            "discards_in": None,
            "discards_out": None,
            "bandwidth_utilization_pct": None,
            "error_rate_in_pct": None,
            "error_rate_out_pct": None,
            "discard_rate_in_pct": None,
        },
    )

    assert metric.sample_state == "no_sample"
    assert metric.timestamp is None
    assert metric.throughput_in_mbps is None


def test_validate_port_analytics_preset_accepts_supported_pair():
    assert _validate_port_analytics_preset("1H", "30 DAYS") == ("1h", "30 days")


def test_validate_port_analytics_preset_accepts_daily_year_window():
    assert _validate_port_analytics_preset("1D", "365 DAYS") == ("1d", "365 days")


def test_validate_port_analytics_preset_rejects_unsupported_pair():
    with pytest.raises(HTTPException) as exc_info:
        _validate_port_analytics_preset("5m", "365 days")

    assert exc_info.value.status_code == 422
    assert "Allowed presets" in str(exc_info.value.detail)


def test_derive_sample_state_marks_stale_when_sample_is_old():
    stale_at = datetime.now(UTC) - timedelta(hours=2)
    state, reason = _derive_sample_state(stale_at, freshness_window_hours=1)

    assert state == "stale"
    assert reason == "stale_telemetry_sample"
