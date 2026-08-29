# [2026-05-19] engineer@sistem.id
# CHANGE  : Added regression test for empty string 'last_seen' datetime validation.
# REASON  : Ensures newly created NAS with empty 'last_seen' in Redis do not trigger Pydantic serialization errors.
# IMPACT  : nas_service, NasRead validation stability
# REF     : none

from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from app.core.cache import cache
from app.core.config import settings
from app.domains.radius.models import NasType
from app.domains.radius.schemas.nas import (
    NasCreate,
    NasRead,
    NasRealtimeTelemetryEvent,
    NasTelemetryChannels,
    NasUpdate,
)
from app.domains.radius.services.nas_service import nas_service
from sqlalchemy.ext.asyncio import AsyncSession


@pytest.fixture(autouse=True)
def mock_zabbix_all():
    with (
        patch(
            "app.domains.observability.services.zabbix_service.zabbix_service.delete_host_if_exists",
            new_callable=AsyncMock,
        ),
        patch(
            "app.domains.observability.services.zabbix_service.zabbix_service.ensure_host_registered",
            new_callable=AsyncMock,
        ),
    ):
        yield


@pytest.mark.asyncio
async def test_nas_last_seen_empty_string_regression(db_session: AsyncSession):
    # 1. Register a new NAS device
    ip = "192.168.100.254"
    nas_in = NasCreate(
        nasname=ip,
        shortname="test_reg_nas",
        type=NasType.MIKROTIK,
        secret="secret123A1",
        description="Regression Test NAS",
    )

    # Create via service
    nas = await nas_service.create(db_session, obj_in=nas_in, created_by="admin")
    assert nas.id is not None

    # Mock the Redis telemetry cache to return an empty string for last_seen
    # simulating a newly created NAS telemetry state.
    mock_redis_state = {
        "status": "offline",
        "last_seen": "",
        "active_sessions": 0,
        "traffic_in_bps": 0,
        "traffic_out_bps": 0,
    }

    with patch(
        "app.domains.observability.services.zabbix_rpc_service.zabbix_rpc_service.get_nas_telemetry",
        new_callable=AsyncMock,
        return_value=mock_redis_state,
    ):
        # Retrieve the newly created NAS to trigger _overlay_telemetry
        fetched_nas = await nas_service.get(db_session, id=nas.id)

        assert fetched_nas is not None
        assert fetched_nas.nasname == ip

        # Verify that empty string last_seen was successfully normalized to None
        assert fetched_nas.last_seen is None

        # Validate that NasRead schema successfully validates the object
        # without raising datetime parsing ValidationError
        validated_schema = NasRead.model_validate(fetched_nas)
        assert validated_schema.last_seen is None
        assert validated_schema.nasname == ip


# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-07-20] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Add regression coverage preventing SNMP community disclosure in NAS responses.
# REASON      : Runtime NAS list/detail responses exposed the configured SNMP v1/v2c credential.
# RISK        : A failed mask exposes device credentials to every RADIUS_READ consumer.
# MITIGATION  : Assert the response schema always replaces a configured community with the standard sentinel.
# TESTING     : Focused pytest plus NAS domain regression suite.
# APPROVAL    : Pending security review.
# REF         : NAS-SECURITY-COMMUNITY-MASK-2026-07-20
# ============================================================
def test_nas_read_masks_snmp_community():
    response = NasRead.model_validate(
        {
            "id": 1,
            "nasname": "192.0.2.10",
            "shortname": "edge-1",
            "type": "mikrotik",
            "secret": "RadiusSecret123!",
            "community": "private-community",
        },
    )

    assert response.community == "********"


# [DATE: 2026-07-20] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Prevent masked SNMP communities from appearing in normalized PATCH payloads.
# REASON  : Non-frontend API clients may round-trip a masked NasRead response into NasUpdate.
# IMPACT  : NAS credential rotation safety for PATCH consumers.
# REF     : NAS-SECURITY-COMMUNITY-MASK-2026-07-20
def test_nas_update_omits_masked_snmp_community():
    update = NasUpdate.model_validate({"community": "********"})
    assert "community" not in update.model_dump(exclude_unset=True)


# [2026-05-31] Codex
# CHANGE  : Add regression coverage for DB0 cluster hash-tag keys and normalized ICMP channel defaults.
# REASON  : NAS readers must preserve the namespaced Redis contract and expose ICMP separately from SNMP.
# IMPACT  : NAS telemetry read-model compatibility.
# REF     : NAS-REDIS-CHANNEL-OWNERSHIP

# [DATE: 2026-07-27] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Lock Rust-owned telemetry channel key format to the deployed contract.
# REASON  : Backend used literal Redis hash-tag braces while Rust writes plain NAS IDs, causing live ICMP/SNMP state to be ignored.
# IMPACT  : NAS list/detail telemetry overlay and status badges.
# REF     : NAS-REDIS-CHANNEL-OWNERSHIP


def test_nas_canonical_channel_key_matches_rust_owned_channel_contract():
    assert nas_service._canonical_channel_key(42, "snmp") == "cniap:nas:42:snmp"
    assert nas_service._canonical_channel_key(42, "icmp") == "cniap:nas:42:icmp"


# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-27] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Lock dynamic SNMP schema writes to canonical Redis DB0.
# REASON      : Rust reads its schema from the shared DB0 connection; writing
#               only to legacy DB2/DB1 paths creates deployment-dependent polls.
# RISK        : Schema synchronization crosses FastAPI, Zabbix, Redis, and Rust.
# MITIGATION  : Revert the schema writer change; the existing schema key remains.
# TESTING     : Unit contract test plus Helm rendering and live Rust poll validation.
# APPROVAL    : Pending repository review.
# REF         : NAS-REDIS-DB0-CANONICAL-2026-08-27
# ============================================================
@pytest.mark.asyncio
async def test_sync_zabbix_template_writes_schema_only_to_canonical_db0():
    zabbix_client = SimpleNamespace(
        get_host_by_ip=AsyncMock(return_value={"hostid": "host-42"}),
        get_items=AsyncMock(
            return_value=[
                {
                    "itemid": "item-1",
                    "name": "CPU",
                    "key_": "system.cpu",
                    "snmp_oid": "1.3.6.1.2.1.25.3.3.1.2.1",
                    "units": "%",
                },
            ],
        ),
    )
    nas = SimpleNamespace(id=42, nasname="192.0.2.42")

    with (
        patch(
            "app.domains.observability.services.zabbix_service.zabbix_service.client",
            zabbix_client,
        ),
        patch.object(cache, "set", new=AsyncMock()) as cache_set,
    ):
        assert await nas_service.sync_zabbix_template_to_redis(nas) is True

    cache_set.assert_awaited_once_with(
        "telemetry:nas:42:schema",
        [
            {
                "itemid": "item-1",
                "name": "CPU",
                "key": "system.cpu",
                "oid": "1.3.6.1.2.1.25.3.3.1.2.1",
                "units": "%",
            },
        ],
        ttl=None,
        db_index=settings.REDIS_DB,
    )


def test_nas_telemetry_channels_include_icmp_default():
    channels = NasTelemetryChannels()
    assert channels.icmp.source == "rust_icmp"
    assert channels.icmp.reason == "no_icmp_sample"


# [2026-05-31] Codex
# CHANGE  : Add regression coverage for typed NAS realtime websocket payload normalization.
# REASON  : Backend fan-out now validates metric.update payloads against a tolerant schema and must preserve additive metadata plus legacy telemetry fields.
# IMPACT  : Realtime NAS websocket contract stability.
# REF     : docs/architecture/inter_service_contracts.md
def test_nas_realtime_telemetry_event_accepts_additive_payload():
    event = NasRealtimeTelemetryEvent.model_validate(
        {
            "nas_id": "42",
            "status": "online",
            "traffic_in_bps": 1024,
            "traffic_out_bps": 2048,
            "memory_percent": 4.75,
            "memory_metric_source": "host_resources_discovery",
            "storage_percent": 21.5,
            "storage_size_bytes": 134_217_728,
            "storage_metric_source": "host_resources_discovery",
            "snmp_profile_version": "host-resources-v1",
            "source": "rust_engine",
            "channel": "snmp",
            "contract_version": "nas.telemetry.v1",
            "timestamp": "2026-05-31T00:00:00+00:00",
            "subject": "telemetry.nas.42.update",
            "extra_probe": "preserved",
        },
    )

    dumped = event.model_dump(mode="json", exclude_none=True)
    assert event.nas_id == 42
    assert dumped["source"] == "rust_engine"
    assert dumped["channel"] == "snmp"
    assert dumped["subject"] == "telemetry.nas.42.update"
    assert dumped["storage_percent"] == 21.5
    assert dumped["storage_size_bytes"] == 134_217_728
    assert dumped["storage_metric_source"] == "host_resources_discovery"
    assert dumped["snmp_profile_version"] == "host-resources-v1"
    assert dumped["extra_probe"] == "preserved"
