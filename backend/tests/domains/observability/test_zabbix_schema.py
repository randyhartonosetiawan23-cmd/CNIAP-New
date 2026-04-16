from app.domains.observability.schemas.zabbix_schema import (
    ZabbixEventPayload,
    ZabbixHostPayload,
)
from app.domains.radius.models import SnmpVersion


def test_zabbix_host_payload():
    payload = ZabbixHostPayload(
        host="router-01",
        name="Main Router",
        ip_address="192.168.1.1",
        snmp_version=SnmpVersion.V2C,
        groups=["Network", "Routers"],
        templates=["Template SNMP Device"],
    )
    assert payload.host == "router-01"
    assert str(payload.ip_address) == "192.168.1.1"
    assert "Network" in payload.groups


def test_zabbix_event_payload():
    event = ZabbixEventPayload(
        event_id=1001,
        trigger_id=2001,
        host_name="router-01",
        host_ip="192.168.1.1",
        severity=4,
        message="High CPU usage",
        timestamp=1678886400,
        tags={"component": "cpu"},
    )
    assert event.event_id == 1001
    assert event.severity == 4
    assert event.tags["component"] == "cpu"
