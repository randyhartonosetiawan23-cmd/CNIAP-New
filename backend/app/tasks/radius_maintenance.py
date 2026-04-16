from __future__ import annotations

from datetime import UTC, datetime, timedelta

from sqlmodel import select
from structlog import get_logger

from app.core.config import settings
from app.core.db import get_async_session
from app.core.taskiq_broker import broker
from app.domains.radius.models.radius_models import RadAcct

logger = get_logger("tasks.radius_maintenance")


@broker.task(
    task_name="radius.cleanup_ghost_sessions",
    schedule=[
        {
            "cron": "0 * * * *",  # Every hour
            "labels": {"description": "Cleanup Stale Radius Sessions"},
        },
    ],
)
async def cleanup_ghost_sessions_task() -> dict[str, int]:
    """
    [MAINTENANCE] Clean up 'Ghost Sessions' (Stale Accounting Records).

    Ghost sessions occur when a NAS reboots without sending Accounting-Stop.
    These prevent users from logging in if Max-Simultaneous-Use is set.

    Logic:
    - Close sessions older than 24h that have no Stop time.
    - Close sessions with no updates > 2h (if Acct-Interim-Update supported).
    """
    logger.info("radius.cleanup.start")
    stats = {"closed_stale": 0, "closed_orphaned": 0}

    cutoff_stale = datetime.now(UTC) - timedelta(hours=24)
    cutoff_orphaned = datetime.now(UTC) - timedelta(hours=2)

    async with get_async_session() as session:
        # 1. Close sessions older than 24h (Hard Limit)
        query = select(RadAcct).where(
            RadAcct.acctstoptime.is_(None),
            RadAcct.acctstarttime < cutoff_stale,
        )
        stale_sessions = (await session.execute(query)).scalars().all()

        for s in stale_sessions:
            s.acctstoptime = datetime.now(UTC)
            s.acctterminatecause = "Admin-Reset (Stale > 24h)"
            session.add(s)
            stats["closed_stale"] += 1

        # 2. Close sessions with no recent update (If Accounting Interim is enabled)
        if settings.RADIUS_ACCOUNTING_ENABLED:
            # Logic: If last update was > 2h ago, assume dead
            # We use acctupdatetime if available, else starttime
            # Note: This requires RadAcct schema to support updates, standard Freeradius does

            # Query for sessions where (acctupdatetime < cutoff_orphaned OR
            # (acctupdatetime IS NULL AND acctstarttime < cutoff_orphaned))
            # AND acctstoptime IS NULL
            query_orphaned = select(RadAcct).where(
                RadAcct.acctstoptime.is_(None),
                (
                    (RadAcct.acctupdatetime.is_not(None))
                    & (RadAcct.acctupdatetime < cutoff_orphaned)
                )
                | (
                    (RadAcct.acctupdatetime.is_(None))
                    & (RadAcct.acctstarttime < cutoff_orphaned)
                ),
            )
            orphaned_sessions = (await session.execute(query_orphaned)).scalars().all()

            for s in orphaned_sessions:
                s.acctstoptime = datetime.now(UTC)
                s.acctterminatecause = "Admin-Reset (Stale Interim > 2h)"
                session.add(s)
                stats["closed_orphaned"] += 1

        await session.commit()

    logger.info("radius.cleanup.completed", **stats)
    return stats
