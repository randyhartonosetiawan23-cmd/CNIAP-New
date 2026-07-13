"""Monitoring Service - Alert Management and Device Status.

Handles Zabbix webhook alerts and device status caching.
"""

from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any, ClassVar

from sqlalchemy import text
from sqlmodel import select
from structlog import get_logger

from app.domains.observability.models.monitoring_model import (
    AlertSeverity,
    AlertSource,
    AlertStatus,
    DeviceStatus,
    MonitoringAlert,
)

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.monitoring")


def utcnow() -> datetime:
    """Helper timezone-aware UTC timestamp."""
    return datetime.now(UTC)


class MonitoringService:
    """Service for monitoring alerts and device status.
    """

    # Zabbix severity mapping
    ZABBIX_SEVERITY_MAP: ClassVar[dict[str, AlertSeverity]] = {
        "Disaster": AlertSeverity.CRITICAL,
        "High": AlertSeverity.HIGH,
        "Average": AlertSeverity.MEDIUM,
        "Warning": AlertSeverity.WARNING,
        "Information": AlertSeverity.INFO,
        "Not classified": AlertSeverity.INFO,
        "disaster": AlertSeverity.CRITICAL,
        "high": AlertSeverity.HIGH,
        "average": AlertSeverity.MEDIUM,
        "medium": AlertSeverity.MEDIUM,
        "warning": AlertSeverity.WARNING,
        "information": AlertSeverity.INFO,
        "info": AlertSeverity.INFO,
        "not classified": AlertSeverity.INFO,
        "5": AlertSeverity.CRITICAL,
        "4": AlertSeverity.HIGH,
        "3": AlertSeverity.MEDIUM,
        "2": AlertSeverity.WARNING,
        "1": AlertSeverity.INFO,
        "0": AlertSeverity.INFO,
    }

    SEVERITY_TO_INT: ClassVar[dict[AlertSeverity, int]] = {
        AlertSeverity.INFO: 1,
        AlertSeverity.WARNING: 2,
        AlertSeverity.MEDIUM: 3,
        AlertSeverity.HIGH: 4,
        AlertSeverity.CRITICAL: 5,
    }

    # ==========================================================================
    # ALERT MANAGEMENT
    # ==========================================================================

    async def get_alerts(
        self,
        session: AsyncSession,
        status: AlertStatus | None = None,
        severity: AlertSeverity | None = None,
        host: str | None = None,
        limit: int = 100,
    ) -> list[MonitoringAlert]:
        """Get alerts with optional filters."""
        stmt = select(MonitoringAlert).order_by(MonitoringAlert.triggered_at.desc())

        if status:
            stmt = stmt.where(MonitoringAlert.status == status)
        if severity:
            stmt = stmt.where(MonitoringAlert.severity == severity)
        if host:
            stmt = stmt.where(MonitoringAlert.host.ilike(f"%{host}%"))

        stmt = stmt.limit(limit)
        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def get_active_alerts(
        self,
        session: AsyncSession,
        limit: int = 50,
    ) -> list[MonitoringAlert]:
        """Get only active (unresolved) alerts."""
        return await self.get_alerts(session, status=AlertStatus.ACTIVE, limit=limit)

    async def get_alert_by_id(
        self,
        session: AsyncSession,
        alert_id: int,
    ) -> MonitoringAlert | None:
        """Get a specific alert."""
        stmt = select(MonitoringAlert).where(MonitoringAlert.id == alert_id)
        result = await session.execute(stmt)
        return result.scalar_one_or_none()

    async def create_alert(
        self,
        session: AsyncSession,
        host: str,
        title: str,
        severity: AlertSeverity = AlertSeverity.INFO,
        source: AlertSource = AlertSource.INTERNAL,
        external_id: str | None = None,
        host_ip: str | None = None,
        description: str | None = None,
        details: dict[str, Any] | None = None,
        site_id: int | None = None,
        nas_id: int | None = None,
    ) -> MonitoringAlert:
        """Create a new alert."""
        alert = MonitoringAlert(
            source=source,
            external_id=external_id,
            host=host,
            host_ip=host_ip,
            severity=severity,
            title=title,
            description=description,
            status=AlertStatus.ACTIVE,
            triggered_at=utcnow(),
            details=details or {},
            site_id=site_id,
            nas_id=nas_id,
        )

        session.add(alert)
        await session.commit()
        await session.refresh(alert)

        logger.info(
            "monitoring.alert.created",
            alert_id=alert.id,
            host=host,
            severity=severity.value,
        )
        return alert

    async def acknowledge_alert(
        self,
        session: AsyncSession,
        alert_id: int,
        acknowledged_by: str,
    ) -> MonitoringAlert | None:
        """Acknowledge an alert."""
        alert = await self.get_alert_by_id(session, alert_id)
        if not alert:
            return None

        alert.status = AlertStatus.ACKNOWLEDGED
        alert.acknowledged_at = utcnow()
        alert.acknowledged_by = acknowledged_by

        session.add(alert)
        await session.commit()
        await session.refresh(alert)

        logger.info(
            "monitoring.alert.acknowledged",
            alert_id=alert_id,
            by=acknowledged_by,
        )
        return alert

    async def resolve_alert(
        self,
        session: AsyncSession,
        alert_id: int,
    ) -> MonitoringAlert | None:
        """Resolve an alert."""
        alert = await self.get_alert_by_id(session, alert_id)
        if not alert:
            return None

        alert.status = AlertStatus.RESOLVED
        alert.resolved_at = utcnow()

        session.add(alert)
        await session.commit()
        await session.refresh(alert)

        logger.info("monitoring.alert.resolved", alert_id=alert_id)
        return alert

    # ==========================================================================
    # ZABBIX WEBHOOK HANDLER
    # ==========================================================================

    async def handle_zabbix_webhook(
        self,
        session: AsyncSession,
        event_id: str,
        trigger_id: str,
        trigger_name: str,
        host: str,
        host_ip: str | None,
        severity: str,
        status: str,
        event_time: str,
        recovery_time: str | None = None,
    ) -> MonitoringAlert:
        """Handle incoming Zabbix webhook.

        Creates new alert for PROBLEM status, or resolves for OK status.
        """
        # [2026-07-11] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE  : Normalize webhook severity/status and broadcast realtime alert events.
        # REASON  : Zabbix webhook macros can send lowercase/numeric values; persisted alerts must update frontend immediately.
        # IMPACT  : Zabbix webhook persistence and WebSocket alert delivery.
        # REF     : none
        normalized_severity = str(severity or "Information").strip()
        alert_severity = self.ZABBIX_SEVERITY_MAP.get(
            normalized_severity,
            self.ZABBIX_SEVERITY_MAP.get(normalized_severity.lower(), AlertSeverity.INFO),
        )
        status_token = str(status or "PROBLEM").strip().upper()
        is_problem = status_token in {"PROBLEM", "1", "TRUE"}
        severity_int = self.SEVERITY_TO_INT.get(alert_severity, 1)

        if is_problem:
            # Check if alert already exists
            existing = await self._get_alert_by_external_id(
                session,
                AlertSource.ZABBIX,
                event_id,
            )

            if existing:
                # Update existing alert
                existing.severity = alert_severity
                existing.title = trigger_name
                session.add(existing)
                await session.commit()
                await session.refresh(existing)
                from app.core.websocket import notify_alert, notify_zabbix_problem

                await notify_zabbix_problem(event_id, host, trigger_name, severity_int)
                await notify_alert(str(existing.id), alert_severity.value, trigger_name, host)
                return existing

            # Create new alert
            alert = await self.create_alert(
                session,
                host=host,
                title=trigger_name,
                severity=alert_severity,
                source=AlertSource.ZABBIX,
                external_id=event_id,
                host_ip=host_ip,
                details={
                    "trigger_id": trigger_id,
                    "event_time": event_time,
                    "zabbix_severity": severity,
                },
            )
            from app.core.websocket import notify_alert, notify_zabbix_problem

            await notify_zabbix_problem(event_id, host, trigger_name, severity_int)
            await notify_alert(str(alert.id), alert_severity.value, trigger_name, host)
            return alert
        # OK status = resolve alert
        existing = await self._get_alert_by_external_id(
            session,
            AlertSource.ZABBIX,
            event_id,
        )
        if existing:
            existing.status = AlertStatus.RESOLVED
            existing.resolved_at = utcnow()
            # Reassign details for JSONB persistence
            new_details = dict(existing.details or {})
            new_details["recovery_time"] = recovery_time
            existing.details = new_details
            session.add(existing)
            await session.commit()
            await session.refresh(existing)
            from app.core.websocket import notify_alert, notify_zabbix_problem

            await notify_zabbix_problem(event_id, host, trigger_name, severity_int, resolved=True)
            await notify_alert(str(existing.id), alert_severity.value, trigger_name, host, resolved=True)
            return existing

        # Return placeholder if not found
        return MonitoringAlert(
            source=AlertSource.ZABBIX,
            external_id=event_id,
            host=host,
            title=trigger_name,
            severity=alert_severity,
            status=AlertStatus.RESOLVED,
        )

    async def _get_alert_by_external_id(
        self,
        session: AsyncSession,
        source: AlertSource,
        external_id: str,
    ) -> MonitoringAlert | None:
        """Get alert by external ID."""
        stmt = select(MonitoringAlert).where(
            MonitoringAlert.source == source,
            MonitoringAlert.external_id == external_id,
        )
        result = await session.execute(stmt)
        return result.scalar_one_or_none()

    # ==========================================================================
    # DEVICE STATUS
    # ==========================================================================

    async def get_device_statuses(
        self,
        session: AsyncSession,
    ) -> list[DeviceStatus]:
        """Get all device statuses."""
        stmt = select(DeviceStatus)
        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def get_device_status(
        self,
        session: AsyncSession,
        nas_id: int,
    ) -> DeviceStatus | None:
        """Get status for a specific device."""
        stmt = select(DeviceStatus).where(DeviceStatus.nas_id == nas_id)
        result = await session.execute(stmt)
        return result.scalar_one_or_none()

    async def update_device_status(
        self,
        session: AsyncSession,
        nas_id: int,
        is_online: bool,
        uptime_seconds: int | None = None,
        cpu_percent: float | None = None,
        memory_percent: float | None = None,
        active_clients: int | None = None,
        traffic_in_bps: int | None = None,
        traffic_out_bps: int | None = None,
        metrics: dict[str, Any] | None = None,
    ) -> DeviceStatus:
        """Update device status (upsert)."""
        status = await self.get_device_status(session, nas_id)

        if not status:
            status = DeviceStatus(nas_id=nas_id)

        status.is_online = is_online
        status.last_seen = utcnow() if is_online else status.last_seen
        status.uptime_seconds = uptime_seconds
        status.cpu_percent = cpu_percent
        status.memory_percent = memory_percent
        status.active_clients = active_clients
        status.traffic_in_bps = traffic_in_bps
        status.traffic_out_bps = traffic_out_bps
        if metrics:
            status.metrics.update(metrics)
        status.updated_at = utcnow()

        session.add(status)
        await session.commit()
        await session.refresh(status)
        return status

    # ==========================================================================
    # DASHBOARD SUMMARY
    # ==========================================================================

    async def get_alert_summary(
        self,
        session: AsyncSession,
    ) -> dict[str, Any]:
        """Get alert summary for dashboard."""
        query = text(
            """
            SELECT
                severity,
                status,
                COUNT(*) as count
            FROM monitoring_alerts
            GROUP BY severity, status
            """,
        )

        try:
            result = await session.execute(query)
            rows = result.fetchall()

            summary = {
                "by_severity": {},
                "by_status": {},
                "total_active": 0,
            }

            for row in rows:
                sev, stat, count = row
                summary["by_severity"][sev] = summary["by_severity"].get(sev, 0) + count
                summary["by_status"][stat] = summary["by_status"].get(stat, 0) + count
                if stat == "active":
                    summary["total_active"] += count

            return summary
        except Exception as e:
            logger.exception("monitoring.summary.failed", error=str(e))
            return {
                "by_severity": {},
                "by_status": {},
                "total_active": 0,
            }

    async def get_device_status_summary(
        self,
        session: AsyncSession,
    ) -> dict[str, Any]:
        """Get device status summary for dashboard."""
        query = text(
            """
            SELECT
                is_online,
                COUNT(*) as count
            FROM device_status
            GROUP BY is_online
            """,
        )

        try:
            result = await session.execute(query)
            rows = result.fetchall()

            online = 0
            offline = 0
            for row in rows:
                if row[0]:
                    online = row[1]
                else:
                    offline = row[1]

            return {
                "online": online,
                "offline": offline,
                "total": online + offline,
                "availability": (
                    (online / (online + offline) * 100) if (online + offline) > 0 else 0
                ),
            }
        except Exception as e:
            logger.exception("monitoring.device_status.failed", error=str(e))
            return {
                "online": 0,
                "offline": 0,
                "total": 0,
                "availability": 0.0,
            }

    async def check_nas_health(
        self,
        session: AsyncSession,
        ip: str,
    ) -> dict[str, Any]:
        """[HARDWARE] Validasi kesehatan perangkat NAS (MikroTik/Radius) secara real-time.
        Mengecek REST API (v7+) dan SNMP connectivity.
        """
        from app.domains.radius.services.nas_service import nas_service
        from app.domains.topology.services.discovery_service import discovery_service
        from app.integrations.mikrotik.mikrotik_api import MikrotikClient

        # 1. Fetch NAS info (including aliases)
        nas = await nas_service.get_by_any_ip(session, ip_or_hostname=ip)

        if not nas:
            return {
                "connected": False,
                "error": f"NAS with IP {ip} not found in inventory",
                "status": "not_found",
            }

        result = {
            "nas_ip": ip,
            "shortname": nas.shortname,
            "type": nas.type_,
            "connected": False,
            "api_status": "skipped",
            "snmp_status": "skipped",
            "timestamp": utcnow().isoformat(),
        }

        # 2. Check API (Vendor Specific)
        if nas.type_ == "mikrotik":
            try:
                # Use default credentials from system or NAS-specific if available
                # For now, we assume standard integration credentials
                # (to be improved with individual NAS credentials in CredentialModel)
                client = MikrotikClient(
                    host=ip,
                    username="admin",  # Default check, should be secured in prod
                    password=nas.secret,  # Fallback to radius secret if not otherwise defined
                    verify_ssl=False,
                )
                api_health = await client.health_check()
                await client.close()

                result["api_status"] = (
                    "healthy" if api_health.get("connected") else "unhealthy"
                )
                result["version"] = api_health.get("version")
                result["uptime"] = api_health.get("uptime")
                if api_health.get("connected"):
                    result["connected"] = True
                else:
                    result["error"] = api_health.get("error")
            except Exception as e:
                result["api_status"] = "error"
                result["error"] = str(e)

        # 3. Check SNMP connectivity via DiscoveryService (triggers Go Engine)
        try:
            # We just trigger a quick scan for this single IP
            # In a real environment, we might want a direct SNMP check if possible,
            # but using the existing DiscoveryService ensures architectural consistency.
            scan_id = await discovery_service.start_network_scan(
                session,
                cidr=f"{ip}/32",
                snmp_community=nas.community or "public",
            )
            result["snmp_request_id"] = scan_id
            result["snmp_status"] = "requested"
        except Exception as e:
            result["snmp_status"] = "failed"
            logger.warning("monitoring.nas_health.snmp_failed", ip=ip, error=str(e))

        return result


# Singleton
monitoring_service = MonitoringService()
