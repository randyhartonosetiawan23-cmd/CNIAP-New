# [DATE: 2026-08-23] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Regression coverage for Rust->DeviceStatus metric mirroring.
# REASON  : device_status metric columns had no living writer (legacy Zabbix block frozen),
#           so /nas/page freshness-gated fallbacks still served ancient CPU values.
# IMPACT  : nas_health_check_task now projects canonical Rust telemetry into DeviceStatus.
# REF     : NAS-SNMP-TRUTHFULNESS-AUDIT-2026-08-23

from types import SimpleNamespace

from app.tasks.maintenance_tasks import mirror_rust_metrics_to_device_status


def _row() -> SimpleNamespace:
    return SimpleNamespace(
        cpu_percent=99.0,
        cpu_temperature=99.0,
        memory_percent=99.0,
        uptime_seconds=999999,
        traffic_in_bps=12345,
        traffic_out_bps=67890,
    )


class TestMirrorRustMetricsToDeviceStatus:
    def test_mirrors_all_present_values_and_coerces_numeric_strings(self):
        row = _row()
        tel = {
            "cpu_percent": 1.5,
            "cpu_temperature": 47,
            "memory_percent": "4.64",
            "uptime_seconds": 984652,
            "traffic_in_bps": "11677",
            "traffic_out_bps": "102244",
        }
        assert mirror_rust_metrics_to_device_status(row, tel) is True
        assert row.cpu_percent == 1.5
        assert row.cpu_temperature == 47.0
        assert row.memory_percent == 4.64
        assert row.uptime_seconds == 984652
        assert row.traffic_in_bps == 11677
        assert row.traffic_out_bps == 102244

    def test_overwrites_stale_numbers_with_explicit_none(self):
        row = _row()
        tel = {"cpu_percent": None}
        assert mirror_rust_metrics_to_device_status(row, tel) is True
        assert row.cpu_percent is None
        # Keys absent from the payload stay untouched.
        assert row.traffic_in_bps == 12345

    def test_empty_overlay_is_a_no_op(self):
        row = _row()
        assert mirror_rust_metrics_to_device_status(row, {}) is False
        assert mirror_rust_metrics_to_device_status(row, None) is False
        assert row.cpu_percent == 99.0
