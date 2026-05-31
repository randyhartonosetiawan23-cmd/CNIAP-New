# [2026-05-19] engineer@sistem.id
# CHANGE  : Added regression test for empty string 'last_seen' datetime validation.
# REASON  : Ensures newly created NAS with empty 'last_seen' in Redis do not trigger Pydantic serialization errors.
# IMPACT  : nas_service, NasRead validation stability
# REF     : none

from unittest.mock import AsyncMock, patch
import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.domains.radius.models import Nas, NasType
from app.domains.radius.schemas.nas import NasCreate, NasRead, NasRealtimeTelemetryEvent, NasTelemetryChannels
from app.domains.radius.services.nas_service import nas_service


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


# [2026-05-31] Codex
# CHANGE  : Add regression coverage for DB0 cluster hash-tag keys and normalized ICMP channel defaults.
# REASON  : NAS readers must preserve the namespaced Redis contract and expose ICMP separately from SNMP.
# IMPACT  : NAS telemetry read-model compatibility.
# REF     : NAS-REDIS-CHANNEL-OWNERSHIP

def test_nas_canonical_channel_key_uses_cluster_hash_tag():
    assert nas_service._canonical_channel_key(42, "snmp") == "cniap:nas:{42}:snmp"
    assert nas_service._canonical_channel_key(42, "icmp") == "cniap:nas:{42}:icmp"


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
    assert dumped["extra_probe"] == "preserved"
