"""
Dashboard Service.

Manages user dashboard configurations and provides aggregated executive summaries.
"""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from structlog import get_logger

from app.domains.ai.services.anomaly_service import ai_anomaly_service
from app.domains.analytics.models.dashboard_model import DashboardConfig
from app.domains.analytics.services.analytics_service import analytics_service
from app.domains.analytics.services.scoring_service import scoring_service
from app.domains.analytics.services.widget_registry import widget_registry
from app.domains.observability.services.zabbix_service import zabbix_client
from app.domains.topology.services.visual_service import topology_visual_service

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
                "high", 0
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
                    [n for n in topology_data.nodes if n.type == "device"]
                )

            # 5. Traffic Stats (Calculated)
            avg_throughput = "0 bps"
            if analytics_data:
                today_bytes = analytics_data.get("today_bytes", 0)
                # Calculate simple average bps for today so far
                seconds_today = (
                    datetime.now(UTC)
                    - datetime.now(UTC).replace(
                        hour=0, minute=0, second=0, microsecond=0
                    )
                ).total_seconds()
                if seconds_today > 0:
                    avg_bps = (today_bytes * 8) / seconds_today
                    avg_throughput = self._format_bps(avg_bps)

            # 6. Security Stats
            active_threats = 0
            if security_data:
                active_threats = security_data.active_threats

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
                    "compliance_score": 98.5,  # Placeholder until Policy Engine integration
                    "active_threats": active_threats,
                },
                "traffic": {
                    "avg_throughput": avg_throughput,
                    "peak_throughput": "8.1 Gbps",  # Requires timeseries analysis
                    "trend": "up",
                },
            }

        except Exception as e:
            logger.exception("dashboard.summary.failed")
            return {"error": str(e), "generated_at": datetime.now(UTC).isoformat()}

    # =========================================================================
    # USER DASHBOARDS (CRUD)
    # =========================================================================

    async def get_user_dashboards(
        self, session: AsyncSession, user_id: int
    ) -> list[DashboardConfig]:
        """Get all dashboards for a user."""
        stmt = select(DashboardConfig).where(
            DashboardConfig.user_id == user_id, DashboardConfig.is_deleted.is_(False)
        )
        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def get_dashboard(
        self, session: AsyncSession, dashboard_id: int, user_id: int | None = None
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
        """Create new dashboard."""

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
        self, session: AsyncSession, dashboard_id: int, user_id: int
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
            DashboardConfig.user_id == user_id, DashboardConfig.is_default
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
        self, session: AsyncSession, user_id: int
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
        """Get security summary for dashboard."""
        # Basic implementation - returns placeholder data
        # Future Integration: Fetch real-time security events from Rust Engine policy logs
        # and FreeRADIUS authentication failure logs.
        return {
            "auth_failures_24h": 0,
            "failure_rate_percent": 0.0,
            "rogue_ap_count": 0,
            "compliance_score": 98.5,
            "threat_level": "LOW",
        }

    def _get_default_widgets(self) -> list[dict[str, Any]]:
        """Get default widget configuration for new dashboards."""
        # Return a minimal set of default widgets
        default_widgets = []
        for idx, w in enumerate(widget_registry.list_widgets()[:4]):  # First 4 widgets
            default_widgets.append(
                {
                    "id": f"default-{w.id}",
                    "type": w.type,
                    "title": w.title,
                    "x": (idx % 2) * 6,  # 2 columns
                    "y": (idx // 2) * 4,  # 2 rows
                    "w": w.visual_config.grid_w,
                    "h": w.visual_config.grid_h,
                    "config": {},
                }
            )
        return default_widgets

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
        elif bps >= 1_000_000:
            return f"{bps / 1_000_000:.1f} Mbps"
        elif bps >= 1_000:
            return f"{bps / 1_000:.1f} Kbps"
        return f"{bps:.0f} bps"


dashboard_service = DashboardService()
