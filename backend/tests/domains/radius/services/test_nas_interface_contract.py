from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from app.api.v1.endpoints.nas_interface_api import (
    _derive_sample_state,
    _metric_from_redis_payload,
    _validate_port_analytics_preset,
    get_nas_port_stats,
)
from app.core.cache import cache
from app.core.config import settings
from app.domains.observability.services.zabbix_rpc_service import zabbix_rpc_service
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


# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-27] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Add regression coverage for canonical Rust interface Redis keys.
# REASON      : Rust writes literal NAS IDs while two backend readers used Redis
#               Cluster hash-tag braces, forcing the NAS Network tab to fallback
#               to historical TimescaleDB data instead of live interface metrics.
# RISK        : Cross-service Redis key contract affects NAS detail and observer
#               reads; an incorrect key can silently surface stale telemetry.
# MITIGATION  : Revert the shared key helper and reader changes; no data is deleted.
# TESTING     : Direct endpoint and Zabbix RPC reader tests plus live Redis verification.
# APPROVAL    : Pending repository review.
# REF         : NAS-INTERFACE-REDIS-KEY-CANONICAL-2026-08-27
# ============================================================
@pytest.mark.asyncio
async def test_port_stats_reads_rust_interface_hash_without_cluster_braces(
    monkeypatch: pytest.MonkeyPatch,
):
    interface = NasInterfaceMonitoring(
        id=7,
        nas_id=42,
        interface_index=7,
        interface_name="ether7",
        is_enabled=True,
        monitor_bandwidth=True,
        monitor_errors=True,
        monitor_discards=True,
    )
    nas_result = SimpleNamespace(
        scalar_one_or_none=lambda: SimpleNamespace(nasname="192.0.2.42"),
    )
    monitoring_result = SimpleNamespace(
        scalars=lambda: SimpleNamespace(all=lambda: [interface]),
    )
    session = SimpleNamespace(
        execute=AsyncMock(side_effect=[nas_result, monitoring_result]),
    )
    hgetall = AsyncMock(
        return_value={
            "7": '{"index":7,"name":"ether7","observed_at":"2026-08-27T00:00:00+00:00","traffic_in_bps":125000000,"traffic_out_bps":250000000}',
        },
    )

    monkeypatch.setattr(cache, "redis", object())
    monkeypatch.setattr(cache, "hgetall", hgetall)

    response = await get_nas_port_stats(42, session, hours=1)

    hgetall.assert_awaited_once_with(
        "cniap:nas:42:interfaces",
        db_index=settings.REDIS_DB,
    )
    assert response.ports[0].metric_meta is not None
    assert response.ports[0].metric_meta.source == "redis_live"
    assert response.ports[0].throughput_in_mbps == 125.0


@pytest.mark.asyncio
async def test_zabbix_rpc_reads_all_canonical_nas_channel_keys_without_braces(
    monkeypatch: pytest.MonkeyPatch,
):
    redis_get = AsyncMock(side_effect=['{"state":"healthy"}', None])
    redis_hgetall = AsyncMock(
        side_effect=[{}, {}, {"7": '{"index":7,"name":"ether7"}'}],
    )
    monkeypatch.setattr(cache, "get", redis_get)
    monkeypatch.setattr(cache, "hgetall", redis_hgetall)

    telemetry = await zabbix_rpc_service.get_nas_telemetry(42)

    assert telemetry is not None
    assert telemetry["interfaces"] == [{"index": 7, "name": "ether7"}]
    assert redis_get.await_args_list[0].args == ("cniap:nas:42:snmp",)
    assert redis_get.await_args_list[1].args == ("cniap:nas:42:icmp",)
    assert [call.args[0] for call in redis_hgetall.await_args_list] == [
        "cniap:nas:42:flow",
        "cniap:nas:42:radius",
        "cniap:nas:42:interfaces",
    ]
