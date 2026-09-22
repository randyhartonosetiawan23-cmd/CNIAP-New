import secrets
from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING
from unittest.mock import AsyncMock, patch

import pytest
from app.domains.observability.models.nas_outage_model import (
    AnnotationAction,
    NasOutageAnnotation,
    NasOutageIncident,
    OutageSeverity,
    OutageStatus,
)
from app.domains.radius.models import Nas, NasType
from app.domains.radius.schemas.nas import NasCreate, NasUpdate
from app.domains.radius.services.dynamic_nas_service import dynamic_nas_service
from app.domains.radius.services.nas_health_service import nas_health_service
from app.domains.radius.services.nas_import_service import nas_import_service
from app.domains.radius.services.nas_service import nas_service
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


def get_random_ip():
    return (
        f"10.{secrets.randbelow(255)}.{secrets.randbelow(255)}.{secrets.randbelow(255)}"
    )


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
        patch(
            "app.domains.radius.services.nas_service.nas_service._sync_to_external_engines",
            new_callable=AsyncMock,
        ),
    ):
        yield


# =============================================================================
# NasService Tests
# =============================================================================
class TestNasService:
    # [2026-07-20] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Added a regression test for persistent-interface fallback DB failures.
    # REASON  : A swallowed fallback query error left the request transaction aborted,
    #           causing later DELETE audit work to fail with PendingRollbackError.
    # IMPACT  : NAS detail transaction isolation and subsequent request DB operations.
    # REF     : NAS-PERSISTENT-FALLBACK-SAVEPOINT-2026-07-20
    @pytest.mark.asyncio
    async def test_get_isolates_persistent_interface_fallback_failure(
        self,
        db_session: AsyncSession,
    ):
        nas = Nas(
            nasname=get_random_ip(),
            shortname="fallback-savepoint",
            secret="Secret123A1",
        )
        db_session.add(nas)
        await db_session.commit()
        await db_session.refresh(nas)

        async def fail_persistent_overlay(
            session: AsyncSession,
            _nas_id: int,
        ) -> list[dict[str, object]]:
            await session.execute(text("SELECT 1 / 0"))
            return []

        with (
            patch.object(
                nas_service,
                "_load_snmp_states",
                new=AsyncMock(return_value={}),
            ),
            patch.object(
                nas_service,
                "_load_persistent_interface_overlay",
                side_effect=fail_persistent_overlay,
            ),
            patch.object(
                nas_service,
                "_apply_telemetry_channels",
                new=AsyncMock(),
            ),
        ):
            fetched = await nas_service.get(db_session, nas.id)

        assert fetched is not None
        result = await db_session.execute(select(Nas).where(Nas.id == nas.id))
        assert result.scalar_one().id == nas.id

    # [DATE: 2026-08-24] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Lock verified storage and provenance into NAS detail reads.
    # REASON  : The detail overlay previously dropped Redis storage bytes and metadata.
    # IMPACT  : /radius/nas/{id} response and NAS detail UI telemetry.
    # REF     : NAS-SNMP-MULTIVENDOR-PROFILE-2026-08-24
    @pytest.mark.asyncio
    async def test_get_projects_verified_storage_and_provenance(
        self,
        db_session: AsyncSession,
    ):
        nas = Nas(
            nasname=get_random_ip(),
            shortname="storage-detail",
            secret="Secret123A1",
        )
        db_session.add(nas)
        await db_session.commit()
        await db_session.refresh(nas)

        with (
            patch.object(
                nas_service,
                "_load_snmp_states",
                new=AsyncMock(
                    return_value={
                        int(nas.id): {
                            "storage_percent": "21.5",
                            "storage_size_bytes": "134217728",
                            "storage_metric_source": "host_resources_discovery",
                            "storage_semantics": "aggregate_fixed_disk",
                            "snmp_profile_version": "host-resources-v1",
                        },
                    },
                ),
            ),
            patch.object(
                nas_service,
                "_load_persistent_interface_overlay",
                new=AsyncMock(return_value=[]),
            ),
            patch.object(nas_service, "_apply_telemetry_channels", new=AsyncMock()),
        ):
            fetched = await nas_service.get(db_session, nas.id)

        assert fetched is not None
        assert fetched.storage_percent == 21.5
        assert fetched.storage_size_bytes == 134_217_728
        assert fetched.storage_metric_source == "host_resources_discovery"
        assert fetched.storage_semantics == "aggregate_fixed_disk"
        assert fetched.snmp_profile_version == "host-resources-v1"

    @pytest.mark.asyncio
    async def test_get_explicit_null_memory_clears_device_status_fallback(
        self,
        db_session: AsyncSession,
    ):
        from datetime import UTC, datetime

        nas = Nas(
            nasname=get_random_ip(),
            shortname="memory-null-detail",
            secret="Secret123A1",
        )
        db_session.add(nas)
        await db_session.commit()
        await db_session.refresh(nas)
        from app.domains.observability.models.monitoring_model import DeviceStatus

        db_session.add(
            DeviceStatus(
                nas_id=int(nas.id),
                memory_percent=88.0,
                last_seen=datetime.now(UTC),
            ),
        )
        await db_session.commit()

        with (
            patch.object(
                nas_service,
                "_load_snmp_states",
                new=AsyncMock(
                    return_value={
                        int(nas.id): {
                            "memory_percent": None,
                            "memory_metric_source": None,
                            "memory_metric_reason": "hr_storage_discovery_failed",
                        },
                    },
                ),
            ),
            patch.object(
                nas_service,
                "_load_persistent_interface_overlay",
                new=AsyncMock(return_value=[]),
            ),
            patch.object(nas_service, "_apply_telemetry_channels", new=AsyncMock()),
        ):
            fetched = await nas_service.get(db_session, nas.id)

        assert fetched is not None
        assert fetched.memory_percent is None
        assert fetched.memory_metric_source is None
        assert fetched.memory_metric_reason == "hr_storage_discovery_failed"

    @pytest.mark.asyncio
    async def test_create_nas(self, db_session: AsyncSession):
        nas_in = NasCreate(
            nasname=get_random_ip(),
            shortname="test_nas_1",
            type=NasType.MIKROTIK,
            secret="secret123A1",
            description="Test NAS",
        )
        nas = await nas_service.create(db_session, obj_in=nas_in, created_by="admin")
        assert nas.id is not None
        assert nas.nasname == nas_in.nasname
        # The service returns the model, which contains the raw secret, not the masked schema.
        assert nas.secret == "secret123A1"

    @pytest.mark.asyncio
    async def test_create_nas_auto_secret(self, db_session: AsyncSession):
        ip = get_random_ip()
        obj_in = NasCreate(nasname=ip, shortname=f"test-nas-{ip}")
        nas = await nas_service.create(db_session, obj_in=obj_in, created_by="admin")
        assert nas.nasname == ip
        assert nas.secret is not None

    @pytest.mark.asyncio
    async def test_create_nas_duplicate(self, db_session: AsyncSession):
        ip = get_random_ip()
        nas = Nas(nasname=ip, shortname=f"N-{ip}", secret="Secret123A1")
        db_session.add(nas)
        await db_session.commit()

        with pytest.raises((IntegrityError, ValueError)):
            obj_in = NasCreate(nasname=ip, shortname=f"N2-{ip}")
            await nas_service.create(db_session, obj_in=obj_in, created_by="admin")

    @pytest.mark.asyncio
    async def test_get_by_ip_and_nasname(self, db_session: AsyncSession):
        ip = get_random_ip()
        nas_in = NasCreate(nasname=ip, shortname="test_get_ip", secret="Secret123A1")
        await nas_service.create(db_session, obj_in=nas_in, created_by="admin")

        fetched_ip = await nas_service.get_by_ip(db_session, ip=ip)
        assert fetched_ip is not None
        assert fetched_ip.nasname == ip

        fetched_name = await nas_service.get_by_nasname(db_session, nasname=ip)
        assert fetched_name is not None
        assert fetched_name.shortname == "test_get_ip"

    @pytest.mark.asyncio
    async def test_update_nas_secret_rotation(self, db_session: AsyncSession):
        nas = Nas(nasname=get_random_ip(), shortname="rot", secret="OldSecret123A1")
        db_session.add(nas)
        await db_session.commit()
        await db_session.refresh(nas)

        update_data = NasUpdate(secret="NewSecret123A1")
        updated = await nas_service.update(db_session, db_obj=nas, obj_in=update_data)
        # Service update doesn't return schema usually, but model.
        # Actually checking if it works.
        assert updated is not None

    # ============================================================
    # 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    # ============================================================
    # [DATE: 2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE      : Add regression coverage for raw NAS update payloads containing the read mask.
    # REASON      : Internal callers can invoke NasService.update with a dict without Pydantic normalization.
    # RISK        : The masked SNMP community could overwrite the stored credential and stop polling.
    # MITIGATION  : The service must discard only the exact mask while preserving explicit replacements.
    # TESTING     : Focused NAS service regression test and full NAS service suite.
    # APPROVAL    : Pending security review.
    # REF         : NAS-SECURITY-COMMUNITY-MASK-2026-08-21
    # ============================================================
    @pytest.mark.asyncio
    async def test_update_nas_dict_ignores_masked_community(
        self,
        db_session: AsyncSession,
    ):
        nas = Nas(
            nasname=get_random_ip(),
            shortname="community-mask",
            secret="Secret123A1",
            community="private-community",
        )
        db_session.add(nas)
        await db_session.commit()
        await db_session.refresh(nas)

        updated = await nas_service.update(
            db_session,
            db_obj=nas,
            obj_in={"community": "********"},
        )

        await db_session.refresh(updated)
        assert updated.community == "private-community"

    @pytest.mark.asyncio
    async def test_remove_nas_with_zabbix_cleanup(self, db_session: AsyncSession):
        ip = get_random_ip()
        nas = Nas(nasname=ip, shortname="zbx", secret="Secret123A1")
        db_session.add(nas)
        await db_session.commit()
        await db_session.refresh(nas)

        from app.domains.observability.services.zabbix_service import zabbix_service

        with patch.object(
            zabbix_service,
            "delete_host_if_exists",
            new_callable=AsyncMock,
        ):
            # Soft delete
            deleted = await nas_service.remove(db_session, id=nas.id)
            assert deleted.is_deleted is True

            # Hard delete
            await nas_service.remove(db_session, id=nas.id, hard_delete=True)
            res = await db_session.execute(select(Nas).where(Nas.id == nas.id))
            assert res.scalars().first() is None


# =============================================================================
# NasImportService Tests
# =============================================================================
class TestNasImportService:
    @pytest.mark.asyncio
    async def test_nas_import_from_csv(self, db_session: AsyncSession):
        ip1, ip2 = get_random_ip(), get_random_ip()
        csv_data = f"nasname,shortname,type,description,secret\n{ip1},n1,mikrotik,desc,sec123A1\n{ip2},n2,cisco,desc,sec123B1"
        res = await nas_import_service.import_nas_from_csv(
            db_session,
            csv_data,
            created_by="admin",
        )
        assert res.total_rows == 2
        assert res.created == 2

    def test_generate_sample_csv(self):
        # [2026-05-17] engineer@sistem.id
        # CHANGE  : Converted assertion to search for bytes instead of string
        # REASON  : generate_sample_csv returns bytes, causing a TypeError when matched against a string
        # IMPACT  : test_nas_service
        # REF     : none
        csv = nas_import_service.generate_sample_csv()
        assert b"nasname,shortname,type" in csv


# =============================================================================
# NasHealthService Tests
# =============================================================================
class TestNasHealthService:
    @pytest.mark.asyncio
    async def test_check_all_nas_health(self, db_session: AsyncSession):
        ip = get_random_ip()
        nas = Nas(nasname=ip, shortname="localhost", secret="Secret123A1")
        db_session.add(nas)
        await db_session.commit()

        with patch("asyncio.create_subprocess_exec") as mp:
            proc = AsyncMock()
            proc.communicate.return_value = (b"64 bytes from 127.0.0.1", b"")
            proc.returncode = 0  # Success
            mp.return_value = proc

            await nas_health_service.check_all_nas(db_session)


# =============================================================================
# DynamicNasService Tests
# =============================================================================
class TestDynamicNasService:
    @pytest.mark.asyncio
    async def test_dynamic_adopt_nas_success(self, db_session: AsyncSession):
        # Use a proper network address
        ip = "10.0.0.100"
        with patch(
            "app.domains.radius.services.dynamic_nas_service.settings",
        ) as mock_s:
            mock_s.RADIUS_SECRET.get_secret_value.return_value = "auto-secretA1"
            mock_s.RADIUS_AUTO_ADOPT_SUBNETS = ["10.0.0.0/24"]

            # First time adoption
            nas = await dynamic_nas_service.try_adopt_nas(db_session, ip)
            assert nas is not None
            assert nas.nasname == ip


# [DATE: 2026-09-22] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add regression coverage for closing active outage records on NAS soft delete.
# REASON  : Soft-deleting a NAS previously left its outage incident open after monitoring excluded the NAS.
# IMPACT  : NAS deletion transaction, outage SLA lifecycle, and immutable outage annotations.
# REF     : NAS-OUTAGE-CLOSE-ON-SOFT-DELETE-2026-09-22
@pytest.mark.asyncio
async def test_remove_nas_closes_open_outage_incident(
    db_session: AsyncSession,
):
    nas = Nas(
        nasname=get_random_ip(),
        shortname="outage-close-on-delete",
        secret="Secret123A1",
        is_monitored=False,
    )
    db_session.add(nas)
    await db_session.commit()
    await db_session.refresh(nas)

    incident = NasOutageIncident(
        nas_id=int(nas.id),
        opened_at=datetime.now(UTC) - timedelta(minutes=5),
        status=OutageStatus.OPEN,
        severity=OutageSeverity.MAJOR,
        primary_signal="icmp",
    )
    db_session.add(incident)
    await db_session.commit()
    await db_session.refresh(incident)

    deleted = await nas_service.remove(db_session, id=nas.id)

    assert deleted is not None
    assert deleted.is_deleted is True

    incident_result = await db_session.execute(
        select(NasOutageIncident).where(NasOutageIncident.id == incident.id),
    )
    closed_incident = incident_result.scalar_one()
    assert closed_incident.status == OutageStatus.CLOSED
    assert closed_incident.closed_at is not None
    assert closed_incident.duration_seconds is not None
    assert closed_incident.sla_impact_seconds == closed_incident.duration_seconds

    annotation_result = await db_session.execute(
        select(NasOutageAnnotation).where(
            NasOutageAnnotation.outage_id == incident.id,
        ),
    )
    annotation = annotation_result.scalar_one()
    assert annotation.action == AnnotationAction.RESOLVED
    assert annotation.created_by == "system"
    assert annotation.annotation == (
        "NAS soft-deleted; outage incident automatically resolved"
    )
