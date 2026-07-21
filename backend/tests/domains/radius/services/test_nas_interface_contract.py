from datetime import UTC, datetime, timedelta

import pytest
from app.api.v1.endpoints.nas_interface_api import (
    _derive_sample_state,
    _metric_from_redis_payload,
    _validate_port_analytics_preset,
)
from app.domains.radius.models.nas_interface import (
    NasInterfaceMonitoring,
    NasInterfaceMonitoringCreate,
    PortMetrics,
)
from fastapi import HTTPException

# [2026-06-01] Codex
# CHANGE  : Add regression coverage for NAS interface sample-state and analytics preset validation.
# REASON  : Backend NAS interface responses must preserve no-sample semantics and reject unsupported expensive query presets.
# IMPACT  : NAS interface API contract stability.
# REF     : docs/architecture/inter_service_contracts.md


# [DATE: 2026-07-20] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Lock interface ownership to the NAS path parameter instead of the request body.
# REASON  : Requiring nas_id in both locations caused duplicate keyword construction at runtime.
# IMPACT  : NAS interface create request contract.
# REF     : NAS-INTERFACE-PATH-OWNERSHIP-2026-07-20
def test_interface_create_schema_excludes_path_owned_nas_id():
    assert "nas_id" not in NasInterfaceMonitoringCreate.model_fields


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
    assert reason == "telemetry_sample_exceeds_timescaledb_fallback_freshness_window"


def test_metric_from_redis_payload_maps_live_snapshot_fields():
    interface = NasInterfaceMonitoring(
        nas_id=1,
        interface_index=7,
        interface_name="ether7",
        is_enabled=True,
        monitor_bandwidth=True,
        monitor_errors=True,
        monitor_discards=True,
    )
    metric = _metric_from_redis_payload(
        interface,
        {
            "index": 7,
            "name": "ether7",
            "observed_at": "2026-06-06T06:30:00+00:00",
            "sample_state": "fresh",
            "sample_reason": None,
            "traffic_in_bps": 125000000,
            "traffic_out_bps": 250000000,
            "errors_in": 2,
            "errors_out": 3,
            "discards_in": 4,
            "discards_out": 5,
            "bandwidth_utilization_pct": 37.5,
            "error_rate_in_pct": 0.2,
            "error_rate_out_pct": 0.3,
            "discard_rate_in_pct": 0.4,
            "discard_rate_out_pct": 0.5,
        },
        freshness_window_hours=1,
    )

    assert metric is not None
    assert metric.port_index == 7
    assert metric.port_name == "ether7"
    assert metric.throughput_in_mbps == 125.0
    assert metric.throughput_out_mbps == 250.0
    assert metric.sample_state == "fresh"
    assert metric.timestamp is not None
    assert metric.errors_in == 2
    assert metric.discards_out == 5
