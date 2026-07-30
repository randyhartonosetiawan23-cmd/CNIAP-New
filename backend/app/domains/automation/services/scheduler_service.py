"""Scheduler Service - Background Jobs for Automation

Responsibilities:
- Quota enforcement (check & disconnect exceeded users)
- NAS health checks (periodic ping/SNMP)
- Cleanup tasks (old sessions, logs, notifications, anomaly events)
- Periodic aggregations
- DLQ monitoring

Uses APScheduler for job scheduling.
"""

from datetime import UTC, datetime, timedelta

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.triggers.interval import IntervalTrigger
from sqlalchemy import select
from structlog import get_logger

from app.core.config import settings
from app.core.db import async_session_maker

logger = get_logger("service.scheduler")


class SchedulerService:
    """Background job scheduler service."""

    def __init__(self) -> None:
        self.scheduler = AsyncIOScheduler(timezone="UTC")
        self._running = False

    def start(self) -> None:
        """Start the scheduler with all jobs."""
        if self._running:
            logger.warning("scheduler.already_running")
            return

        logger.info("scheduler.starting")

        # Register jobs
        self._register_jobs()

        # Start scheduler
        self.scheduler.start()
        self._running = True

        logger.info("scheduler.started", job_count=len(self.scheduler.get_jobs()))

    def shutdown(self) -> None:
        """Gracefully shutdown scheduler."""
        if not self._running:
            return

        logger.info("scheduler.shutting_down")
        self.scheduler.shutdown(wait=True)
        self._running = False
        logger.info("scheduler.stopped")

    def _register_jobs(self) -> None:
        """Register all scheduled jobs."""
        # Job 1: Quota Enforcement (every 5 minutes)
        self.scheduler.add_job(
            self._job_quota_enforcement,
            trigger=IntervalTrigger(minutes=5),
            id="quota_enforcement",
            name="RADIUS Quota Enforcement",
            max_instances=1,
            coalesce=True,
        )

        # [DATE: 2026-07-28] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE  : Register legacy NAS ping only behind an explicit rollback flag.
        # REASON  : Rust pinger is the single ICMP owner in normal operation.
        # IMPACT  : APScheduler no longer duplicates ICMP traffic by default.
        # REF     : CNIAP-0155
        if settings.LEGACY_NAS_PING_ENABLED:
            self.scheduler.add_job(
                self._job_nas_health_check,
                trigger=IntervalTrigger(minutes=2),
                id="nas_health_check",
                name="NAS Health Check (Legacy Rollback)",
                max_instances=1,
                coalesce=True,
            )

        # Job 3: Session Cleanup (daily at 02:00 UTC)
        self.scheduler.add_job(
            self._job_cleanup_old_sessions,
            trigger=CronTrigger(hour=2, minute=0),
            id="cleanup_sessions",
            name="Cleanup Old Sessions",
            max_instances=1,
        )

        # Job 4: Analytics Aggregation (hourly)
        self.scheduler.add_job(
            self._job_analytics_aggregation,
            trigger=CronTrigger(minute=0),  # Every hour at minute 0
            id="analytics_hourly",
            name="Hourly Analytics Aggregation",
            max_instances=1,
        )

        # Job 5: Anomaly Events Cleanup (daily at 02:30 UTC)
        self.scheduler.add_job(
            self._job_cleanup_anomaly_events,
            trigger=CronTrigger(hour=2, minute=30),
            id="cleanup_anomaly_events",
            name="Cleanup Old Anomaly Events (90d retention)",
            max_instances=1,
        )

        # Job 6: Notification Cleanup (daily at 03:00 UTC)
        # [DATE: 2026-07-30] [ICT Admin]
        # CHANGE  : Add daily notification cleanup to prevent unbounded table growth.
        # REASON  : 93K+ notifications accumulated in ~43 days without any purge mechanism.
        #           All were broadcast (user_id=NULL) "Firewall Block Applied" warnings.
        # IMPACT  : Retains 30 days of notifications, purges older entries.
        # REF     : CNIAP-0160
        self.scheduler.add_job(
            self._job_cleanup_notifications,
            trigger=CronTrigger(hour=3, minute=0),
            id="cleanup_notifications",
            name="Cleanup Old Notifications (30d retention)",
            max_instances=1,
        )

    # =========================================================================
    # JOB IMPLEMENTATIONS
    # =========================================================================

    async def _job_quota_enforcement(self) -> None:
        """Check active users against quotas and disconnect if exceeded.

        Checks:
        - Daily time quota (Usage-Time-Daily)
        - Monthly data quota (Usage-Data-Monthly)
        """
        logger.info("scheduler.quota_enforcement.start")

        try:
            async with async_session_maker() as session:
                from app.domains.radius.services.quota_service import quota_service

                stats = await quota_service.enforce_quotas(session)

                logger.info(
                    "scheduler.quota_enforcement.completed",
                    checked=stats.get("checked", 0),
                    disconnected=stats.get("disconnected", 0),
                )

        except Exception:
            logger.exception("scheduler.quota_enforcement.error")

    async def _job_nas_health_check(self) -> None:
        """Check health of all active NAS devices.

        Checks:
        - ICMP ping reachability
        - SNMP connectivity (optional)
        - Updates last_seen timestamp
        """
        if not settings.LEGACY_NAS_PING_ENABLED:
            logger.debug(
                "scheduler.nas_health_check.skipped", reason="rust_pinger_owner"
            )
            return

        logger.info("scheduler.nas_health_check.start")

        try:
            async with async_session_maker() as session:
                from app.domains.radius.models import Nas as NAS

                # Get all active NAS
                stmt = select(NAS).where(NAS.is_monitored)
                result = await session.execute(stmt)
                nas_list = result.scalars().all()

                checked = 0
                online = 0
                offline = 0

                for nas in nas_list:
                    checked += 1

                    # Simple ICMP ping check
                    is_reachable = await self._ping_host(nas.nasname)

                    if is_reachable:
                        nas.last_seen_at = datetime.now(UTC)
                        nas.status = "online"
                        online += 1
                    else:
                        nas.status = "offline"
                        offline += 1

                await session.commit()

                logger.info(
                    "scheduler.nas_health_check.completed",
                    checked=checked,
                    online=online,
                    offline=offline,
                )

        except Exception:
            logger.exception("scheduler.nas_health_check.error")

    async def _job_cleanup_old_sessions(self) -> None:
        """Cleanup old accounting sessions (older than 90 days).

        Keeps database lean while maintaining compliance retention.
        """
        logger.info("scheduler.cleanup_sessions.start")

        try:
            async with async_session_maker() as session:
                from app.domains.radius.models import RadAcct

                cutoff_date = datetime.now(UTC) - timedelta(days=90)

                # Delete old closed sessions
                stmt = select(RadAcct).where(
                    RadAcct.acctstoptime < cutoff_date,  # type: ignore[operator]
                    RadAcct.acctstoptime.is_not(None),  # type: ignore[union-attr]
                )

                result = await session.execute(stmt)
                old_sessions = result.scalars().all()

                for session_obj in old_sessions:
                    await session.delete(session_obj)

                await session.commit()

                logger.info(
                    "scheduler.cleanup_sessions.completed",
                    deleted=len(old_sessions),
                )

        except Exception:
            logger.exception("scheduler.cleanup_sessions.error")

    async def _job_analytics_aggregation(self) -> None:
        """Aggregate hourly analytics data.

        Aggregates:
        - Bandwidth per user per hour
        - Session counts per hour
        - Top talkers per hour
        """
        logger.info("scheduler.analytics_aggregation.start")

        try:
            async with async_session_maker() as session:
                # Get last hour's data and aggregate
                end_time = datetime.now(UTC).replace(minute=0, second=0, microsecond=0)
                start_time = end_time - timedelta(hours=1)

                try:
                    from app.domains.analytics.services.aggregation_service import (
                        aggregation_service,
                    )

                    await aggregation_service.aggregate_hourly(
                        session,
                        start=start_time,
                        end=end_time,
                    )
                except ImportError:
                    logger.warning(
                        "scheduler.analytics_aggregation.skipped",
                        reason="aggregation_service not available",
                    )
                    return

                logger.info(
                    "scheduler.analytics_aggregation.completed",
                    period=f"{start_time} - {end_time}",
                )

        except Exception:
            logger.exception("scheduler.analytics_aggregation.error")

    async def _job_cleanup_anomaly_events(self) -> None:
        """Cleanup old anomaly events (older than 90 days).

        Calls the database function cleanup_old_anomaly_events()
        to maintain 90-day retention policy.
        """
        logger.info("scheduler.cleanup_anomaly_events.start")

        try:
            async with async_session_maker() as session:
                from sqlalchemy import text

                await session.execute(text("SELECT cleanup_old_anomaly_events()"))
                await session.commit()

                logger.info("scheduler.cleanup_anomaly_events.completed")

        except Exception:
            logger.exception("scheduler.cleanup_anomaly_events.error")

    # [DATE: 2026-07-30] [ICT Admin]
    # NEW JOB: Notification Cleanup
    async def _job_cleanup_notifications(self) -> None:
        """Cleanup old notifications (older than 30 days).

        Calls the database function cleanup_old_notifications()
        to maintain 30-day retention policy.
        Prevents unbounded table growth from broadcast notifications.
        """
        logger.info("scheduler.cleanup_notifications.start")

        try:
            async with async_session_maker() as session:
                from sqlalchemy import text

                # Call PL/pgSQL function: cleanup_old_notifications(30)
                result = await session.execute(
                    text("SELECT cleanup_old_notifications(:days)"),
                    {"days": 30},
                )
                row = result.fetchone()
                deleted = row[0] if row else 0
                await session.commit()

                logger.info(
                    "scheduler.cleanup_notifications.completed",
                    deleted=deleted,
                )

        except Exception:
            logger.exception("scheduler.cleanup_notifications.error")

    # =========================================================================
    # HELPERS
    # =========================================================================

    async def _ping_host(self, host: str, timeout: int = 2) -> bool:
        """Simple ICMP ping check.

        Args:
            host: IP address or hostname
            timeout: Timeout in seconds

        Returns:
            True if reachable, False otherwise

        """
        import asyncio
        import subprocess  # nosec B404

        try:
            # Use system ping command
            proc = await asyncio.create_subprocess_exec(
                "ping",
                "-c",
                "1",  # 1 packet
                "-W",
                str(timeout),  # timeout
                host,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )

            returncode = await proc.wait()
            return returncode == 0

        except Exception:
            return False


# Singleton instance
scheduler_service = SchedulerService()
