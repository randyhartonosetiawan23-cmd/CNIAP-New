import traceback
from typing import Any

from taskiq import TaskiqMessage, TaskiqMiddleware, TaskiqResult
from structlog import get_logger

from app.db.session import AsyncSessionLocal
from app.domains.system.models.taskiq_models import TaskDeadLetter

logger = get_logger("app.taskiq.middleware")

class PersistentDLQMiddleware(TaskiqMiddleware):
    """
    [STABILITY] TaskIQ Middleware for persistent Dead Letter Queue.
    
    Captures task failures and persists them to PostgreSQL for auditing
    and manual remediation.
    """

    async def on_error(
        self,
        message: TaskiqMessage,
        result: TaskiqResult,
        exception: Exception,
    ) -> None:
        """
        Handle task failure by logging it to the database.
        
        Args:
            message: The task message.
            result: The task result (contains execution info).
            exception: The raised exception.
        """
        # Only persist if it's NOT a retry (last attempt failed)
        # Note: In TaskIQ, if retries are enabled, on_error is called for EACH failure.
        # We can detect if it's the last retry by comparing labels if we want,
        # but for auditing, we might want to log ALL failures or just the "Dead" ones.
        # Here we log all to ensure "Zero-Gap" observability.
        
        logger.error(
            "taskiq.task_failed",
            task_id=message.task_id,
            task_name=message.task_name,
            error=str(exception),
        )

        try:
            async with AsyncSessionLocal() as session:
                dlq_entry = TaskDeadLetter(
                    task_id=message.task_id,
                    task_name=message.task_name,
                    args=message.args,
                    kwargs=message.kwargs,
                    exception=str(exception),
                    traceback=traceback.format_exc(),
                    retries_exhausted=True, # Simplified for now
                )
                session.add(dlq_entry)
                await session.commit()
                
                logger.info(
                    "taskiq.dlq.persisted",
                    task_id=message.task_id,
                    db_id=dlq_entry.id,
                )
        except Exception as db_err:
            logger.error(
                "taskiq.dlq.persistence_failed",
                task_id=message.task_id,
                error=str(db_err),
            )
