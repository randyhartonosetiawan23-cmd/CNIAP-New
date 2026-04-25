"""
Monitoring Service Tests.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest
from app.domains.observability.models.monitoring_model import (
    AlertSeverity,
    AlertSource,
    AlertStatus,
)
from app.domains.observability.services.monitoring_service import monitoring_service

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


class TestMonitoringService:
    @pytest.mark.asyncio
    async def test_create_and_get_alert(self, db_session: AsyncSession) -> None:
        """Test creating and retrieving an alert."""
        alert = await monitoring_service.create_alert(
            db_session,
            host="server-01",
            title="High CPU",
            severity=AlertSeverity.CRITICAL,
            source=AlertSource.INTERNAL,
        )
        assert alert.id is not None
        assert alert.status == AlertStatus.ACTIVE

        # Get by ID
        found = await monitoring_service.get_alert_by_id(db_session, alert.id)
        assert found.id == alert.id

        # Get Alerts list
        alerts = await monitoring_service.get_alerts(db_session, host="server")
        assert len(alerts) >= 1
        assert alerts[0].title == "High CPU"

    @pytest.mark.asyncio
    async def test_acknowledge_alert(self, db_session: AsyncSession) -> None:
        """Test alert acknowledgement."""
        alert = await monitoring_service.create_alert(
            db_session,
            host="server-02",
            title="Disk Full",
        )

        updated = await monitoring_service.acknowledge_alert(
            db_session,
            alert.id,
            acknowledged_by="admin",
        )
        assert updated.status == AlertStatus.ACKNOWLEDGED
        assert updated.acknowledged_by == "admin"
        assert updated.acknowledged_at is not None

    @pytest.mark.asyncio
    async def test_resolve_alert(self, db_session: AsyncSession) -> None:
        """Test alert resolution."""
        alert = await monitoring_service.create_alert(
            db_session,
            host="server-03",
            title="Memory Leak",
        )

        updated = await monitoring_service.resolve_alert(db_session, alert.id)
        assert updated.status == AlertStatus.RESOLVED
        assert updated.resolved_at is not None

    @pytest.mark.asyncio
    async def test_zabbix_webhook_new_problem(self, db_session: AsyncSession) -> None:
        """Test Zabbix webhook creates new alert."""
        alert = await monitoring_service.handle_zabbix_webhook(
            db_session,
            event_id="1001",
            trigger_id="999",
            trigger_name="Zabbix Test Trigger",
            host="zabbix-host",
            host_ip="192.168.1.50",
            severity="High",
            status="PROBLEM",
            event_time="2026-01-27 10:00:00",
        )

        assert alert.source == AlertSource.ZABBIX
        assert alert.external_id == "1001"
        assert alert.severity == AlertSeverity.HIGH
        assert alert.status == AlertStatus.ACTIVE

    @pytest.mark.asyncio
    async def test_zabbix_webhook_existing_problem_update(
        self,
        db_session: AsyncSession,
    ) -> None:
        """Test Zabbix webhook updates existing alert."""
        # Create initial alert
        await monitoring_service.handle_zabbix_webhook(
            db_session,
            event_id="1002",
            trigger_id="999",
            trigger_name="Initial Trigger",
            host="zabbix-host",
            host_ip="192.168.1.50",
            severity="Warning",
            status="PROBLEM",
            event_time="2026-01-27 10:00:00",
        )

        # Send update (Escalation)
        updated = await monitoring_service.handle_zabbix_webhook(
            db_session,
            event_id="1002",
            trigger_id="999",
            trigger_name="Escalated Trigger",
            host="zabbix-host",
            host_ip="192.168.1.50",
            severity="Disaster",
            status="PROBLEM",
            event_time="2026-01-27 10:05:00",
        )

        assert updated.severity == AlertSeverity.CRITICAL
        assert updated.title == "Escalated Trigger"

    @pytest.mark.asyncio
    async def test_zabbix_webhook_recovery(self, db_session: AsyncSession) -> None:
        """Test Zabbix webhook resolves alert."""
        # Create problem
        await monitoring_service.handle_zabbix_webhook(
            db_session,
            event_id="1003",
            trigger_id="888",
            trigger_name="Recoverable Error",
            host="zabbix-host",
            host_ip=None,
            severity="Average",
            status="PROBLEM",
            event_time="2026-01-27 10:00:00",
        )

        # Send recovery
        resolved = await monitoring_service.handle_zabbix_webhook(
            db_session,
            event_id="1003",
            trigger_id="888",
            trigger_name="Recoverable Error",
            host="zabbix-host",
            host_ip=None,
            severity="Average",
            status="OK",
            event_time="2026-01-27 10:00:00",
            recovery_time="2026-01-27 10:10:00",
        )

        assert resolved.status == AlertStatus.RESOLVED
        assert resolved.details["recovery_time"] == "2026-01-27 10:10:00"

    @pytest.mark.asyncio
    async def test_device_status_upsert(self, db_session: AsyncSession) -> None:
        """Test device status update."""
        # Create prerequisite NAS
        from app.domains.radius.models.radius_models import Nas, NasType

        nas_obj = Nas(
            nasname="1.1.1.1",
            shortname="test",
            type_=NasType.OTHER,
            secret="secret",
        )
        db_session.add(nas_obj)
        await db_session.commit()
        await db_session.refresh(nas_obj)

        status = await monitoring_service.update_device_status(
            db_session,
            nas_id=nas_obj.id,
            is_online=True,
            uptime_seconds=3600,
            cpu_percent=10.5,
        )

        assert status.is_online is True
        assert status.cpu_percent == 10.5

        # Update again
        updated = await monitoring_service.update_device_status(
            db_session,
            nas_id=nas_obj.id,
            is_online=False,
        )

        assert updated.nas_id == status.nas_id
        assert updated.is_online is False

    @pytest.mark.asyncio
    async def test_summaries(self, db_session: AsyncSession) -> None:
        """Test dashboard summaries."""
        # Ensure data exists
        await monitoring_service.create_alert(
            db_session,
            host="s1",
            title="A1",
            severity=AlertSeverity.CRITICAL,
        )

        # Create NAS for status
        from app.domains.radius.models.radius_models import Nas, NasType

        nas_obj = Nas(
            nasname="2.2.2.2",
            shortname="test2",
            type_=NasType.OTHER,
            secret="secret",
        )
        db_session.add(nas_obj)
        await db_session.commit()
        await db_session.refresh(nas_obj)

        await monitoring_service.update_device_status(
            db_session,
            nas_id=nas_obj.id,
            is_online=True,
        )

        alert_summary = await monitoring_service.get_alert_summary(db_session)
        assert "by_severity" in alert_summary

        device_summary = await monitoring_service.get_device_status_summary(db_session)
        assert "online" in device_summary
