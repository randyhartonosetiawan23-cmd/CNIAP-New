"""Traffic Aggregation Scheduled Tasks.

Aggregates RADIUS accounting data into summary tables for analytics.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from structlog import get_logger

from app.core.db import get_async_session
from app.core.taskiq_broker import broker
from app.domains.analytics.services.aggregation_service import aggregation_service

logger = get_logger("tasks.traffic_aggregation")


@broker.task(
    task_name="analytics.aggregate_daily_traffic",
    schedule=[
        {
            "cron": "15 0 * * *",  # Once daily at 00:15
            "labels": {"description": "Daily Traffic Aggregation"},
        },
    ],
)
async def task_aggregate_daily_traffic() -> dict:
    """[ANALYTICS] Aggregate traffic for the previous day."""
    logger.info("task.traffic_aggregation.daily.start")

    try:
        # Calculate for yesterday
        yesterday = datetime.now(UTC) - timedelta(days=1)
        
        async with get_async_session() as session:
            summary = await aggregation_service.get_daily_summary(session, target_date=yesterday)
            # In a real scenario, we might save this to an AnalyticsDailyUsage table.
            # For now, we just return the summary.
            
        logger.info("task.traffic_aggregation.daily.complete", date=summary["date"])
        return {"status": "success", "summary": summary}

    except Exception as e:
        logger.exception("task.traffic_aggregation.daily.error")
        return {"status": "error", "error": str(e)}
