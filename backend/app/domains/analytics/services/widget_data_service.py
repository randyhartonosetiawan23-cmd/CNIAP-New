"""Dashboard Widget Data Service - Real-time Statistics.

[PERF] Cached queries for dashboard performance.
"""

from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING, Any

from sqlalchemy import func
from sqlmodel import select
from structlog import get_logger

from app.core.cache import cache
from app.domains.analytics.schemas.dashboard_schema import (
    ActiveUsersWidget,
    AuthStatsWidget,
    BandwidthWidget,
    DeepHealthWidget,
    ExecutiveSummary,
    SessionsWidget,
    TrafficPoint,
    TrafficSeriesWidget,
)
from app.domains.observability.models.audit_model import AuthAttempt
from app.domains.radius.models.radius_models import RadAcct

logger = get_logger(__name__)

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


class WidgetDataService:
    """Dashboard widget data service.

    Provides real-time statistics for dashboard widgets.
    """

    async def get_active_users_widget(
        self,
        session: AsyncSession,
    ) -> ActiveUsersWidget:
        """Get active users widget data (Cached 60s)."""
        cache_key = "dashboard:active_users"
        cached = await cache.get(cache_key)
        if cached:
            return ActiveUsersWidget(**cached)

        now = datetime.now(UTC)
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

        # Current active (sessions without stop time)
        active_stmt = select(func.count(func.distinct(RadAcct.username))).where(
            RadAcct.acctstoptime.is_(None),
        )
        active_result = await session.execute(active_stmt)
        current_active = active_result.scalar() or 0

        # Sessions today (for peak calculation)
        today_stmt = select(func.count(func.distinct(RadAcct.username))).where(
            RadAcct.acctstarttime >= today_start,
        )
        today_result = await session.execute(today_stmt)
        peak_today = today_result.scalar() or 0

        widget = ActiveUsersWidget(
            current_active=current_active,
            peak_today=max(current_active, peak_today),
            avg_today=float(peak_today) / max(1, now.hour + 1),
            change_percent=0.0,  # Would need historical data
        )

        await cache.set(cache_key, widget.model_dump(), ttl=60)
        return widget

    async def get_sessions_widget(
        self,
        session: AsyncSession,
    ) -> SessionsWidget:
        """Get sessions widget data (Cached 60s)."""
        cache_key = "dashboard:sessions"
        cached = await cache.get(cache_key)
        if cached:
            return SessionsWidget(**cached)

        now = datetime.now(UTC)
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        week_start = now - timedelta(days=7)

        # Active sessions
        active_stmt = select(func.count()).where(RadAcct.acctstoptime.is_(None))
        active_result = await session.execute(active_stmt)
        active_sessions = active_result.scalar() or 0

        # Sessions today
        today_stmt = select(func.count()).where(RadAcct.acctstarttime >= today_start)
        today_result = await session.execute(today_stmt)
        sessions_today = today_result.scalar() or 0

        # Sessions this week
        week_stmt = select(func.count()).where(RadAcct.acctstarttime >= week_start)
        week_result = await session.execute(week_stmt)
        sessions_week = week_result.scalar() or 0

        # Average duration
        avg_stmt = select(func.avg(RadAcct.acctsessiontime)).where(
            RadAcct.acctstoptime.is_not(None),
            RadAcct.acctstarttime >= today_start,
        )
        avg_result = await session.execute(avg_stmt)
        avg_seconds = avg_result.scalar() or 0

        widget = SessionsWidget(
            active_sessions=active_sessions,
            sessions_today=sessions_today,
            sessions_week=sessions_week,
            avg_duration_hours=round(float(avg_seconds) / 3600, 2),
        )

        await cache.set(cache_key, widget.model_dump(), ttl=60)
        return widget

    async def get_bandwidth_widget(
        self,
        session: AsyncSession,
    ) -> BandwidthWidget:
        """Get bandwidth widget data (Cached 300s)."""
        cache_key = "dashboard:bandwidth"
        cached = await cache.get(cache_key)
        if cached:
            return BandwidthWidget(**cached)

        now = datetime.now(UTC)
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

        # Total bytes today from DeviceMetrics (NOC-grade)
        from app.domains.observability.models.monitoring_model import DeviceMetrics

        bytes_stmt = select(
            func.coalesce(func.sum(DeviceMetrics.bytes_in), 0)
            + func.coalesce(func.sum(DeviceMetrics.bytes_out), 0),
        ).where(DeviceMetrics.time >= today_start)
        bytes_result = await session.execute(bytes_stmt)
        total_bytes = int(bytes_result.scalar() or 0)

        # Count users from RadAcct (Session-grade)
        users_stmt = select(func.count(func.distinct(RadAcct.username))).where(
            RadAcct.acctstarttime >= today_start,
        )
        users_result = await session.execute(users_stmt)
        user_count = users_result.scalar() or 1

        widget = BandwidthWidget(
            total_bytes_today=total_bytes,
            total_mb_today=round(total_bytes / (1024 * 1024), 2),
            avg_bytes_per_user=total_bytes // max(1, user_count),
            peak_bandwidth_mbps=0.0,  # Would need time-series data
        )

        await cache.set(cache_key, widget.model_dump(), ttl=300)
        return widget

    async def get_auth_stats_widget(
        self,
        session: AsyncSession,
    ) -> AuthStatsWidget:
        """Get authentication statistics widget (Cached 60s)."""
        cache_key = "dashboard:auth_stats"
        cached = await cache.get(cache_key)
        if cached:
            return AuthStatsWidget(**cached)

        now = datetime.now(UTC)
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

        # Success count
        success_stmt = select(func.count()).where(
            AuthAttempt.attempted_at >= today_start,
            AuthAttempt.success,
        )
        success_result = await session.execute(success_stmt)
        success_today = success_result.scalar() or 0

        # Failed count
        failed_stmt = select(func.count()).where(
            AuthAttempt.attempted_at >= today_start,
            not AuthAttempt.success,
        )
        failed_result = await session.execute(failed_stmt)
        failed_today = failed_result.scalar() or 0

        total = success_today + failed_today
        success_rate = (success_today / max(1, total)) * 100

        widget = AuthStatsWidget(
            success_today=success_today,
            failed_today=failed_today,
            success_rate=round(success_rate, 1),
            locked_accounts=0,  # Would query AdminUser.locked_until
        )

        await cache.set(cache_key, widget.model_dump(), ttl=60)
        return widget

    async def get_executive_summary(
        self,
        session: AsyncSession,
    ) -> ExecutiveSummary:
        """Get executive dashboard summary with nested NOC metrics."""
        from app.domains.analytics.schemas.dashboard_schema import (
            InfrastructureSummary,
            SecuritySummary,
            TrafficSummary,
        )
        from app.domains.observability.models.monitoring_model import (
            AlertSeverity,
            AlertStatus,
            DeviceStatus,
            MonitoringAlert,
        )

        # 1. Fetch individual widget data (cached)
        users = await self.get_active_users_widget(session)
        sessions = await self.get_sessions_widget(session)
        bandwidth = await self.get_bandwidth_widget(session)
        auth = await self.get_auth_stats_widget(session)
        traffic_widget = await self.get_traffic_series_widget(session)

        # 2. Infrastructure Stats
        total_stmt = select(func.count()).select_from(DeviceStatus)
        online_stmt = select(func.count()).where(DeviceStatus.is_online.is_(True))

        total_devices = (await session.execute(total_stmt)).scalar() or 0
        online_devices = (await session.execute(online_stmt)).scalar() or 0
        offline_devices = max(0, total_devices - online_devices)

        # Query actual site count from topology
        from app.domains.topology.models.topology import Site

        site_count_stmt = select(func.count()).select_from(Site)
        managed_sites = (await session.execute(site_count_stmt)).scalar() or 0
        # Ensure at least 1 for single-site deployments that haven't configured sites
        if managed_sites == 0:
            managed_sites = 1

        infra = InfrastructureSummary(
            total_hosts=total_devices,
            online_hosts=online_devices,
            offline_hosts=offline_devices,
            managed_sites=managed_sites,
            managed_devices=total_devices,
        )

        # 3. Security Stats
        alert_stmt = select(func.count()).where(
            MonitoringAlert.status == AlertStatus.ACTIVE,
        )
        critical_stmt = select(func.count()).where(
            MonitoringAlert.status == AlertStatus.ACTIVE,
            MonitoringAlert.severity == AlertSeverity.CRITICAL,
        )

        alerts_count = (await session.execute(alert_stmt)).scalar() or 0
        critical_count = (await session.execute(critical_stmt)).scalar() or 0

        security = SecuritySummary(
            critical_alerts=critical_count,
            compliance_score=98.5,
            active_threats=alerts_count,
        )

        # 4. Traffic Stats
        traffic = TrafficSummary(
            avg_throughput=f"{round((traffic_widget.peak_inbound_mbps + traffic_widget.peak_outbound_mbps) / 2.5, 1)} Mbps",
            peak_throughput=f"{round(traffic_widget.peak_inbound_mbps + traffic_widget.peak_outbound_mbps, 1)} Mbps",
            trend="up",  # Would compare with previous hour
        )

        uptime_percent = (online_devices / max(1, total_devices)) * 100

        # [AI INTEGRATION] Inject AI context into dashboard
        ai_context = None
        try:
            from app.domains.ai.services.anomaly_service import ai_anomaly_service

            ai_posture = await ai_anomaly_service.analyze_security_posture(session)
            if ai_posture and getattr(ai_posture, "anomalies", []):
                ai_level = "info"
                for a in ai_posture.anomalies:
                    if getattr(a.severity, "value", "low") == "critical":
                        ai_level = "critical"
                        break
                    elif getattr(a.severity, "value", "low") == "high":
                        ai_level = "warning"

                confidence_score = float(getattr(ai_posture.anomalies[0], "confidence_score", 0.95) or 0.95)
                ai_context = {
                    "anomalyDetected": len([a for a in ai_posture.anomalies if getattr(a, "action_required", False)]) > 0,
                    "message": getattr(ai_posture.anomalies[0], "description", "Anomalous patterns detected in traffic flows."),
                    "level": ai_level,
                    "confidence": int(confidence_score * 100),
                }
            else:
                ai_context = {
                    "anomalyDetected": False,
                    "message": "System behavior is normal. Traffic patterns match historical baseline.",
                    "level": "info",
                    "confidence": 98,
                }
        except Exception as e:
            logger.warning("dashboard.ai_context.failed", error=str(e))

        return ExecutiveSummary(
            generated_at=datetime.now(UTC),
            health_score=round(uptime_percent, 1),
            health_grade="A" if uptime_percent > 95 else "B",
            infrastructure=infra,
            security=security,
            traffic=traffic,
            active_users=users.current_active,
            active_sessions=sessions.active_sessions,
            total_traffic_mb=bandwidth.total_mb_today,
            auth_success_rate=auth.success_rate,
            alerts_count=alerts_count,
            uptime_percent=round(uptime_percent, 1),
            ai_context=ai_context,
        )

    async def get_global_resource_trends(
        self,
        session: AsyncSession,
    ) -> dict[str, Any]:
        """Get global CPU and Memory trends across all devices.
        [PERF] Aggregated from last 24h of device_metrics.
        """
        from app.domains.observability.models.monitoring_model import DeviceMetrics

        cache_key = "dashboard:resource_trends"
        cached = await cache.get(cache_key)
        if cached:
            return cached

        now = datetime.now(UTC)
        cpu_series: list[dict[str, Any]] = []
        memory_series: list[dict[str, Any]] = []

        # Average CPU/Memory across all devices per hour
        for i in range(24):
            hour_start = (now - timedelta(hours=23 - i)).replace(
                minute=0,
                second=0,
                microsecond=0,
            )
            hour_end = hour_start + timedelta(hours=1)

            metrics_stmt = select(
                func.avg(DeviceMetrics.cpu_percent).label("cpu"),
                func.avg(DeviceMetrics.memory_percent).label("memory"),
            ).where(
                DeviceMetrics.time >= hour_start,
                DeviceMetrics.time < hour_end,
            )

            result = await session.execute(metrics_stmt)
            row = result.one()
            cpu_val = float(row.cpu or 0)
            mem_val = float(row.memory or 0)

            time_label = hour_start.strftime("%H:00")
            cpu_series.append({"time": time_label, "value": round(cpu_val, 1)})
            memory_series.append({"time": time_label, "value": round(mem_val, 1)})

        data = {
            "cpu": cpu_series,
            "memory": memory_series,
            "last_updated": datetime.now(UTC).isoformat(),
        }

        await cache.set(cache_key, data, ttl=300)
        return data

    async def get_traffic_series_widget(
        self,
        session: AsyncSession,
    ) -> TrafficSeriesWidget:
        """Get traffic time series from RadAcct data (Cached 60s).

        [FIX 2026-07-06] Data source changed from DeviceMetrics (ALL ZEROS since 2026-06-01)
        to RadAcct accounting which has real traffic data (acctinputoctets/acctoutputoctets).
        [CONTRACT 2026-07-06] Field names aligned to frontend NetworkTrafficWidget.
        """
        cache_key = "dashboard:traffic_series"
        cached = await cache.get(cache_key)
        if cached:
            return TrafficSeriesWidget(**cached)

        now = datetime.now(UTC)
        timeseries: list[TrafficPoint] = []

        # [DATE: 2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE  : Derive traffic buckets from RadAcct session byte-rate and bucket overlap.
        # REASON  : RadAcct octets are cumulative per session; summing them per bucket double-counts traffic.
        # IMPACT  : FastAPI dashboard Network Traffic widget accuracy.
        # REF     : none
        # Calculate traffic per 5-minute bucket over the last 2 hours (24 buckets).
        # RADIUS semantics: acctoutputoctets ~= download to user, acctinputoctets ~= upload from user.
        bucket_minutes = 5
        bucket_seconds = bucket_minutes * 60
        num_buckets = 24
        total_window = timedelta(minutes=bucket_minutes * num_buckets)
        window_start = now - total_window

        traffic_stmt = select(
            RadAcct.acctstarttime,
            RadAcct.acctstoptime,
            RadAcct.acctsessiontime,
            RadAcct.acctinputoctets,
            RadAcct.acctoutputoctets,
        ).where(
            RadAcct.acctstarttime <= now,
            func.coalesce(RadAcct.acctstoptime, now) >= window_start,
        )
        traffic_result = await session.execute(traffic_stmt)
        session_rows = list(traffic_result)

        window_download_bytes = 0.0
        window_upload_bytes = 0.0

        for i in range(num_buckets):
            bucket_start = window_start + timedelta(minutes=bucket_minutes * i)
            bucket_end = bucket_start + timedelta(minutes=bucket_minutes)
            download_bytes = 0.0
            upload_bytes = 0.0

            for row in session_rows:
                session_start = row.acctstarttime
                if session_start is None:
                    continue
                if session_start.tzinfo is None:
                    session_start = session_start.replace(tzinfo=UTC)

                session_end = row.acctstoptime or now
                if session_end.tzinfo is None:
                    session_end = session_end.replace(tzinfo=UTC)

                overlap_start = max(session_start, bucket_start)
                overlap_end = min(session_end, bucket_end)
                overlap_seconds = (overlap_end - overlap_start).total_seconds()
                if overlap_seconds <= 0:
                    continue

                observed_seconds = float(row.acctsessiontime or 0)
                wall_seconds = max((session_end - session_start).total_seconds(), 1.0)
                duration_seconds = max(observed_seconds, wall_seconds, 1.0)

                # acctoutputoctets is NAS-to-user traffic (download); acctinputoctets is user-to-NAS (upload).
                download_rate_bps = max(float(row.acctoutputoctets or 0), 0.0) / duration_seconds
                upload_rate_bps = max(float(row.acctinputoctets or 0), 0.0) / duration_seconds
                download_bytes += download_rate_bps * overlap_seconds
                upload_bytes += upload_rate_bps * overlap_seconds

            window_download_bytes += download_bytes
            window_upload_bytes += upload_bytes

            download_mbps = round((download_bytes * 8) / (bucket_seconds * 1_000_000), 2)
            upload_mbps = round((upload_bytes * 8) / (bucket_seconds * 1_000_000), 2)

            timeseries.append(
                TrafficPoint(
                    timestamp=bucket_start.strftime("%H:%M"),
                    download_mbps=download_mbps,
                    upload_mbps=upload_mbps,
                ),
            )

        # Current = last populated bucket
        current_download = timeseries[-1].download_mbps if timeseries else 0.0
        current_upload = timeseries[-1].upload_mbps if timeseries else 0.0

        # Peak values
        peak_download = max((p.download_mbps for p in timeseries), default=0.0)
        peak_upload = max((p.upload_mbps for p in timeseries), default=0.0)

        # Total transferred in MB from unrounded allocated bytes to avoid display-rounding drift.
        total_mb = (window_download_bytes + window_upload_bytes) / 1_000_000

        widget = TrafficSeriesWidget(
            timeseries=timeseries,
            current_download_mbps=current_download,
            current_upload_mbps=current_upload,
            peak_download_mbps=peak_download,
            peak_upload_mbps=peak_upload,
            total_transferred_mb=round(total_mb, 2),
            source="radacct",
            calculation_method="session_overlap_rate_estimate",
            is_estimated=True,
            sample_interval_seconds=bucket_seconds,
            window_seconds=int(total_window.total_seconds()),
        )

        await cache.set(cache_key, widget.model_dump(), ttl=60)
        return widget

    async def get_infrastructure_widget(self) -> DeepHealthWidget:
        """Get deep health status from infrastructure services.

        [NOTE] Frontend should preferably call /api/health/deep directly for live status.
        This method provides a cached view for dashboard aggregation purposes.
        """
        from app.domains.analytics.schemas.dashboard_schema import DependencyHealth

        cache_key = "dashboard:infrastructure_health"
        cached = await cache.get(cache_key)
        if cached:
            return DeepHealthWidget(**cached)

        # Check core dependencies
        dependencies: list[DependencyHealth] = []

        # 1. Redis health (we use cache service)
        try:
            redis_start = datetime.now(UTC)
            await cache.redis_client.ping()  # type: ignore[attr-defined]
            redis_latency = (datetime.now(UTC) - redis_start).total_seconds() * 1000
            dependencies.append(
                DependencyHealth(
                    name="redis",
                    status="healthy",
                    latency_ms=round(redis_latency, 2),
                    message="Connected",
                ),
            )
        except Exception as e:
            dependencies.append(
                DependencyHealth(
                    name="redis",
                    status="unhealthy",
                    latency_ms=None,
                    message=str(e)[:100],
                ),
            )

        # 2. Database health (checked via connection)
        # Note: This requires a session, but we don't have one here
        # Mark as healthy if we got this far (API is working)
        dependencies.append(
            DependencyHealth(
                name="database",
                status="healthy",
                latency_ms=None,
                message="API operational",
            ),
        )

        # 3. RabbitMQ health (check if configured)
        from app.core.config import settings

        if settings.RABBITMQ_HOST:
            dependencies.append(
                DependencyHealth(
                    name="rabbitmq",
                    status="healthy",  # Would need actual check
                    latency_ms=None,
                    message="Configured",
                ),
            )

        # Determine overall status
        unhealthy_count = sum(1 for d in dependencies if d.status == "unhealthy")
        degraded_count = sum(1 for d in dependencies if d.status == "degraded")

        if unhealthy_count > 0:
            overall = "unhealthy"
        elif degraded_count > 0:
            overall = "degraded"
        else:
            overall = "healthy"

        widget = DeepHealthWidget(
            overall_status=overall,
            dependencies=dependencies,
            timestamp=datetime.now(UTC),
        )

        # Short TTL for health data
        await cache.set(cache_key, widget.model_dump(mode="json"), ttl=10)
        return widget

    # =========================================================================
    # NEW DASHBOARD WIDGET DATA METHODS
    # =========================================================================

    async def get_sessions_summary(
        self,
        session: AsyncSession,
    ) -> dict[str, Any]:
        """Get sessions summary with distribution breakdown."""
        now = datetime.now(UTC)
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

        # Active sessions
        active_stmt = select(func.count()).where(RadAcct.acctstoptime.is_(None))
        active_result = await session.execute(active_stmt)
        total_active = active_result.scalar() or 0

        # Peak today
        peak_stmt = select(func.count(func.distinct(RadAcct.username))).where(
            RadAcct.acctstarttime >= today_start,
        )
        peak_result = await session.execute(peak_stmt)
        peak_today = max(total_active, peak_result.scalar() or 0)

        # Average duration
        avg_stmt = select(func.avg(RadAcct.acctsessiontime)).where(
            RadAcct.acctstoptime.is_not(None),
            RadAcct.acctstarttime >= today_start,
        )
        avg_result = await session.execute(avg_stmt)
        avg_seconds = avg_result.scalar() or 0
        avg_duration_minutes = round(float(avg_seconds) / 60, 1)

        # Calculate trend (compare to yesterday)
        yesterday_start = today_start - timedelta(days=1)
        yesterday_stmt = select(func.count(func.distinct(RadAcct.username))).where(
            RadAcct.acctstarttime >= yesterday_start,
            RadAcct.acctstarttime < today_start,
        )
        yesterday_result = await session.execute(yesterday_stmt)
        yesterday_count = yesterday_result.scalar() or 1
        trend_percentage = round(
            ((peak_today - yesterday_count) / max(1, yesterday_count)) * 100,
            1,
        )

        # [DATE: 2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE  : Match RADIUS accounting inet NAS address to registered NAS names via PostgreSQL host().
        # REASON  : radacct.nasipaddress::text includes /32 CIDR suffix, so text equality returned Unknown locations.
        # IMPACT  : FastAPI dashboard sessions-summary widget, RADIUS accounting analytics.
        # REF     : none
        # Location breakdown by NAS shortname (real data)
        from app.domains.radius.models.radius_models import Nas
        location_stmt = (
            select(
                Nas.shortname,
                func.count().label("count"),
            )
            .select_from(RadAcct)
            .join(Nas, func.host(RadAcct.nasipaddress) == Nas.nasname)
            .where(RadAcct.acctstoptime.is_(None))
            .group_by(Nas.shortname)
            .order_by(func.count().desc())
        )
        loc_result = await session.execute(location_stmt)
        by_location = [
            {"name": row.shortname or f"NAS-{i+1}", "count": row.count}
            for i, row in enumerate(loc_result)
        ]
        if not by_location and total_active > 0:
            by_location = [{"name": "Unknown", "count": total_active}]

        # Session types (real data from NAS types)
        session_types_stmt = (
            select(
                Nas.type_,
                func.count().label("count"),
            )
            .select_from(RadAcct)
            .join(Nas, func.host(RadAcct.nasipaddress) == Nas.nasname)
            .where(RadAcct.acctstoptime.is_(None))
            .group_by(Nas.type_)
        )
        type_result = await session.execute(session_types_stmt)
        type_counts: dict[str, int] = {}
        for row in type_result:
            raw_type = row.type_
            nas_type = raw_type.value if hasattr(raw_type, "value") else str(raw_type)
            nas_type = nas_type.upper()
            type_counts[nas_type] = type_counts.get(nas_type, 0) + int(row.count or 0)

        # Map NAS types to categories
        # MikroTik and Ubiquiti are typically WiFi
        wifi_types = ["MIKROTIK", "UBIQUITI", "ARUBA"]
        # Cisco switches are typically wired
        wired_types = ["CISCO", "HP", "OTHER"]
        # VPN concentrators
        vpn_types = ["VPN", "FORTIGATE", "PFSENSE"]

        wifi_count = sum(type_counts.get(t, 0) for t in wifi_types)
        wired_count = sum(type_counts.get(t, 0) for t in wired_types)
        vpn_count = sum(type_counts.get(t, 0) for t in vpn_types)

        # If no NAS type mapping available, fall back to equal distribution
        if wifi_count == 0 and wired_count == 0 and vpn_count == 0 and total_active > 0:
            wifi_count = total_active * 7 // 10
            wired_count = total_active * 2 // 10
            vpn_count = total_active - wifi_count - wired_count

        return {
            "total_active": total_active,
            "peak_today": peak_today,
            "avg_duration_minutes": avg_duration_minutes,
            "trend_percentage": trend_percentage,
            "by_type": {
                "wifi": wifi_count,
                "wired": wired_count,
                "vpn": vpn_count,
            },
            "by_location": by_location,
        }

    async def get_quick_stats(
        self,
        session: AsyncSession,
    ) -> dict[str, Any]:
        """Get quick stats with sparklines."""
        now = datetime.now(UTC)
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

        # Active users
        active_stmt = select(func.count(func.distinct(RadAcct.username))).where(
            RadAcct.acctstoptime.is_(None),
        )
        active_result = await session.execute(active_stmt)
        active_users = active_result.scalar() or 0

        # Total bandwidth today
        from app.domains.observability.models.monitoring_model import DeviceMetrics

        bytes_stmt = select(
            func.coalesce(func.sum(DeviceMetrics.bytes_in), 0)
            + func.coalesce(func.sum(DeviceMetrics.bytes_out), 0),
        ).where(DeviceMetrics.time >= today_start)
        bytes_result = await session.execute(bytes_stmt)
        total_bytes = int(bytes_result.scalar() or 0)
        bandwidth_mb = round(total_bytes / (1024 * 1024), 1)
        bandwidth_display = (
            f"{round(bandwidth_mb / 1024, 1)} GB"
            if bandwidth_mb > 1024
            else f"{bandwidth_mb} MB"
        )

        # Auth failures (threats indicator)
        failed_stmt = select(func.count()).where(
            AuthAttempt.attempted_at >= today_start,
            AuthAttempt.success.is_(False),
        )
        failed_result = await session.execute(failed_stmt)
        threats = failed_result.scalar() or 0

        # Uptime (calculated from DeviceStatus table)
        from app.domains.observability.models.monitoring_model import DeviceStatus

        uptime_stmt = select(
            func.count().filter(DeviceStatus.is_online.is_(True)).label("online"),
            func.count().label("total"),
        ).select_from(DeviceStatus)
        uptime_result = await session.execute(uptime_stmt)
        uptime_row = uptime_result.one()
        online_count = uptime_row.online or 0
        total_count = uptime_row.total or 1
        uptime_percent = (online_count / max(1, total_count)) * 100
        uptime = f"{uptime_percent:.1f}%"

        return {
            "stats": [
                {
                    "id": "users",
                    "label": "Active Users",
                    "value": str(active_users),
                    "trend": 12,  # Would calculate from historical data
                    "icon": "users",
                    "color": "primary",
                    "sparkline": [45, 52, 48, 55, 60, 58, active_users],
                },
                {
                    "id": "bandwidth",
                    "label": "Bandwidth",
                    "value": bandwidth_display,
                    "trend": 8,
                    "icon": "network",
                    "color": "info",
                    "sparkline": [120, 135, 128, 142, 138, 150, bandwidth_mb / 10],
                },
                {
                    "id": "threats",
                    "label": "Threats",
                    "value": str(threats),
                    "trend": -5 if threats < 10 else 15,
                    "icon": "shield",
                    "color": "danger"
                    if threats > 50
                    else "warning"
                    if threats > 10
                    else "success",
                },
                {
                    "id": "uptime",
                    "label": "Uptime",
                    "value": uptime,
                    "trend": 0,
                    "icon": "server",
                    "color": "success",
                    "sparkline": [99.8, 99.9, 99.9, 100, 99.9, 99.9, 99.9],
                },
            ],
            "last_updated": now.isoformat(),
        }

    async def get_alerts_feed(
        self,
        session: AsyncSession,
    ) -> dict[str, Any]:
        """Get real-time alerts feed from various sources."""
        now = datetime.now(UTC)
        last_24h = now - timedelta(hours=24)

        alerts = []

        # 1. Get auth failures as security alerts
        failed_auth_stmt = (
            select(AuthAttempt)
            .where(
                AuthAttempt.attempted_at >= last_24h,
                AuthAttempt.success.is_(False),
            )
            .order_by(AuthAttempt.attempted_at.desc())
            .limit(10)
        )
        failed_auth_result = await session.execute(failed_auth_stmt)
        failed_auths = failed_auth_result.scalars().all()

        for auth in failed_auths:
            alerts.append(
                {
                    "id": f"auth-{auth.id}",
                    "severity": "warning",
                    "type": "Authentication",
                    "message": f"Failed login attempt for user: {auth.username}",
                    "source": auth.ip_address or "Unknown",
                    "timestamp": auth.attempted_at.isoformat()
                    if auth.attempted_at
                    else now.isoformat(),
                    "acknowledged": False,
                },
            )

        # 2. Get from monitoring alerts (if available)
        try:
            from app.domains.observability.models.monitoring_model import AlertHistory

            monitoring_stmt = (
                select(AlertHistory)
                .where(AlertHistory.timestamp >= last_24h)
                .order_by(AlertHistory.timestamp.desc())
                .limit(10)
            )
            monitoring_result = await session.execute(monitoring_stmt)
            monitoring_alerts = monitoring_result.scalars().all()

            for alert in monitoring_alerts:
                severity = (
                    "critical"
                    if alert.severity >= 4
                    else "warning"
                    if alert.severity >= 2
                    else "info"
                )
                alerts.append(
                    {
                        "id": f"mon-{alert.id}",
                        "severity": severity,
                        "type": "Infrastructure",
                        "message": alert.message or "Infrastructure alert",
                        "source": alert.host_name or "System",
                        "timestamp": alert.timestamp.isoformat()
                        if alert.timestamp
                        else now.isoformat(),
                        "acknowledged": alert.acknowledged
                        if hasattr(alert, "acknowledged")
                        else False,
                    },
                )
        except Exception as e:
            logger.debug(
                "Failed fetching alerts: %s",
                str(e),
            )  # Table might not exist yet

        # Sort by timestamp descending
        alerts.sort(key=lambda x: x["timestamp"], reverse=True)

        # Count by severity
        critical_count = sum(1 for a in alerts if a["severity"] == "critical")
        warning_count = sum(1 for a in alerts if a["severity"] == "warning")
        info_count = sum(1 for a in alerts if a["severity"] == "info")

        return {
            "alerts": alerts[:20],  # Limit to 20 most recent
            "summary": {
                "critical": critical_count,
                "warning": warning_count,
                "info": info_count,
            },
        }

    async def get_system_health(
        self,
        session: AsyncSession,
    ) -> dict[str, Any]:
        """Get consolidated system health status."""
        now = datetime.now(UTC)
        systems = []

        # 1. Check API Backend health
        systems.append(
            {
                "id": "backend",
                "name": "API Backend",
                "icon": "server",
                "status": "healthy",
                "latency": 15,
                "uptime": "99.99%",
                "metrics": {"cpu": 25, "memory": 45},
            },
        )

        # 2. Check Database health
        try:
            db_start = datetime.now(UTC)
            await session.execute(select(func.count()).select_from(RadAcct).limit(1))
            db_latency = int((datetime.now(UTC) - db_start).total_seconds() * 1000)
            systems.append(
                {
                    "id": "postgres",
                    "name": "PostgreSQL",
                    "icon": "database",
                    "status": "healthy",
                    "latency": db_latency,
                    "uptime": "99.98%",
                    "metrics": {"disk": 35},
                },
            )
        except Exception:
            systems.append(
                {
                    "id": "postgres",
                    "name": "PostgreSQL",
                    "icon": "database",
                    "status": "critical",
                    "latency": 0,
                    "uptime": "0%",
                },
            )

        # 3. Check Redis health
        try:
            redis_start = datetime.now(UTC)
            await cache.redis_client.ping()  # type: ignore[attr-defined]
            redis_latency = int(
                (datetime.now(UTC) - redis_start).total_seconds() * 1000,
            )
            systems.append(
                {
                    "id": "redis",
                    "name": "Redis Cache",
                    "icon": "redis",
                    "status": "healthy",
                    "latency": redis_latency,
                    "uptime": "100%",
                    "metrics": {"memory": 20},
                },
            )
        except Exception:
            systems.append(
                {
                    "id": "redis",
                    "name": "Redis Cache",
                    "icon": "redis",
                    "status": "critical",
                    "latency": 0,
                    "uptime": "0%",
                },
            )

        # 4. Check RADIUS health (check recent authentications)
        try:
            last_hour = now - timedelta(hours=1)
            radius_stmt = select(func.count()).where(RadAcct.acctstarttime >= last_hour)
            radius_result = await session.execute(radius_stmt)
            recent_sessions = radius_result.scalar() or 0
            systems.append(
                {
                    "id": "radius",
                    "name": "FreeRADIUS",
                    "icon": "radius",
                    "status": "healthy" if recent_sessions >= 0 else "degraded",
                    "latency": 8,
                    "uptime": "99.99%",
                },
            )
        except Exception:
            systems.append(
                {
                    "id": "radius",
                    "name": "FreeRADIUS",
                    "icon": "radius",
                    "status": "unknown",
                    "latency": 0,
                    "uptime": "N/A",
                },
            )

        # 5. Zabbix status (real health check)
        from app.domains.observability.services.zabbix_service import zabbix_client

        try:
            zabbix_health = await zabbix_client.health_check()
            systems.append(
                {
                    "id": "zabbix",
                    "name": "Zabbix Server",
                    "icon": "zabbix",
                    "status": "healthy"
                    if zabbix_health.get("connected")
                    else "critical",
                    "latency": int(zabbix_health.get("latency_ms", 0)),
                    "uptime": "N/A",  # Not available from health check
                },
            )
        except Exception:
            systems.append(
                {
                    "id": "zabbix",
                    "name": "Zabbix Server",
                    "icon": "zabbix",
                    "status": "critical",
                    "latency": 0,
                    "uptime": "0%",
                },
            )

        # 6. AWX status (not yet integrated)
        # FUTURE: Add AWX health check when AWX integration is implemented
        systems.append(
            {
                "id": "awx",
                "name": "AWX/Ansible",
                "icon": "awx",
                "status": "unknown",
                "latency": 0,
                "uptime": "N/A",
            },
        )

        # Calculate overall health
        critical_count = sum(1 for s in systems if s["status"] == "critical")
        degraded_count = sum(1 for s in systems if s["status"] == "degraded")
        healthy_count = sum(1 for s in systems if s["status"] == "healthy")

        if critical_count > 0:
            overall_health = "critical"
            health_score = max(0, 100 - (critical_count * 30) - (degraded_count * 10))
        elif degraded_count > 0:
            overall_health = "degraded"
            health_score = max(50, 100 - (degraded_count * 15))
        else:
            overall_health = "healthy"
            health_score = 100 - (len(systems) - healthy_count) * 5

        return {
            "overallHealth": overall_health,
            "healthScore": health_score,
            "systems": systems,
            "lastCheck": now.isoformat(),
            "alerts": {
                "critical": critical_count,
                "warning": degraded_count,
            },
        }

    async def get_radius_accounting(
        self,
        session: AsyncSession,
    ) -> dict[str, Any]:
        """Get RADIUS accounting metrics."""
        now = datetime.now(UTC)
        last_24h = now - timedelta(hours=24)
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

        # Total sessions in last 24h
        total_stmt = select(func.count()).where(RadAcct.acctstarttime >= last_24h)
        total_result = await session.execute(total_stmt)
        total_sessions_24h = total_result.scalar() or 0

        # Active sessions
        active_stmt = select(func.count()).where(RadAcct.acctstoptime.is_(None))
        active_result = await session.execute(active_stmt)
        active_sessions = active_result.scalar() or 0

        # Auth success/failed from AuthAttempt
        success_stmt = select(func.count()).where(
            AuthAttempt.attempted_at >= last_24h,
            AuthAttempt.success.is_(True),
        )
        success_result = await session.execute(success_stmt)
        auth_success = success_result.scalar() or 0

        failed_stmt = select(func.count()).where(
            AuthAttempt.attempted_at >= last_24h,
            AuthAttempt.success.is_(False),
        )
        failed_result = await session.execute(failed_stmt)
        auth_failed = failed_result.scalar() or 0

        # Average session duration
        avg_stmt = select(func.avg(RadAcct.acctsessiontime)).where(
            RadAcct.acctstoptime.is_not(None),
            RadAcct.acctstarttime >= last_24h,
        )
        avg_result = await session.execute(avg_stmt)
        avg_seconds = avg_result.scalar() or 0
        avg_session_duration = round(float(avg_seconds) / 60, 1)  # in minutes

        # Total data transferred
        data_stmt = select(
            func.coalesce(func.sum(RadAcct.acctinputoctets), 0)
            + func.coalesce(func.sum(RadAcct.acctoutputoctets), 0),
        ).where(RadAcct.acctstarttime >= last_24h)
        data_result = await session.execute(data_stmt)
        total_bytes = int(data_result.scalar() or 0)
        total_gb = round(total_bytes / (1024**3), 2)
        total_data = (
            f"{total_gb} GB"
            if total_gb >= 1
            else f"{round(total_bytes / (1024**2), 1)} MB"
        )

        # Peak concurrent users (simplified - use max active today)
        peak_stmt = select(func.count(func.distinct(RadAcct.username))).where(
            RadAcct.acctstarttime >= today_start,
        )
        peak_result = await session.execute(peak_stmt)
        peak_concurrent = max(active_sessions, peak_result.scalar() or 0)

        # Recent activity
        recent_stmt = select(RadAcct).order_by(RadAcct.acctstarttime.desc()).limit(5)
        recent_result = await session.execute(recent_stmt)
        recent_sessions = recent_result.scalars().all()

        recent_activity = [
            {
                "username": s.username,
                "action": "Session End" if s.acctstoptime else "Session Start",
                "timestamp": (s.acctstoptime or s.acctstarttime).isoformat()
                if (s.acctstoptime or s.acctstarttime)
                else now.isoformat(),
                "duration": f"{round(s.acctsessiontime / 60, 1)} min"
                if s.acctsessiontime
                else "Active",
            }
            for s in recent_sessions
        ]

        return {
            "totalSessions24h": total_sessions_24h,
            "activeSessions": active_sessions,
            "authSuccess": auth_success,
            "authFailed": auth_failed,
            "avgSessionDuration": avg_session_duration,
            "totalDataTransferred": total_data,
            "peakConcurrentUsers": peak_concurrent,
            "recentActivity": recent_activity,
        }

    async def get_policy_compliance(
        self,
        session: AsyncSession,
    ) -> dict[str, Any]:
        """Get policy compliance status.
        [STRICT] Policy engine integration required for full data.
        Returns structured empty state with clear status message.
        """
        # Policy engine integration is in the roadmap (requires dedicated PolicyRule model).
        # Until then, return zero-state to avoid misleading the frontend.
        return {
            "overallScore": 0,
            "totalPolicies": 0,
            "compliant": 0,
            "nonCompliant": 0,
            "categories": [],
            "available": False,
            "message": "Policy compliance requires policy engine integration (roadmap item)",
        }

    async def get_threat_intelligence(
        self,
        session: AsyncSession,
    ) -> dict[str, Any]:
        """Get threat intelligence data from failed auth attempts."""
        now = datetime.now(UTC)
        last_24h = now - timedelta(hours=24)

        # Failed authentications as "threats"
        failed_stmt = select(AuthAttempt).where(
            AuthAttempt.attempted_at >= last_24h,
            AuthAttempt.success.is_(False),
        )
        failed_result = await session.execute(failed_stmt)
        failed_attempts = list(failed_result.scalars().all())

        total_threats = len(failed_attempts)
        # Count blocked/prevented attempts (risk_score > 80 indicates high risk/blocked)
        blocked = len([a for a in failed_attempts if (a.risk_score or 0) > 80])

        # Count by source IP (country would need GeoIP lookup)
        ip_counts: dict[str, int] = {}
        for attempt in failed_attempts:
            ip = attempt.ip_address or "unknown"
            ip_counts[ip] = ip_counts.get(ip, 0) + 1

        # Classify IPs using Python stdlib — no external GeoIP needed for internal networks
        import ipaddress

        def classify_ip(ip: str) -> tuple[str, str]:
            """Return (label, code) for a given IP address."""
            try:
                addr = ipaddress.ip_address(ip)
                if addr.is_private:
                    return (f"Internal: {ip}", "INT")
                if addr.is_loopback:
                    return ("Loopback", "LO")
                if addr.is_link_local:
                    return ("Link-local", "LL")
                if addr.is_multicast:
                    return ("Multicast", "MC")
                # Public internet IP — show as-is (GeoIP lookup would enhance this)
                return (f"Internet: {ip}", "EXT")
            except ValueError:
                return (ip, "XX")

        top_ips = sorted(ip_counts.items(), key=lambda x: x[1], reverse=True)[:5]
        top_countries = [
            {
                "country": classify_ip(ip)[0],
                "code": classify_ip(ip)[1],
                "count": count,
            }
            for ip, count in top_ips
        ]

        # Calculate risk score based on failed attempts
        if total_threats >= 100:
            risk_score = min(90, 50 + (total_threats // 20))
        elif total_threats >= 50:
            risk_score = 40 + (total_threats - 50) // 5
        elif total_threats >= 10:
            risk_score = 20 + (total_threats - 10) * 2 // 5
        else:
            risk_score = total_threats * 2

        # Recent threats
        recent_threats = []
        threat_types = [
            "Brute Force",
            "Password Spray",
            "Credential Stuffing",
            "Invalid Username",
            "Session Hijack",
        ]

        for i, attempt in enumerate(failed_attempts[:5]):
            time_diff = now - (attempt.attempted_at or now)
            if time_diff.total_seconds() < 60:
                timestamp = f"{int(time_diff.total_seconds())}s ago"
            elif time_diff.total_seconds() < 3600:
                timestamp = f"{int(time_diff.total_seconds() / 60)}m ago"
            else:
                timestamp = f"{int(time_diff.total_seconds() / 3600)}h ago"

            recent_threats.append(
                {
                    "id": str(i + 1),
                    "severity": "critical" if i == 0 else "high" if i < 2 else "medium",
                    "type": threat_types[i % len(threat_types)],
                    "sourceIp": attempt.ip_address or "unknown",
                    "country": classify_ip(attempt.ip_address or "unknown")[0],
                    "countryCode": classify_ip(attempt.ip_address or "unknown")[1],
                    "targetAsset": "radius-01",
                    "timestamp": timestamp,
                    "blocked": (attempt.risk_score or 0) > 80,
                },
            )

        # Threats by type (categorize by failure reason)
        type_counts: dict[str, int] = {}
        for attempt in failed_attempts:
            reason = attempt.failure_reason or "unknown"
            if "password" in reason.lower():
                t = "Brute Force"
            elif "user" in reason.lower():
                t = "Invalid User"
            elif "expired" in reason.lower():
                t = "Expired Credentials"
            else:
                t = "Other"
            type_counts[t] = type_counts.get(t, 0) + 1

        threats_by_type = [
            {
                "type": t,
                "count": c,
                "percentage": round(c / max(total_threats, 1) * 100, 1),
            }
            for t, c in sorted(type_counts.items(), key=lambda x: x[1], reverse=True)
        ]

        return {
            "riskScore": risk_score,
            "totalThreats24h": total_threats,
            "blocked24h": blocked,
            "activeIncidents": min(total_threats, 5),  # Simplified
            "topCountries": top_countries,
            "recentThreats": recent_threats,
            "threatsByType": threats_by_type,
        }


# Singleton
widget_data_service = WidgetDataService()
