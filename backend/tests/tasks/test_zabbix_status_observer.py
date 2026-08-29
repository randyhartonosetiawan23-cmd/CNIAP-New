# [DATE: 2026-08-24] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add regression coverage for Zabbix identity and observer-only status sync.
# REASON  : Stale host IDs and invalid host-level availability overwrite Rust-owned
#           reachability, causing healthy NAS devices to oscillate offline.
# IMPACT  : Backend Zabbix synchronization tests; no runtime behavior by itself.
# REF     : NAS-SNMP-MULTIVENDOR-PROFILE-2026-08-24

from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.observability.services.zabbix_service import (
    _annotate_hosts_with_interface_availability,
)
from app.tasks.zabbix_sync import (
    ZABBIX_METRIC_KEYS,
    _match_nas_to_zabbix_host,
    _update_zabbix_observer_metadata,
    sync_zabbix_status_task,
)


def test_zabbix_observer_does_not_request_fixed_hr_storage_index() -> None:
    assert "hrStorageSize.1" not in ZABBIX_METRIC_KEYS
    assert "hrStorageUsed.1" not in ZABBIX_METRIC_KEYS


def _nas(
    nas_id: int,
    ip: str,
    zabbix_host_id: str | None,
) -> SimpleNamespace:
    return SimpleNamespace(
        id=nas_id,
        nasname=ip,
        aliases=[],
        zabbix_host_id=zabbix_host_id,
    )


def test_zabbix_match_prefers_interface_ip_over_stale_host_id() -> None:
    stale_owner = _nas(84, "20.10.10.6", "10788")
    actual_owner = _nas(156, "20.10.10.10", "10785")
    zabbix_host = {
        "hostid": "10788",
        "host": "20.10.10.10",
        "name": "Gedung Rekayasa Industri",
        "interfaces": [
            {
                "type": "2",
                "main": "1",
                "ip": "20.10.10.10",
                "available": "1",
                "error": "",
            },
        ],
    }

    matched, interface, basis = _match_nas_to_zabbix_host(
        [stale_owner, actual_owner],
        zabbix_host,
    )

    assert matched is actual_owner
    assert interface["ip"] == "20.10.10.10"
    assert basis == "ip"


def test_zabbix_match_falls_back_to_canonical_hostname_when_interface_ip_is_old() -> (
    None
):
    nas = _nas(156, "20.10.10.10", "10788")
    zabbix_host = {
        "hostid": "10788",
        "host": "20.10.10.10",
        "name": "Gedung Rekayasa Industri",
        "interfaces": [
            {
                "type": "2",
                "main": "1",
                "ip": "20.10.10.99",
                "available": "2",
            },
        ],
    }

    matched, _, basis = _match_nas_to_zabbix_host([nas], zabbix_host)

    assert matched is nas
    assert basis == "hostname"


def test_extended_hosts_keep_legacy_availability_projection() -> None:
    hosts = [
        {
            "hostid": "10788",
            "interfaces": [
                {"type": "1", "main": "1", "available": "2", "error": "agent"},
                {"type": "2", "main": "1", "available": "1", "error": ""},
            ],
        },
    ]

    result = _annotate_hosts_with_interface_availability(hosts)

    assert result[0]["available"] == "1"
    assert result[0]["error"] == ""


def test_zabbix_observer_metadata_does_not_change_rust_owned_status() -> None:
    last_seen = datetime(2026, 8, 24, 12, 0, tzinfo=UTC)
    status = SimpleNamespace(
        is_online=True,
        is_snmp_active=True,
        last_seen=last_seen,
        mac_address=None,
        metrics={"rust_owner": "preserved"},
    )
    zabbix_host = {
        "hostid": "10788",
        "inventory": {"os": "RouterOS", "hardware": "CCR2116"},
    }
    interface = {
        "available": "2",
        "error": "Zabbix observer timeout",
        "errors_from": "1724500000",
        "disable_until": "1724500060",
    }

    _update_zabbix_observer_metadata(
        status,
        zabbix_host,
        interface,
        "78:9a:18:a0:83:c4",
    )

    assert status.is_online is True
    assert status.is_snmp_active is True
    assert status.last_seen == last_seen
    assert status.mac_address == "78:9a:18:a0:83:c4"
    assert status.metrics["rust_owner"] == "preserved"
    assert status.metrics["zabbix_interface_available"] == "2"
    assert status.metrics["zabbix_error"] == "Zabbix observer timeout"


@pytest.mark.asyncio
async def test_zabbix_sync_does_not_create_missing_device_status() -> None:
    nas = _nas(156, "20.10.10.10", "10788")
    zabbix_host = {
        "hostid": "10788",
        "host": "20.10.10.10",
        "name": "Gedung Rekayasa Industri",
        "interfaces": [
            {
                "type": "2",
                "main": "1",
                "ip": "20.10.10.10",
                "available": "1",
                "error": "",
            },
        ],
    }
    zabbix = MagicMock()
    zabbix.get_hosts_extended = AsyncMock(return_value=[zabbix_host])
    zabbix.close = AsyncMock()

    nas_result = MagicMock()
    nas_result.scalars.return_value.all.return_value = [nas]
    status_result = MagicMock()
    status_result.scalars.return_value.first.return_value = None
    session = AsyncMock()
    session.execute = AsyncMock(side_effect=[nas_result, status_result])

    session_context = MagicMock()
    session_context.__aenter__ = AsyncMock(return_value=session)
    session_context.__aexit__ = AsyncMock(return_value=None)

    with (
        patch("app.tasks.zabbix_sync.ZabbixClient", return_value=zabbix),
        patch(
            "app.tasks.zabbix_sync.get_async_session",
            return_value=session_context,
        ),
    ):
        result = await sync_zabbix_status_task()

    assert result["status"] == "success"
    assert result["stats"]["updated"] == 0
    session.add.assert_not_called()


# [DATE: 2026-08-24] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Cover stale-IP/stable-ID and conflicting identity evidence.
# REASON  : Neither a stale interface address nor a stale stored host ID may
#           silently rebind observer metadata to the wrong NAS.
# IMPACT  : Zabbix observer identity reconciliation only.
# REF     : NAS-SNMP-MULTIVENDOR-PROFILE-2026-08-24
def test_zabbix_match_uses_stable_host_id_when_live_addresses_do_not_match() -> None:
    owner = _nas(84, "20.10.10.6", "10788")
    zabbix_host = {
        "hostid": "10788",
        "host": "retired-router-name",
        "name": "Retired Router Name",
        "interfaces": [{"type": "2", "main": "1", "ip": "192.0.2.250"}],
    }

    matched, _, basis = _match_nas_to_zabbix_host([owner], zabbix_host)

    assert matched is owner
    assert basis == "hostid"


def test_zabbix_match_rejects_conflicting_ip_and_host_id_without_corroboration() -> (
    None
):
    stored_owner = _nas(84, "20.10.10.6", "10788")
    ip_owner = _nas(156, "20.10.10.10", "10785")
    zabbix_host = {
        "hostid": "10788",
        "host": "ambiguous-router",
        "name": "Ambiguous Router",
        "interfaces": [{"type": "2", "main": "1", "ip": "20.10.10.10"}],
    }

    matched, _, basis = _match_nas_to_zabbix_host(
        [stored_owner, ip_owner],
        zabbix_host,
    )

    assert matched is None
    assert basis == "identity_conflict"
