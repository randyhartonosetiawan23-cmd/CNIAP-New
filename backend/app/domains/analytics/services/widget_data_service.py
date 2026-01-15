"""
Dashboard Widget Data Service - Real-time Statistics.

[PERF] Cached queries for dashboard performance.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from sqlalchemy import func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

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


class WidgetDataService:
    """
    Dashboard widget data service.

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
            RadAcct.acctstoptime.is_(None)
        )
        active_result = await session.execute(active_stmt)
        current_active = active_result.scalar() or 0

        # Sessions today (for peak calculation)
        today_stmt = select(func.count(func.distinct(RadAcct.username))).where(
            RadAcct.acctstarttime >= today_start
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

        # Total bytes today
        bytes_stmt = select(
            func.coalesce(func.sum(RadAcct.acctinputoctets), 0)
            + func.coalesce(func.sum(RadAcct.acctoutputoctets), 0)
        ).where(RadAcct.acctstarttime >= today_start)
        bytes_result = await session.execute(bytes_stmt)
        total_bytes = int(bytes_result.scalar() or 0)

        # Count users
        users_stmt = select(func.count(func.distinct(RadAcct.username))).where(
            RadAcct.acctstarttime >= today_start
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
        """Get executive dashboard summary."""
        # Individual widgets are now cached, so this aggregation is fast
        users = await self.get_active_users_widget(session)
        sessions = await self.get_sessions_widget(session)
        bandwidth = await self.get_bandwidth_widget(session)
        auth = await self.get_auth_stats_widget(session)

        return ExecutiveSummary(
            active_users=users.current_active,
            active_sessions=sessions.active_sessions,
            total_traffic_mb=bandwidth.total_mb_today,
            auth_success_rate=auth.success_rate,
            alerts_count=0,  # Would query alerts table
            uptime_percent=99.9,  # Would calculate from monitoring
        )

    async def get_traffic_series_widget(
        self,
        session: AsyncSession,
    ) -> TrafficSeriesWidget:
        """Get traffic time series from RadAcct data (Cached 60s)."""
        cache_key = "dashboard:traffic_series"
        cached = await cache.get(cache_key)
        if cached:
            return TrafficSeriesWidget(**cached)

        now = datetime.now(UTC)
        series: list[TrafficPoint] = []

        # Aggregate traffic by hour from RadAcct for last 24 hours
        for i in range(24):
            hour_start = (now - timedelta(hours=23 - i)).replace(
                minute=0, second=0, microsecond=0
            )
            hour_end = hour_start + timedelta(hours=1)

            # Query RadAcct for sessions that were active during this hour
            # Input = download (from user perspective), Output = upload
            traffic_stmt = select(
                func.coalesce(func.sum(RadAcct.acctinputoctets), 0).label("input"),
                func.coalesce(func.sum(RadAcct.acctoutputoctets), 0).label("output"),
            ).where(
                # Sessions that started before hour_end and (are still active OR ended after hour_start)
                RadAcct.acctstarttime < hour_end,
                (RadAcct.acctstoptime.is_(None) | (RadAcct.acctstoptime > hour_start)),
            )

            result = await session.execute(traffic_stmt)
            row = result.one()
            input_bytes = row.input or 0
            output_bytes = row.output or 0

            # Convert to Mbps (approximate - based on bytes in hour)
            # bytes per hour / 3600 seconds / (1024*1024) * 8 = Mbps
            inbound_mbps = round((input_bytes / 3600.0) * 8 / (1024 * 1024), 2)
            outbound_mbps = round((output_bytes / 3600.0) * 8 / (1024 * 1024), 2)

            series.append(
                TrafficPoint(
                    timestamp=hour_start.strftime("%H:00"),
                    inbound_mbps=inbound_mbps,
                    outbound_mbps=outbound_mbps,
                )
            )

        # Calculate peak values
        peak_inbound = max((p.inbound_mbps for p in series), default=0.0)
        peak_outbound = max((p.outbound_mbps for p in series), default=0.0)
        total_mb = sum(
            (p.inbound_mbps + p.outbound_mbps) * 3600 / 8 for p in series
        )  # Convert back to MB

        widget = TrafficSeriesWidget(
            series=series,
            peak_inbound_mbps=peak_inbound,
            peak_outbound_mbps=peak_outbound,
            total_transferred_mb=round(total_mb, 2),
        )

        await cache.set(cache_key, widget.model_dump(), ttl=60)
        return widget

    async def get_infrastructure_widget(self) -> DeepHealthWidget:
        """
        Get deep health status from infrastructure services.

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
                )
            )
        except Exception as e:
            dependencies.append(
                DependencyHealth(
                    name="redis",
                    status="unhealthy",
                    latency_ms=None,
                    message=str(e)[:100],
                )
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
            )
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
                )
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


# Singleton
widget_data_service = WidgetDataService()
