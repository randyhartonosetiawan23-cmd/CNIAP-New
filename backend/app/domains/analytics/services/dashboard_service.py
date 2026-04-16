"""
Dashboard Service.

Manages user dashboard configurations and provides aggregated executive summaries.
"""


import asyncio
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import select
from structlog import get_logger

from app.domains.ai.services.anomaly_service import ai_anomaly_service
from app.domains.analytics.models.dashboard_model import DashboardConfig
from app.domains.analytics.services.analytics_service import analytics_service
from app.domains.analytics.services.scoring_service import scoring_service
from app.domains.analytics.services.widget_registry import widget_registry
from app.domains.observability.services.zabbix_service import zabbix_client
from app.domains.topology.services.visual_service import topology_visual_service

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("analytics.dashboard")


class DashboardService:
    """
    Service for managing Dashboards and Widgets.
    """

    # =========================================================================
    # EXECUTIVE DASHBOARD (Aggregated View)
    # =========================================================================

    async def get_executive_summary(self, session: AsyncSession) -> dict[str, Any]:
        """
        Get 'Big Picture' view for executives.
        Aggregates Zabbix, Topology, and Scoring data.
        """
        # Parallel fetch for performance
        zabbix_task = zabbix_client.get_dashboard_summary()
        topology_task = topology_visual_service.get_graph(session)
        analytics_task = self._fetch_analytics_summary(session)
        security_task = self._fetch_security_posture()

        try:
            results = await asyncio.gather(
                zabbix_task,
                topology_task,
                analytics_task,
                security_task,
                return_exceptions=True,
            )

            zabbix_data = results[0] if not isinstance(results[0], Exception) else {}
            topology_data = (
                results[1] if not isinstance(results[1], Exception) else None
            )
            analytics_data = results[2] if not isinstance(results[2], Exception) else {}
            security_data = (
                results[3] if not isinstance(results[3], Exception) else None
            )

            # 1. Host Stats
            hosts = zabbix_data.get("hosts", {})
            total_hosts = hosts.get("total", 0)
            online_hosts = hosts.get("online", 0)
            availability = (online_hosts / total_hosts * 100) if total_hosts > 0 else 0

            # 2. Problem Stats
            problems = zabbix_data.get("problems", {})
            critical_count = problems.get("by_severity", {}).get(
                "high",
                0,
            ) + problems.get("by_severity", {}).get("disaster", 0)

            # 3. Calculate Network Health Score (0-100)
            offline_pct = 100 - availability
            health_score = max(0, 100 - (critical_count * 5) - offline_pct)

            # 4. Topology Summary
            site_count = 0
            device_count = 0
            if topology_data:
                site_count = len([n for n in topology_data.nodes if n.type == "site"])
                device_count = len(
                    [n for n in topology_data.nodes if n.type == "device"],
                )

            # 5. Traffic Stats (Calculated)
            avg_throughput = "0 bps"
            if analytics_data:
                today_bytes = analytics_data.get("today_bytes", 0)
                # Calculate simple average bps for today so far
                seconds_today = (
                    datetime.now(UTC)
                    - datetime.now(UTC).replace(
                        hour=0,
                        minute=0,
                        second=0,
                        microsecond=0,
                    )
                ).total_seconds()
                if seconds_today > 0:
                    avg_bps = (today_bytes * 8) / seconds_today
                    avg_throughput = self._format_bps(avg_bps)

            # 6. Security Stats
            active_threats = 0
            compliance_score = 100.0  # Start at 100, deduct for issues

            if security_data:
                active_threats = security_data.active_threats
                # Calculate compliance from risk score (inverse relationship)
                # Risk score 0-100 where 0 is safe, 100 is critical
                # Compliance: 100 - (risk_score * weight)
                risk_score = getattr(security_data, "risk_score", 0)
                compliance_score = max(0.0, 100.0 - (risk_score * 0.5))

                # Additional deductions for critical issues
                if critical_count > 0:
                    compliance_score -= min(
                        20,
                        critical_count * 5,
                    )  # Max -20 for critical alerts
                if active_threats > 0:
                    compliance_score -= min(
                        30,
                        active_threats * 10,
                    )  # Max -30 for threats

                compliance_score = max(0.0, compliance_score)

            # 7. Traffic Stats - Calculate peak throughput
            peak_throughput = "0 bps"
            if analytics_data:
                peak_bps = analytics_data.get("peak_bps", 0)
                if peak_bps > 0:
                    peak_throughput = self._format_bps(peak_bps)

            return {
                "generated_at": datetime.now(UTC).isoformat(),
                "health_score": round(health_score, 1),
                "health_grade": scoring_service._get_grade(health_score),
                "infrastructure": {
                    "total_hosts": total_hosts,
                    "online_hosts": online_hosts,
                    "offline_hosts": total_hosts - online_hosts,
                    "managed_sites": site_count,
                    "managed_devices": device_count,
                },
                "security": {
                    "critical_alerts": critical_count,
                    "compliance_score": round(compliance_score, 1),
                    "active_threats": active_threats,
                },
                "traffic": {
                    "avg_throughput": avg_throughput,
                    "peak_throughput": peak_throughput,
                    "trend": self._calculate_traffic_trend(analytics_data),
                },
            }

        except Exception as e:
            logger.exception("dashboard.summary.failed")
            return {"error": str(e), "generated_at": datetime.now(UTC).isoformat()}

    # =========================================================================
    # USER DASHBOARDS (CRUD)
    # =========================================================================

    async def get_user_dashboards(
        self,
        session: AsyncSession,
        user_id: int,
    ) -> list[DashboardConfig]:
        """Get all dashboards for a user."""
        stmt = select(DashboardConfig).where(
            DashboardConfig.user_id == user_id,
            DashboardConfig.is_deleted.is_(False),
        )
        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def get_dashboard(
        self,
        session: AsyncSession,
        dashboard_id: int,
        user_id: int | None = None,
    ) -> DashboardConfig | None:
        """Get specific dashboard."""
        stmt = select(DashboardConfig).where(
            DashboardConfig.id == dashboard_id,
            DashboardConfig.is_deleted.is_(False),
        )
        if user_id is not None:
            stmt = stmt.where(DashboardConfig.user_id == user_id)
        result = await session.execute(stmt)
        return result.scalar_one_or_none()

    async def create_dashboard(
        self,
        session: AsyncSession,
        user_id: int,
        name: str,
        description: str | None = None,
        widgets: list[dict[str, Any]] | None = None,
        layout: dict[str, Any] | None = None,
        is_default: bool = False,
    ) -> DashboardConfig:
        """
        Create new dashboard.

        [L01-FIX] Added duplicate name check before creation.
        """
        # [L01-FIX] Check for duplicate dashboard name for this user
        existing_stmt = select(DashboardConfig).where(
            DashboardConfig.user_id == user_id,
            DashboardConfig.name == name,
        )
        existing = await session.execute(existing_stmt)
        if existing.scalar_one_or_none():
            logger.warning(
                "dashboard.create.duplicate_name",
                user_id=user_id,
                name=name,
            )
            msg = f"Dashboard with name '{name}' already exists for this user"
            raise ValueError(
                msg,
            )

        # If set as default, unset others
        if is_default:
            await self._unset_user_default(session, user_id)

        # [FIX] Use default widgets from registry if none provided
        if widgets is None:
            widgets = self._get_default_widgets()

        db_obj = DashboardConfig(
            user_id=user_id,
            name=name,
            description=description,
            widgets=widgets,
            layout=layout or {},
            is_default=is_default,
        )
        session.add(db_obj)
        await session.commit()
        await session.refresh(db_obj)

        logger.info(
            "dashboard.created",
            dashboard_id=db_obj.id,
            user_id=user_id,
            name=name,
        )
        return db_obj

    async def update_dashboard(
        self,
        session: AsyncSession,
        dashboard_id: int,
        user_id: int,
        name: str | None = None,
        description: str | None = None,
        widgets: list[dict[str, Any]] | None = None,
        layout: dict[str, Any] | None = None,
        is_default: bool | None = None,
    ) -> DashboardConfig | None:
        """Update existing dashboard."""
        db_obj = await self.get_dashboard(session, dashboard_id, user_id)
        if not db_obj:
            return None

        if is_default:
            await self._unset_user_default(session, user_id)
            db_obj.is_default = True

        if name is not None:
            db_obj.name = name
        if description is not None:
            db_obj.description = description
        if widgets is not None:
            db_obj.widgets = widgets
        if layout is not None:
            db_obj.layout = layout
        if is_default is not None:
            db_obj.is_default = is_default

        # [FIX] Increment version for optimistic locking
        db_obj.version += 1

        session.add(db_obj)
        await session.commit()
        await session.refresh(db_obj)
        return db_obj

    async def delete_dashboard(
        self,
        session: AsyncSession,
        dashboard_id: int,
        user_id: int,
    ) -> bool:
        """Soft delete dashboard."""
        db_obj = await self.get_dashboard(session, dashboard_id, user_id)
        if not db_obj:
            return False

        db_obj.is_deleted = True
        session.add(db_obj)
        await session.commit()
        return True

    async def _unset_user_default(self, session: AsyncSession, user_id: int) -> None:
        """Unset default flag for all user dashboards."""
        stmt = select(DashboardConfig).where(
            DashboardConfig.user_id == user_id,
            DashboardConfig.is_default,
        )
        results = await session.execute(stmt)
        for dashboard in results.scalars():
            dashboard.is_default = False
            session.add(dashboard)
        # Commit should be handled by caller

    # =========================================================================
    # WIDGETS
    # =========================================================================

    def get_available_widgets(self) -> dict[str, Any]:
        """Get dict of available widget definitions."""
        # Convert WidgetDefinition objects to dict, keyed by widget id
        return {
            w.id: {
                "id": w.id,
                "title": w.title,
                "type": w.type.value,  # Convert enum to string
                "description": f"{w.title} Widget",
                "defaults": {"w": w.visual_config.grid_w, "h": w.visual_config.grid_h},
            }
            for w in widget_registry.list_widgets()
        }

    async def get_default_dashboard(
        self,
        session: AsyncSession,
        user_id: int,
    ) -> DashboardConfig | None:
        """Get user's default dashboard."""
        stmt = select(DashboardConfig).where(
            DashboardConfig.user_id == user_id,
            DashboardConfig.is_default,
            DashboardConfig.is_deleted.is_(False),
        )
        result = await session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_security_summary(self, session: AsyncSession) -> dict[str, Any]:
        """
        Get security summary for dashboard.

        [INTEGRATION] Aggregates data from:
        - AI Anomaly Service (threats, risk score)
        - Auth failure logs
        - Security alerts table
        """
        try:
            from datetime import timedelta

            from sqlalchemy import and_, func

            from app.domains.analytics.models.analytics_meta_model import (
                AnalyticsSecurityAlerts,
            )
            from app.domains.observability.models.audit_model import AuditLog

            # 1. Get security posture from AI service
            security_posture = await self._fetch_security_posture()
            risk_score = 0
            active_threats = 0
            if security_posture:
                risk_score = getattr(security_posture, "risk_score", 0)
                active_threats = getattr(security_posture, "active_threats", 0)

            # 2. Count auth failures in last 24h from audit log
            cutoff_24h = datetime.now(UTC) - timedelta(hours=24)
            auth_failure_stmt = (
                select(func.count())
                .select_from(AuditLog)
                .where(
                    and_(
                        AuditLog.action.in_(
                            ["LOGIN_FAILED", "MFA_FAILED", "AUTH_FAILED"],
                        ),
                        AuditLog.created_at >= cutoff_24h,
                    ),
                )
            )
            auth_failures_result = await session.execute(auth_failure_stmt)
            auth_failures_24h = auth_failures_result.scalar() or 0

            # 3. Calculate failure rate
            total_auth_stmt = (
                select(func.count())
                .select_from(AuditLog)
                .where(
                    and_(
                        AuditLog.action.like("%LOGIN%"),
                        AuditLog.created_at >= cutoff_24h,
                    ),
                )
            )
            total_auth_result = await session.execute(total_auth_stmt)
            total_auth_24h = total_auth_result.scalar() or 1  # Avoid division by zero
            failure_rate = (auth_failures_24h / total_auth_24h) * 100

            # 4. Count unacknowledged security alerts (rogue AP, anomalies)
            rogue_ap_stmt = (
                select(func.count())
                .select_from(AnalyticsSecurityAlerts)
                .where(
                    and_(
                        AnalyticsSecurityAlerts.alert_type == "rogue_ap",
                        AnalyticsSecurityAlerts.is_acknowledged.is_(False),
                    ),
                )
            )
            rogue_ap_result = await session.execute(rogue_ap_stmt)
            rogue_ap_count = rogue_ap_result.scalar() or 0

            # 5. Calculate compliance score
            compliance_score = max(0.0, 100.0 - (risk_score * 0.5))
            if auth_failures_24h > 10:
                compliance_score -= min(10, auth_failures_24h / 10)
            if rogue_ap_count > 0:
                compliance_score -= min(15, rogue_ap_count * 5)
            compliance_score = max(0.0, compliance_score)

            # 6. Determine threat level
            if risk_score >= 70 or active_threats >= 5:
                threat_level = "CRITICAL"
            elif risk_score >= 50 or active_threats >= 3:
                threat_level = "HIGH"
            elif risk_score >= 30 or active_threats >= 1:
                threat_level = "MEDIUM"
            else:
                threat_level = "LOW"

            return {
                "auth_failures_24h": auth_failures_24h,
                "failure_rate_percent": round(failure_rate, 2),
                "rogue_ap_count": rogue_ap_count,
                "compliance_score": round(compliance_score, 1),
                "threat_level": threat_level,
                "risk_score": risk_score,
                "active_threats": active_threats,
            }

        except Exception as e:
            logger.exception("security_summary.failed", error=str(e))
            # Return safe defaults on error
            return {
                "auth_failures_24h": 0,
                "failure_rate_percent": 0.0,
                "rogue_ap_count": 0,
                "compliance_score": 100.0,
                "threat_level": "LOW",
                "risk_score": 0,
                "active_threats": 0,
            }

    def _get_default_widgets(self) -> list[dict[str, Any]]:
        """Get default widget configuration for new dashboards."""
        # [2026 UPDATE] Use the new optimized layout from registry
        layout = widget_registry.get_defaults_for_dashboard()

        # Enriched widgets with definition data
        widgets = []
        for item in layout:
            w_def = widget_registry.get_widget(item["widget_id"])
            if w_def:
                widgets.append(
                    {
                        "id": f"default-{w_def.id}",
                        "type": w_def.type,
                        "title": w_def.title,
                        "x": item["x"],
                        "y": item["y"],
                        "w": item["w"],
                        "h": item["h"],
                        "config": {},
                        # [FRONTEND HINT] Allow frontend to map this back to definition
                        "widget_def_id": w_def.id,
                    },
                )
        return widgets

    # =========================================================================
    # HELPERS
    # =========================================================================

    async def _fetch_analytics_summary(self, session: AsyncSession) -> dict[str, Any]:
        """Fetch dashboard summary from Analytics Service."""
        try:
            return await analytics_service.get_dashboard_summary(session)
        except Exception:
            return {}

    async def _fetch_security_posture(self) -> Any:
        """Fetch security posture from AI Anomaly Service."""
        try:
            return await ai_anomaly_service.analyze_security_posture()
        except Exception:
            return None

    def _format_bps(self, bps: float) -> str:
        """Format bits per second to human-readable string."""
        if bps >= 1_000_000_000:
            return f"{bps / 1_000_000_000:.1f} Gbps"
        if bps >= 1_000_000:
            return f"{bps / 1_000_000:.1f} Mbps"
        if bps >= 1_000:
            return f"{bps / 1_000:.1f} Kbps"
        return f"{bps:.0f} bps"

    def _calculate_traffic_trend(self, analytics_data: dict | None) -> str:
        """
        Calculate traffic trend based on today vs yesterday.

        Returns: 'up', 'down', or 'stable'
        """
        if not analytics_data:
            return "stable"

        today_bytes = analytics_data.get("today_bytes", 0)
        yesterday_bytes = analytics_data.get("yesterday_bytes", 0)

        if yesterday_bytes == 0:
            return "stable"

        # Calculate percentage change
        change_pct = ((today_bytes - yesterday_bytes) / yesterday_bytes) * 100

        if change_pct > 5:
            return "up"
        if change_pct < -5:
            return "down"
        return "stable"


dashboard_service = DashboardService()
