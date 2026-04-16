from datetime import UTC, date, datetime, timedelta
from typing import TYPE_CHECKING

from sqlalchemy import func, select
from structlog import get_logger

from app.domains.analytics.models.analytics_meta_model import AnalyticsUserDailyUsage
from app.domains.radius.models.radius_models import RadAcct

if TYPE_CHECKING:
    from sqlmodel.ext.asyncio.session import AsyncSession

logger = get_logger("analytics.traffic_aggregation")


class TrafficAggregationService:
    """
    Service for aggregating raw RADIUS logs into long-term audit records.
    """

    async def aggregate_daily(self, session: AsyncSession, target_date: date) -> int:
        """
        Aggregate traffic per user for a specific day from RadAcct.

        Args:
            session: DB Session
            target_date: The date to aggregate (usually yesterday)

        Returns:
            Number of user records created/updated.
        """
        # Define time range for usage_date (00:00 to 23:59 UTC)
        start_dt = datetime.combine(target_date, datetime.min.time(), tzinfo=UTC)
        end_dt = start_dt + timedelta(days=1)

        logger.info(
            "aggregating_daily_traffic_start",
            date=target_date,
            start_dt=start_dt,
        )

        # Query: Sum stats for sessions ending on this day
        stmt = (
            select(
                RadAcct.username,
                func.sum(RadAcct.acctinputoctets).label("total_upload"),
                func.sum(RadAcct.acctoutputoctets).label("total_download"),
                func.sum(RadAcct.acctsessiontime).label("total_duration"),
                func.count(RadAcct.acctsessionid).label("session_count"),
            )
            .where(
                RadAcct.acctstoptime >= start_dt,
                RadAcct.acctstoptime < end_dt,
                RadAcct.username.isnot(None),  # Filter anonymous/system
            )
            .group_by(RadAcct.username)
        )

        result = await session.execute(stmt)
        rows = result.all()

        count = 0
        for row in rows:
            username = row.username
            if not username:
                continue

            # Ensure defaults for None values
            total_upload = int(row.total_upload or 0)
            total_download = int(row.total_download or 0)
            total_duration = int(row.total_duration or 0)
            session_count = int(row.session_count or 0)

            avg_duration = 0
            if session_count > 0:
                avg_duration = int(total_duration / session_count)

            # Check if record exists for this day (Idempotency)
            existing_stmt = select(AnalyticsUserDailyUsage).where(
                AnalyticsUserDailyUsage.username == username,
                AnalyticsUserDailyUsage.usage_date == start_dt,
            )
            existing = (await session.execute(existing_stmt)).scalar_one_or_none()

            if existing:
                # Update existing record (re-aggregation)
                existing.total_upload_bytes = total_upload
                existing.total_download_bytes = total_download
                existing.session_count = session_count
                existing.avg_session_duration_sec = avg_duration
                existing.avg_session_duration_sec = avg_duration
                existing.is_finalized = True
                session.add(existing)
            else:
                # Create new record
                new_record = AnalyticsUserDailyUsage(
                    username=username,
                    usage_date=start_dt,
                    total_upload_bytes=total_upload,
                    total_download_bytes=total_download,
                    session_count=session_count,
                    avg_session_duration_sec=avg_duration,
                    active_hours_count=0,  # Complex calculation, skip for MVP
                    unique_nas_count=0,  # Skip for MVP
                    is_finalized=True,
                )
                session.add(new_record)

            count += 1

        # Commit all changes
        await session.commit()
        logger.info("aggregating_daily_traffic_complete", processed_count=count)
        return count


traffic_aggregation_service = TrafficAggregationService()
