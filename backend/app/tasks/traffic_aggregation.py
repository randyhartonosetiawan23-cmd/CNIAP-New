"""
Traffic Aggregation Task.

[AUDIT] Automates the daily summarization of user traffic.
This ensures high-resolution logs (RadAcct) can be pruned while keeping
daily summaries (AnalyticsUserDailyUsage) permanently for audit.
"""

from datetime import UTC, datetime, timedelta

from structlog import get_logger

from app.core.taskiq_broker import broker
from app.db.session import session_scope
from app.domains.analytics.services.traffic_aggregation_service import (
    traffic_aggregation_service,
)

logger = get_logger("tasks.traffic_aggregation")


@broker.task(schedule=[{"cron": "0 1 * * *"}])  # Runs daily at 01:00 UTC
async def task_aggregate_daily_traffic() -> dict:
    """
    [AUDIT] Aggregate yesterday's user traffic into daily summaries.

    Use Case:
    - Long-term storage of user activity (Weekly/Monthly/Yearly reports).
    - Compliance audit (Usage history preservation).
    - Performance (Dashboards query this table instead of raw logs).
    """
    logger.info("task_aggregate_daily_traffic.start")

    # Target is yesterday (full 24h window)
    yesterday = (datetime.now(UTC) - timedelta(days=1)).date()

    try:
        async with session_scope() as session:
            count = await traffic_aggregation_service.aggregate_daily(
                session,
                yesterday,
            )

        logger.info(
            "task_aggregate_daily_traffic.success",
            processed_users=count,
            target_date=str(yesterday),
        )
        return {
            "status": "success",
            "processed": count,
            "date": str(yesterday),
            "message": "Daily traffic aggregated successfully",
        }

    except Exception as e:
        logger.exception("task_aggregate_daily_traffic.failed", error=str(e))
        return {
            "status": "error",
            "error": str(e),
            "date": str(yesterday),
        }
