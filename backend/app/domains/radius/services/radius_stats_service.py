
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func
from sqlmodel import distinct, select
from structlog import get_logger

from app.core.cache import cache
from app.domains.radius.models import RadAcct

logger = get_logger("service.radius_stats")


class RadiusStatsService:
    """
    [PERF] Service for RADIUS statistics with Redis caching.
    Separated from router to allow background refreshing and caching.
    """

    async def get_session_stats(self, session: Any) -> dict[str, int]:
        """
        Get session count statistics with caching.
        Cache Key: radius:stats:session_counts
        TTL: 60 seconds
        """
        cache_key = "radius:stats:session_counts"

        # [PERF] Try Cache First
        cached_data = await cache.get(cache_key)
        if cached_data:
            logger.debug("radius.stats.cache_hit")
            return cached_data  # type: ignore

        # [DB] Cache Miss - Query Database
        logger.debug("radius.stats.cache_miss")
        try:
            # Active sessions
            active_stmt = select(func.count()).where(RadAcct.acctstoptime.is_(None))
            active_result = await session.execute(active_stmt)
            active_count = active_result.scalar() or 0

            # Today's sessions
            today_start = datetime.now(UTC).replace(
                hour=0,
                minute=0,
                second=0,
                microsecond=0,
            )

            today_stmt = select(func.count()).where(
                RadAcct.acctstarttime >= today_start,
            )
            today_result = await session.execute(today_stmt)
            today_count = today_result.scalar() or 0

            # Unique users today
            users_stmt = select(func.count(distinct(RadAcct.username))).where(
                RadAcct.acctstarttime >= today_start,
            )
            users_result = await session.execute(users_stmt)
            unique_users = users_result.scalar() or 0

            result_data = {
                "active_sessions": active_count,
                "today_sessions": today_count,
                "unique_users_today": unique_users,
            }

            # [PERF] Set Cache (TTL 60s)
            await cache.set(cache_key, result_data, ttl=60)

            logger.info(
                "radius.stats.computed",
                active=active_count,
                today=today_count,
                unique=unique_users,
            )

            return result_data

        except Exception as e:
            logger.exception("radius.stats.failed", error=str(e))
            # Return zeros on error to prevent UI crash
            return {
                "active_sessions": 0,
                "today_sessions": 0,
                "unique_users_today": 0,
            }


# Singleton
radius_stats_service = RadiusStatsService()
