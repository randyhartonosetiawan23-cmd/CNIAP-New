"""
Metrics Aggregation Scheduled Tasks.

Runs hourly/daily/weekly/monthly aggregation of device metrics.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from structlog import get_logger

from app.db.session import session_scope
from app.domains.observability.services.metrics_aggregation_service import (
    metrics_aggregation_service,
)

logger = get_logger("task.metrics_aggregation")


async def aggregate_hourly_metrics() -> dict:
    """
    Aggregate metrics for the previous hour.

    [SCHEDULE] Run every hour at :05 (e.g., 14:05, 15:05).
    """
    logger.info("task.aggregate_hourly.start")

    try:
        async with session_scope() as session:
            count = await metrics_aggregation_service.aggregate_hourly(session)

        logger.info("task.aggregate_hourly.complete", aggregated=count)
        return {"status": "success", "aggregated": count}

    except Exception as e:
        logger.exception("task.aggregate_hourly.error")
        return {"status": "error", "error": str(e)}


async def aggregate_daily_metrics() -> dict:
    """
    Aggregate metrics for the previous day.

    [SCHEDULE] Run once daily at 00:15.
    """
    logger.info("task.aggregate_daily.start")

    try:
        async with session_scope() as session:
            count = await metrics_aggregation_service.aggregate_daily(session)

        logger.info("task.aggregate_daily.complete", aggregated=count)
        return {"status": "success", "aggregated": count}

    except Exception as e:
        logger.exception("task.aggregate_daily.error")
        return {"status": "error", "error": str(e)}


async def aggregate_weekly_metrics() -> dict:
    """
    Aggregate metrics for the previous week.

    [SCHEDULE] Run once weekly on Monday at 01:00.
    """
    from app.domains.observability.models.monitoring_model import PeriodType

    logger.info("task.aggregate_weekly.start")

    try:
        now = datetime.now(UTC)
        # Get start of last week (Monday)
        days_since_monday = now.weekday()
        last_monday = now.replace(
            hour=0,
            minute=0,
            second=0,
            microsecond=0,
        ) - timedelta(days=days_since_monday + 7)

        async with session_scope() as session:
            # Get all devices with data
            device_ids = await metrics_aggregation_service._get_devices_with_data(
                session,
                last_monday,
            )

            count = 0
            for device_id in device_ids:
                result = await metrics_aggregation_service.aggregate_period(
                    session,
                    device_id,
                    PeriodType.WEEK,
                    last_monday,
                )
                if result:
                    count += 1

            await session.commit()

        logger.info("task.aggregate_weekly.complete", aggregated=count)
        return {"status": "success", "aggregated": count}

    except Exception as e:
        logger.exception("task.aggregate_weekly.error")
        return {"status": "error", "error": str(e)}


async def aggregate_monthly_metrics() -> dict:
    """
    Aggregate metrics for the previous month.

    [SCHEDULE] Run on 1st of each month at 02:00.
    """
    from app.domains.observability.models.monitoring_model import PeriodType

    logger.info("task.aggregate_monthly.start")

    try:
        now = datetime.now(UTC)
        # Get start of last month
        first_of_this_month = now.replace(
            day=1,
            hour=0,
            minute=0,
            second=0,
            microsecond=0,
        )
        last_month_start = (first_of_this_month - timedelta(days=1)).replace(day=1)

        async with session_scope() as session:
            device_ids = await metrics_aggregation_service._get_devices_with_data(
                session,
                last_month_start,
            )

            count = 0
            for device_id in device_ids:
                result = await metrics_aggregation_service.aggregate_period(
                    session,
                    device_id,
                    PeriodType.MONTH,
                    last_month_start,
                )
                if result:
                    count += 1

            await session.commit()

        logger.info("task.aggregate_monthly.complete", aggregated=count)
        return {"status": "success", "aggregated": count}

    except Exception as e:
        logger.exception("task.aggregate_monthly.error")
        return {"status": "error", "error": str(e)}
