"""Analytics Aggregation Service - Hourly/Daily Data Summarization

Responsibilities:
- Aggregate hourly bandwidth usage
- Calculate session statistics
- Identify top talkers
- Generate time-series data for charts
"""

from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING

from sqlalchemy import and_, func, select
from structlog import get_logger

from app.domains.radius.models import RadAcct

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.analytics.aggregation")


class AggregationService:
    """Analytics data aggregation service."""

    async def aggregate_hourly(
        self,
        session: AsyncSession,
        start: datetime,
        end: datetime,
    ) -> dict[str, int]:
        """Aggregate accounting data for the specified hour.

        Args:
            session: Database session
            start: Hour start time (e.g. 2024-01-01 10:00:00)
            end: Hour end time (e.g. 2024-01-01 11:00:00)

        Returns:
            Statistics dict

        """
        logger.info(
            "analytics.aggregate_hourly.start",
            start=start.isoformat(),
            end=end.isoformat(),
        )

        # Aggregate bandwidth by user
        bandwidth_by_user = await self._aggregate_bandwidth_by_user(session, start, end)

        # Count sessions
        session_count = await self._count_sessions(session, start, end)

        # Get unique users
        unique_users = await self._count_unique_users(session, start, end)

        # Identify top talkers
        top_talkers = await self._get_top_talkers(session, start, end, limit=10)

        logger.info(
            "analytics.aggregate_hourly.completed",
            sessions=session_count,
            unique_users=unique_users,
            top_talkers_count=len(top_talkers),
        )

        return {
            "period_start": start.isoformat(),
            "period_end": end.isoformat(),
            "session_count": session_count,
            "unique_users": unique_users,
            "total_bandwidth": sum(u["total_bytes"] for u in bandwidth_by_user),
            "top_talkers": top_talkers,
        }

    async def _aggregate_bandwidth_by_user(
        self,
        session: AsyncSession,
        start: datetime,
        end: datetime,
    ) -> list[dict[str, object]]:
        """Aggregate total bandwidth per user in the time range.

        Returns:
            List of {username, input_bytes, output_bytes, total_bytes}

        """
        stmt = (
            select(
                RadAcct.username,
                func.sum(RadAcct.acctinputoctets).label("input_bytes"),
                func.sum(RadAcct.acctoutputoctets).label("output_bytes"),
                (
                    func.sum(RadAcct.acctinputoctets)
                    + func.sum(RadAcct.acctoutputoctets)
                ).label("total_bytes"),
            )
            .where(
                and_(
                    RadAcct.acctstarttime >= start,
                    RadAcct.acctstarttime < end,
                ),
            )
            .group_by(RadAcct.username)
        )

        result = await session.execute(stmt)
        rows = result.all()

        return [
            {
                "username": row[0],
                "input_bytes": row[1] or 0,
                "output_bytes": row[2] or 0,
                "total_bytes": row[3] or 0,
            }
            for row in rows
        ]

    async def _count_sessions(
        self,
        session: AsyncSession,
        start: datetime,
        end: datetime,
    ) -> int:
        """Count total sessions started in time range."""
        stmt = select(func.count(RadAcct.radacctid)).where(
            and_(
                RadAcct.acctstarttime >= start,
                RadAcct.acctstarttime < end,
            ),
        )

        result = await session.execute(stmt)
        return result.scalar() or 0

    async def _count_unique_users(
        self,
        session: AsyncSession,
        start: datetime,
        end: datetime,
    ) -> int:
        """Count unique users with sessions in time range."""
        stmt = select(func.count(func.distinct(RadAcct.username))).where(
            and_(
                RadAcct.acctstarttime >= start,
                RadAcct.acctstarttime < end,
            ),
        )

        result = await session.execute(stmt)
        return result.scalar() or 0

    async def _get_top_talkers(
        self,
        session: AsyncSession,
        start: datetime,
        end: datetime,
        limit: int = 10,
    ) -> list[dict[str, object]]:
        """Get top N users by bandwidth consumption.

        Returns:
            List of {username, total_bytes, rank}

        """
        stmt = (
            select(
                RadAcct.username,
                (
                    func.sum(RadAcct.acctinputoctets)
                    + func.sum(RadAcct.acctoutputoctets)
                ).label("total_bytes"),
            )
            .where(
                and_(
                    RadAcct.acctstarttime >= start,
                    RadAcct.acctstarttime < end,
                ),
            )
            .group_by(RadAcct.username)
            .order_by(
                func.sum(RadAcct.acctinputoctets + RadAcct.acctoutputoctets).desc(),
            )
            .limit(limit)
        )

        result = await session.execute(stmt)
        rows = result.all()

        return [
            {"rank": idx + 1, "username": row[0], "total_bytes": row[1] or 0}
            for idx, row in enumerate(rows)
        ]

    async def get_hourly_stats(
        self,
        session: AsyncSession,
        hours: int = 24,
    ) -> list[dict[str, object]]:
        """Get aggregated stats for the last N hours.

        Args:
            session: Database session
            hours: Number of hours to look back

        Returns:
            List of hourly stats

        """
        now = datetime.now(UTC)
        stats = []

        for i in range(hours):
            hour_end = now - timedelta(hours=i)
            hour_end = hour_end.replace(minute=0, second=0, microsecond=0)
            hour_start = hour_end - timedelta(hours=1)

            hourly_data = await self.aggregate_hourly(session, hour_start, hour_end)
            stats.append(hourly_data)

        return stats

    async def get_daily_summary(
        self,
        session: AsyncSession,
        target_date: datetime | None = None,
    ) -> dict[str, object]:
        """Get daily summary statistics.

        Args:
            session: Database session
            target_date: Date to summarize (defaults to today)

        Returns:
            Summary dict

        """
        if target_date is None:
            target_date = datetime.now(UTC)

        day_start = target_date.replace(hour=0, minute=0, second=0, microsecond=0)
        day_end = day_start + timedelta(days=1)

        logger.info(
            "analytics.daily_summary.start",
            date=day_start.date().isoformat(),
        )

        # Total sessions
        total_sessions = await self._count_sessions(session, day_start, day_end)

        # Total unique users
        total_users = await self._count_unique_users(session, day_start, day_end)

        # Total bandwidth
        bandwidth_stmt = select(
            func.sum(RadAcct.acctinputoctets + RadAcct.acctoutputoctets),
        ).where(
            and_(
                RadAcct.acctstarttime >= day_start,
                RadAcct.acctstarttime < day_end,
            ),
        )
        bandwidth_result = await session.execute(bandwidth_stmt)
        total_bandwidth = bandwidth_result.scalar() or 0

        # Average session time
        time_stmt = select(func.avg(RadAcct.acctsessiontime)).where(
            and_(
                RadAcct.acctstarttime >= day_start,
                RadAcct.acctstarttime < day_end,
                RadAcct.acctstoptime.is_not(None),  # type: ignore[union-attr]
            ),
        )
        time_result = await session.execute(time_stmt)
        avg_session_time = time_result.scalar() or 0

        # Peak hour (hour with most sessions)
        peak_hour_stmt = (
            select(
                func.date_trunc("hour", RadAcct.acctstarttime).label("hour"),
                func.count(RadAcct.radacctid).label("session_count"),
            )
            .where(
                and_(
                    RadAcct.acctstarttime >= day_start,
                    RadAcct.acctstarttime < day_end,
                ),
            )
            .group_by("hour")
            .order_by(func.count(RadAcct.radacctid).desc())
            .limit(1)
        )
        peak_result = await session.execute(peak_hour_stmt)
        peak_row = peak_result.first()

        peak_hour = None
        peak_count = 0
        if peak_row:
            peak_hour = peak_row[0].hour if peak_row[0] else None
            peak_count = peak_row[1]

        logger.info(
            "analytics.daily_summary.completed",
            date=day_start.date().isoformat(),
            sessions=total_sessions,
            users=total_users,
        )

        return {
            "date": day_start.date().isoformat(),
            "total_sessions": total_sessions,
            "unique_users": total_users,
            "total_bandwidth_bytes": total_bandwidth,
            "avg_session_time_seconds": int(avg_session_time),
            "peak_hour": peak_hour,
            "peak_sessions": peak_count,
        }

    async def get_traffic_trend(
        self,
        session: AsyncSession,
        start: datetime,
        end: datetime,
        interval: str = "1d",
        nas_ip: str | None = None,
        username: str | None = None,
    ) -> list[dict[str, object]]:
        """Get traffic trend (download/upload) grouped by time bucket.

        Args:
            session: Database session
            start: Start time
            end: End time
            interval: Granularity (1h, 1d, 1w, 1mo, 1y)
            nas_ip: Optional NAS IP filter
            username: Optional Username filter
        """
        interval_map = {
            "1h": "1 hour",
            "1d": "1 day",
            "1w": "1 week",
            "1mo": "1 month",
            "1y": "1 year",
        }
        pg_interval = interval_map.get(interval, "1 day")

        bucket_col = func.time_bucket(pg_interval, RadAcct.acctstarttime).label("time_bucket")

        stmt = (
            select(
                bucket_col,
                func.sum(RadAcct.acctinputoctets).label("upload_bytes"),
                func.sum(RadAcct.acctoutputoctets).label("download_bytes"),
                func.count(RadAcct.radacctid).label("session_count"),
            )
            .where(
                and_(
                    RadAcct.acctstarttime >= start,
                    RadAcct.acctstarttime <= end,
                ),
            )
        )

        if nas_ip:
            stmt = stmt.where(RadAcct.nasipaddress == nas_ip)
        if username:
            stmt = stmt.where(RadAcct.username == username)

        stmt = stmt.group_by("time_bucket").order_by("time_bucket")

        result = await session.execute(stmt)
        rows = result.all()

        return [
            {
                "time": row[0].isoformat() if row[0] else None,
                "upload_bytes": row[1] or 0,
                "download_bytes": row[2] or 0,
                "session_count": row[3] or 0,
            }
            for row in rows
        ]

    async def get_period_summary(
        self,
        session: AsyncSession,
        start: datetime,
        end: datetime,
        nas_ip: str | None = None,
        username: str | None = None,
    ) -> dict[str, object]:
        """Get aggregate summary for an arbitrary time period.
        
        [2026-05-07]
        CHANGE  : Added generic period summary for analytics reports.
        REASON  : Support dashboard date range picker and report widget.
        IMPACT  : Analytics aggregation layer.
        """
        # 1. Bandwidth
        bw_stmt = select(
            func.sum(RadAcct.acctinputoctets).label("upload"),
            func.sum(RadAcct.acctoutputoctets).label("download"),
        ).where(
            and_(
                RadAcct.acctstarttime >= start,
                RadAcct.acctstarttime <= end,
            )
        )
        
        # 2. Sessions & Users
        session_stmt = select(
            func.count(RadAcct.radacctid).label("total_sessions"),
            func.count(func.distinct(RadAcct.username)).label("unique_users"),
        ).where(
            and_(
                RadAcct.acctstarttime >= start,
                RadAcct.acctstarttime <= end,
            )
        )

        if nas_ip:
            bw_stmt = bw_stmt.where(RadAcct.nasipaddress == nas_ip)
            session_stmt = session_stmt.where(RadAcct.nasipaddress == nas_ip)
        if username:
            bw_stmt = bw_stmt.where(RadAcct.username == username)
            session_stmt = session_stmt.where(RadAcct.username == username)

        bw_res = (await session.execute(bw_stmt)).first()
        sess_res = (await session.execute(session_stmt)).first()

        upload = bw_res[0] or 0 if bw_res else 0
        download = bw_res[1] or 0 if bw_res else 0
        total_sessions = sess_res[0] or 0 if sess_res else 0
        unique_users = sess_res[1] or 0 if sess_res else 0

        return {
            "start": start.isoformat(),
            "end": end.isoformat(),
            "total_upload_bytes": upload,
            "total_download_bytes": download,
            "total_traffic_bytes": upload + download,
            "total_sessions": total_sessions,
            "unique_users": unique_users,
            "avg_bandwidth_per_user": (upload + download) // unique_users if unique_users > 0 else 0,
        }


# Singleton instance
aggregation_service = AggregationService()
