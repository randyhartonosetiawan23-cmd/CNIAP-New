"""
Privacy Cleanup Task - PII Retention Enforcement.

[GDPR/UU PDP] Automatically anonymizes or deletes PII data
older than the configured retention period.

Schedule: Daily at 02:00 AM (configurable via TaskIQ)
"""

from datetime import UTC, datetime, timedelta

import structlog
from sqlmodel import select

from app.core.config import settings
from app.core.taskiq_broker import broker
from app.db.session import async_session_factory
from app.domains.analytics.models.analytics_model import UserSessionEvent

logger = structlog.get_logger("tasks.privacy_cleanup")


@broker.task(schedule=[{"cron": "0 2 * * *"}])  # Daily at 02:00 AM
async def cleanup_expired_pii() -> dict[str, int]:
    """
    [PRIVACY] Main cleanup task for PII retention enforcement.

    Process:
    1. Find records older than PII_RETENTION_DAYS
    2. Either anonymize() or delete based on PII_ANONYMIZE_AFTER_RETENTION
    3. Log summary for audit trail

    Returns:
        Summary dict with counts of processed records
    """
    if not settings.PII_RETENTION_ENABLED:
        logger.info("pii_cleanup.skipped", reason="PII retention disabled")
        return {"status": "skipped", "processed": 0}

    retention_days = settings.PII_RETENTION_DAYS
    cutoff_date = datetime.now(UTC) - timedelta(days=retention_days)
    anonymize = settings.PII_ANONYMIZE_AFTER_RETENTION

    logger.info(
        "pii_cleanup.started",
        retention_days=retention_days,
        cutoff_date=cutoff_date.isoformat(),
        action="anonymize" if anonymize else "delete",
    )

    processed = 0
    deleted = 0
    anonymized = 0

    async with async_session_factory() as session:
        # Find expired, non-anonymized records
        stmt = select(UserSessionEvent).where(
            UserSessionEvent.timestamp < cutoff_date,
            UserSessionEvent.is_anonymized.is_(False),
        )

        result = await session.execute(stmt)
        expired_records = result.scalars().all()

        for record in expired_records:
            if anonymize:
                # Use the model's built-in anonymize method
                record.anonymize(secret_key=settings.SECRET_KEY.get_secret_value())
                session.add(record)
                anonymized += 1
            else:
                # Hard delete
                await session.delete(record)
                deleted += 1

            processed += 1

            # Commit in batches of 500 to avoid memory issues
            if processed % 500 == 0:
                await session.commit()
                logger.debug("pii_cleanup.batch_committed", processed=processed)

        # Final commit
        await session.commit()

    summary = {
        "status": "completed",
        "processed": processed,
        "anonymized": anonymized,
        "deleted": deleted,
        "retention_days": retention_days,
    }

    logger.info("pii_cleanup.completed", **summary)
    return summary


@broker.task
async def manual_anonymize_user(username: str) -> dict[str, int]:
    """
    [GDPR] Manual anonymization request for specific user.

    Use case: User requests data deletion/anonymization (Right to Erasure).

    Args:
        username: The username to anonymize across all records

    Returns:
        Summary of anonymized records
    """
    logger.info("pii_cleanup.manual_request", username=username)

    async with async_session_factory() as session:
        stmt = select(UserSessionEvent).where(
            UserSessionEvent.username == username,
            UserSessionEvent.is_anonymized.is_(False),
        )

        result = await session.execute(stmt)
        records = result.scalars().all()

        for record in records:
            record.anonymize(secret_key=settings.SECRET_KEY.get_secret_value())
            session.add(record)

        await session.commit()

    summary = {"username": username, "anonymized_records": len(records)}
    logger.info("pii_cleanup.manual_completed", **summary)
    return summary
