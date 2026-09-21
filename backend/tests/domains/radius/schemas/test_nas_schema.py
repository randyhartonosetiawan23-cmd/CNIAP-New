# [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add NAS management-MAC and disabled-SNMPv3 validation regressions.
# REASON  : NAS PATCH dropped management_mac, and disabled SNMPv3 polling still
#           required credentials that cannot be used while polling is disabled.
# IMPACT  : NAS Pydantic create/update contract coverage only.
# REF     : NAS-FORM-CONTRACT-2026-09-21

import pytest
from app.domains.radius.models import SnmpVersion
from app.domains.radius.schemas.nas import NasCreate, NasUpdate
from pydantic import ValidationError


def _create_payload(**overrides: object) -> dict[str, object]:
    return {
        "nasname": "192.0.2.10",
        "shortname": "edge-10",
        "secret": "Secret123",
        **overrides,
    }


def test_nas_create_normalizes_management_mac() -> None:
    payload = NasCreate(
        **_create_payload(management_mac="aa-bb-cc-dd-ee-ff"),
    )

    assert payload.management_mac == "AA:BB:CC:DD:EE:FF"


def test_nas_update_accepts_and_normalizes_management_mac() -> None:
    payload = NasUpdate(management_mac="aa:bb:cc:dd:ee:ff")

    assert payload.management_mac == "AA:BB:CC:DD:EE:FF"
    assert "management_mac" in payload.model_dump(exclude_unset=True)


@pytest.mark.parametrize(
    "management_mac",
    [
        "aa:bb:cc:dd:ee",
        "aa:bb:cc:dd:ee:gg",
        "aabb.ccdd.eeff",
    ],
)
def test_nas_management_mac_rejects_invalid_format(management_mac: str) -> None:
    with pytest.raises(ValidationError, match="management_mac"):
        NasCreate(**_create_payload(management_mac=management_mac))


def test_nas_create_allows_missing_snmpv3_credentials_when_poller_disabled() -> None:
    payload = NasCreate(
        **_create_payload(
            snmp_version=SnmpVersion.V3,
            is_monitored=False,
        ),
    )

    assert payload.snmp_version is SnmpVersion.V3
    assert payload.is_monitored is False


def test_nas_create_requires_snmpv3_credentials_when_poller_enabled() -> None:
    with pytest.raises(ValidationError, match="snmp_auth_password"):
        NasCreate(
            **_create_payload(
                snmp_version=SnmpVersion.V3,
                is_monitored=True,
                snmp_security_name="snmp-admin",
            ),
        )
