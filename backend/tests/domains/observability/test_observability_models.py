# ==============================================================================
# Tests: Observability Domain - CNIAP Enterprise v0.9
# ==============================================================================
# Purpose: Comprehensive tests for AuditLog, MonitoringAlert, DeviceMetrics
# Coverage: Immutable audit, alert CRUD, metrics aggregation
# Security: Audit trail integrity, PII handling
# ==============================================================================

from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING

import pytest
import pytest_asyncio

if TYPE_CHECKING:
    from app.domains.identity.models.user_model import AdminUser
    from sqlalchemy.ext.asyncio import AsyncSession

from app.domains.observability.models.audit_model import (
    AdminLoginEvent,
    AuditLog,
)
from app.domains.observability.models.monitoring_model import (
    AlertSeverity,
    AlertStatus,
    DeviceMetrics,
    DeviceStatus,
    MonitoringAlert,
)
from app.domains.radius.models.radius_models import Nas, NasType
from sqlmodel import select

# ==============================================================================
# Fixtures
# ==============================================================================


@pytest_asyncio.fixture
async def sample_nas(db_session: AsyncSession) -> Nas:
    """Fixture: Create a sample NAS for testing."""
    nas = Nas(
        nasname="192.168.100.1",
        shortname="test-nas",
        type_=NasType.MIKROTIK,
        secret="testing123",
        description="Test NAS",
    )
    db_session.add(nas)
    await db_session.commit()
    await db_session.refresh(nas)
    return nas


@pytest_asyncio.fixture
async def sample_audit_log(
    db_session: AsyncSession,
    superuser: AdminUser,
) -> AuditLog:
    """Fixture: Create a sample audit log entry."""
    log = AuditLog(
        user_id=superuser.id,
        username=superuser.username,
        action="user.create",
        entity_type="admin_user",
        entity_id="123",
        ip_address="192.168.1.100",
        user_agent="pytest-client",
        details={"created_user": "new_user@campus.edu"},
        success=True,
    )
    db_session.add(log)
    await db_session.commit()
    await db_session.refresh(log)
    return log


@pytest_asyncio.fixture
async def sample_alert(db_session: AsyncSession) -> MonitoringAlert:
    """Fixture: Create a sample monitoring alert."""
    alert = MonitoringAlert(
        title="High Bandwidth Usage",
        severity=AlertSeverity.WARNING,
        host="Building A Router",
        host_ip="192.168.1.1",
        description="Bandwidth utilization exceeded 80%",
        status=AlertStatus.ACTIVE,
    )
    db_session.add(alert)
    await db_session.commit()
    await db_session.refresh(alert)
    return alert


@pytest_asyncio.fixture
async def sample_device_status(
    db_session: AsyncSession,
    sample_nas: Nas,
) -> DeviceStatus:
    """Fixture: Create a sample device status."""
    status = DeviceStatus(
        nas_id=sample_nas.id,
        is_online=True,
        last_seen=datetime.now(UTC),
        uptime_seconds=3600,
    )
    db_session.add(status)
    await db_session.commit()
    await db_session.refresh(status)
    return status


# ==============================================================================
# AuditLog Tests
# ==============================================================================


class TestAuditLogCRUD:
    """Test suite for AuditLog operations."""

    @pytest.mark.asyncio
    async def test_create_audit_log(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ) -> None:
        """Test: Create audit log entry."""
        log = AuditLog(
            user_id=superuser.id,
            username=superuser.username,
            action="config.update",
            entity_type="system_config",
            entity_id="app_settings",
            ip_address="10.20.0.1",
            details={"setting": "smtp_server", "new_value": "mail.campus.edu"},
            success=True,
        )
        db_session.add(log)
        await db_session.commit()
        await db_session.refresh(log)

        assert log.id is not None
        assert log.action == "config.update"
        assert log.timestamp is not None

    @pytest.mark.asyncio
    async def test_audit_log_read_only_timestamp(
        self,
        db_session: AsyncSession,
        sample_audit_log: AuditLog,
    ) -> None:
        """Test: Audit log timestamp is set on creation."""
        assert sample_audit_log.timestamp is not None
        assert isinstance(sample_audit_log.timestamp, datetime)

    @pytest.mark.asyncio
    async def test_audit_log_query_by_action(
        self,
        db_session: AsyncSession,
        sample_audit_log: AuditLog,
    ) -> None:
        """Test: Query audit logs by action type."""
        stmt = select(AuditLog).where(AuditLog.action == "user.create")
        result = await db_session.execute(stmt)
        logs = list(result.scalars().all())

        assert len(logs) >= 1
        assert any(log.action == "user.create" for log in logs)

    @pytest.mark.asyncio
    async def test_audit_log_query_by_user(
        self,
        db_session: AsyncSession,
        sample_audit_log: AuditLog,
        superuser: AdminUser,
    ) -> None:
        """Test: Query audit logs by username."""
        stmt = select(AuditLog).where(AuditLog.username == superuser.username)
        result = await db_session.execute(stmt)
        logs = list(result.scalars().all())

        assert len(logs) >= 1

    @pytest.mark.asyncio
    async def test_audit_log_with_null_details(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ) -> None:
        """Test: Create audit log without details."""
        log = AuditLog(
            user_id=superuser.id,
            username=superuser.username,
            action="session.expired",
            entity_type="session",
            entity_id="sess_abc123",
            ip_address="127.0.0.1",
            details=None,
            success=True,
        )
        db_session.add(log)
        await db_session.commit()

        assert log.details is None


# ==============================================================================
# AdminLoginEvent Tests
# ==============================================================================


class TestAdminLoginEvent:
    """Test suite for admin login event tracking."""

    @pytest.mark.asyncio
    async def test_create_login_event_success(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ) -> None:
        """Test: Record successful login event."""
        event = AdminLoginEvent(
            admin_user_id=superuser.id,
            username_attempted=superuser.username,
            client_ip="192.168.1.100",
            user_agent="Mozilla/5.0",
            success=True,
        )
        db_session.add(event)
        await db_session.commit()
        await db_session.refresh(event)

        assert event.id is not None
        assert event.success is True

    @pytest.mark.asyncio
    async def test_create_login_event_failure(self, db_session: AsyncSession) -> None:
        """Test: Record failed login event."""
        event = AdminLoginEvent(
            admin_user_id=None,  # Unknown user
            username_attempted="hacker",
            client_ip="203.0.113.1",
            user_agent="curl/7.0",
            success=False,
            failure_reason="Invalid credentials",
        )
        db_session.add(event)
        await db_session.commit()

        assert event.success is False
        assert event.failure_reason == "Invalid credentials"


# ==============================================================================
# MonitoringAlert Tests
# ==============================================================================


class TestMonitoringAlertCRUD:
    """Test suite for MonitoringAlert CRUD operations."""

    @pytest.mark.asyncio
    async def test_create_alert(self, db_session: AsyncSession) -> None:
        """Test: Create monitoring alert."""
        alert = MonitoringAlert(
            title="Device Offline",
            severity=AlertSeverity.CRITICAL,
            host="Core Switch",
            description="Device unreachable for 5 minutes",
        )
        db_session.add(alert)
        await db_session.commit()
        await db_session.refresh(alert)

        assert alert.id is not None
        assert alert.severity == AlertSeverity.CRITICAL
        assert alert.status == AlertStatus.ACTIVE

    @pytest.mark.asyncio
    async def test_acknowledge_alert(
        self,
        db_session: AsyncSession,
        sample_alert: MonitoringAlert,
    ) -> None:
        """Test: Acknowledge an alert."""
        sample_alert.status = AlertStatus.ACKNOWLEDGED
        sample_alert.acknowledged_by = "admin"
        sample_alert.acknowledged_at = datetime.now(UTC)
        db_session.add(sample_alert)
        await db_session.commit()
        await db_session.refresh(sample_alert)

        assert sample_alert.status == AlertStatus.ACKNOWLEDGED
        assert sample_alert.acknowledged_by == "admin"

    @pytest.mark.asyncio
    async def test_resolve_alert(
        self,
        db_session: AsyncSession,
        sample_alert: MonitoringAlert,
    ) -> None:
        """Test: Resolve an alert."""
        sample_alert.status = AlertStatus.RESOLVED
        sample_alert.resolved_at = datetime.now(UTC)
        db_session.add(sample_alert)
        await db_session.commit()

        assert sample_alert.status == AlertStatus.RESOLVED

    @pytest.mark.asyncio
    async def test_query_unresolved_alerts(
        self,
        db_session: AsyncSession,
        sample_alert: MonitoringAlert,
    ) -> None:
        """Test: Query unresolved alerts."""
        stmt = select(MonitoringAlert).where(
            MonitoringAlert.status != AlertStatus.RESOLVED,
        )
        result = await db_session.execute(stmt)
        alerts = list(result.scalars().all())

        assert len(alerts) >= 1

    @pytest.mark.asyncio
    async def test_alert_severity_levels(self, db_session: AsyncSession) -> None:
        """Test: Different severity levels."""
        severities = [AlertSeverity.INFO, AlertSeverity.WARNING, AlertSeverity.CRITICAL]

        for sev in severities:
            alert = MonitoringAlert(
                title=f"Test {sev} alert",
                severity=sev,
                host=f"test-host-{sev.value}",
                description="Test alert",
            )
            db_session.add(alert)

        await db_session.commit()

        stmt = select(MonitoringAlert).where(
            MonitoringAlert.severity == AlertSeverity.CRITICAL,
        )
        result = await db_session.execute(stmt)
        critical = list(result.scalars().all())

        assert len(critical) >= 1


# ==============================================================================
# DeviceStatus Tests
# ==============================================================================


class TestDeviceStatus:
    """Test suite for DeviceStatus tracking."""

    @pytest.mark.asyncio
    async def test_device_online_status(
        self,
        db_session: AsyncSession,
        sample_device_status: DeviceStatus,
    ) -> None:
        """Test: Device shows as online."""
        assert sample_device_status.is_online is True
        assert sample_device_status.last_seen is not None

    @pytest.mark.asyncio
    async def test_device_offline_detection(
        self,
        db_session: AsyncSession,
        sample_nas: Nas,
    ) -> None:
        """Test: Device marked as offline."""
        # Create a second NAS for this test to avoid unique constraint if sample_nas already used
        nas2 = Nas(
            nasname="192.168.100.2",
            shortname="nas2",
            secret="secret",
            type_=NasType.CISCO,
        )
        db_session.add(nas2)
        await db_session.commit()
        await db_session.refresh(nas2)

        status = DeviceStatus(
            nas_id=nas2.id,
            is_online=False,
            last_seen=datetime.now(UTC) - timedelta(hours=1),
        )
        db_session.add(status)
        await db_session.commit()

        assert status.is_online is False


# ==============================================================================
# DeviceMetrics Tests
# ==============================================================================


class TestDeviceMetrics:
    """Test suite for DeviceMetrics recording."""

    @pytest.mark.asyncio
    async def test_create_metrics_record(
        self,
        db_session: AsyncSession,
        sample_nas: Nas,
    ) -> None:
        """Test: Create device metrics record."""
        metrics = DeviceMetrics(
            device_id=sample_nas.id,
            time=datetime.now(UTC),
            cpu_percent=45.5,
        )
        db_session.add(metrics)
        await db_session.commit()
        await db_session.refresh(metrics)

        assert metrics.id is not None
        assert metrics.cpu_percent == 45.5

    @pytest.mark.asyncio
    async def test_metrics_time_series(
        self,
        db_session: AsyncSession,
        sample_nas: Nas,
    ) -> None:
        """Test: Multiple metrics records for time series."""
        now = datetime.now(UTC)

        for i in range(5):
            metrics = DeviceMetrics(
                device_id=sample_nas.id,
                time=now - timedelta(minutes=i * 5),
                bytes_in=1000 * i,
                bytes_out=500 * i,
            )
            db_session.add(metrics)

        await db_session.commit()

        stmt = (
            select(DeviceMetrics)
            .where(DeviceMetrics.device_id == sample_nas.id)
            .order_by(DeviceMetrics.time.desc())
        )
        result = await db_session.execute(stmt)
        records = list(result.scalars().all())

        assert len(records) >= 5


# ==============================================================================
# Edge Cases
# ==============================================================================


class TestObservabilityEdgeCases:
    """Test suite for edge cases."""

    @pytest.mark.asyncio
    async def test_audit_log_large_details(
        self,
        db_session: AsyncSession,
        superuser: AdminUser,
    ) -> None:
        """Test: Audit log with large details payload."""
        large_details = {"items": [f"item_{i}" for i in range(100)]}

        log = AuditLog(
            user_id=superuser.id,
            username=superuser.username,
            action="bulk.operation",
            entity_type="batch",
            ip_address="127.0.0.1",
            details=large_details,
            success=True,
        )
        db_session.add(log)
        await db_session.commit()

        assert len(log.details["items"]) == 100

    @pytest.mark.asyncio
    async def test_alert_without_external_id(self, db_session: AsyncSession) -> None:
        """Test: Alert with minimal info."""
        alert = MonitoringAlert(
            title="Internal Alert",
            severity=AlertSeverity.INFO,
            host="Server 1",
        )
        db_session.add(alert)
        await db_session.commit()

        assert alert.external_id is None
