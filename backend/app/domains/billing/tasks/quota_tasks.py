from app.core.taskiq_broker import create_task
from app.db.session import AsyncSessionLocal
from app.domains.billing.services.quota_service import quota_service
from structlog import get_logger

logger = get_logger("task.billing")


@create_task(task_name="check_quota_alerts")
async def check_quota_alerts_task() -> None:
    """
    Periodic task to check user quotas and send alerts.
    """
    logger.info("task.quota_alerts.start")
    async with AsyncSessionLocal() as session:
        try:
            count = await quota_service.check_usage_and_alert(
                session,
                threshold_percent=80,
            )
            logger.info("task.quota_alerts.success", alerts_sent=count)
        except Exception as e:
            logger.exception("task.quota_alerts.failed", error=str(e))


@create_task(task_name="reset_monthly_quotas")
async def reset_monthly_quotas_task() -> None:
    """
    Task running on 1st of month to handle billing cycle reset.
    """
    logger.info("task.quota_reset.start")
    async with AsyncSessionLocal() as session:
        try:
            await quota_service.reset_quotas(session, period="monthly")
            logger.info("task.quota_reset.success")
        except Exception as e:
            logger.exception("task.quota_reset.failed", error=str(e))
