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
    """[MAINTENANCE] Clean up 'Ghost Sessions' (Stale Accounting Records).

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


# [2026-05-19] randyhartonosetiawan23@mhs.politala.ac.id
# CHANGE  : Implemented cleanup_expired_guests_task scheduled Taskiq background worker.
# REASON  : User requirement to automatically purge expired auto-created guest accounts.
# IMPACT  : RADIUS guest database cleanup scheduler.
# REF     : none
@broker.task(
    task_name="radius.cleanup_expired_guests",
    schedule=[
        {
            "cron": "0 2 * * *",  # Everyday at 02:00 AM
            "labels": {"description": "Cleanup Expired Guest Accounts"},
        },
    ],
)
async def cleanup_expired_guests_task() -> dict[str, int]:
    """[MAINTENANCE] Automatically purge expired guest accounts.

    Checks the portal config for guest retention settings, finding and deleting
    guest accounts older than the retention threshold with no active sessions.
    """
    logger.info("radius.guest_cleanup.start")
    stats = {"deleted_guests": 0}

    try:
        from app.domains.hotspot.router import _load_portal_config

        portal_config = await _load_portal_config()
    except Exception as ce:
        logger.warning("radius.guest_cleanup.load_config_failed", error=str(ce))
        return stats

    if not portal_config.enable_guest_cleanup:
        logger.info("radius.guest_cleanup.disabled")
        return stats

    retention_days = portal_config.guest_retention_days
    cutoff = datetime.now(UTC) - timedelta(days=retention_days)

    from sqlalchemy import func

    from app.domains.radius.models.radius_models import RadAcct, RadCheck
    from app.domains.radius.services.radius_service import RadiusService

    radius_service = RadiusService()

    async with get_async_session() as session:
        # Active sessions check (usernames currently online)
        active_users_stmt = select(RadAcct.username).where(
            RadAcct.acctstoptime.is_(None),
        )
        active_users = (await session.execute(active_users_stmt)).scalars().all()
        active_users_set = set(active_users)

        # Subquery for latest session stop time per guest username
        latest_session_stmt = (
            select(RadAcct.username, func.max(RadAcct.acctstoptime).label("last_seen"))
            .where(RadAcct.username.like("guest_%"))
            .group_by(RadAcct.username)
        )
        latest_sessions = (await session.execute(latest_session_stmt)).all()
        last_seen_map = {row.username: row.last_seen for row in latest_sessions}

        # Query all guest usernames from RadCheck
        guest_checks_stmt = select(RadCheck.username, RadCheck.created_at).where(
            RadCheck.username.like("guest_%"),
        )
        guest_checks = (await session.execute(guest_checks_stmt)).all()

        to_delete = []
        for username, created_at in guest_checks:
            if username in active_users_set:
                continue

            last_seen = last_seen_map.get(username)
            if last_seen is not None:
                # Has session logs, check if last session is older than cutoff
                last_seen_dt = last_seen
                if last_seen_dt.tzinfo is None:
                    last_seen_dt = last_seen_dt.replace(tzinfo=UTC)
                if last_seen_dt < cutoff:
                    to_delete.append(username)
            else:
                # No session logs, check creation date
                created_at_dt = created_at
                if created_at_dt.tzinfo is None:
                    created_at_dt = created_at_dt.replace(tzinfo=UTC)
                if created_at_dt < cutoff:
                    to_delete.append(username)

        # Purge candidate guests
        for username in to_delete:
            try:
                await radius_service.delete_user(session, username)
                stats["deleted_guests"] += 1
            except Exception:
                logger.exception(
                    "radius.guest_cleanup.delete_failed",
                    username=username,
                )

        await session.commit()

    logger.info("radius.guest_cleanup.completed", **stats)
    return stats


# [2026-06-29] Codex
# CHANGE  : Added periodic NAS session count reconcile task.
# REASON  : Redis radius channel counts drift from radacct over time due to
#           race conditions in HINCRBY/HINCRBY Lua clamp-decrement, and zero-
#           session NAS entries are never seeded. This task periodically syncs
#           active_sessions from radacct to Redis, keeping the NAS summary
#           accurate even when radius accounting events are delayed or lost.
# IMPACT  : NAS Active Sessions card accuracy, Redis/DB consistency.
# REF     : NAS-SESSION-COUNT-GAP
@broker.task(
    task_name="radius.reconcile_nas_session_counts",
    schedule=[
        {
            "cron": settings.NAS_SESSION_RECONCILE_INTERVAL_CRON,
            "labels": {"description": "Periodic NAS Session Count Reconcile"},
        },
    ],
)
async def reconcile_nas_session_counts_task() -> dict[str, int]:
    """[RECONCILE] Periodically sync NAS session counts from radacct to Redis.

    Delegates to NasService.reconcile_nas_session_counts() which aggregates
    open radacct rows per NAS IP and writes the canonical count to the Redis
    radius channel (cniap:nas:<id>:radius) using the session_count_observed_at
    field. This keeps session counts accurate even when radius accounting events
    are missed or delayed.
    """
    logger.info("nas.reconcile_sessions.task.start")
    # Lazy import to avoid circular dependency at module level
    from app.domains.radius.models.radius_models import Nas
    from app.domains.radius.services.nas_service import NasService

    service = NasService(Nas)
    async with get_async_session() as session:
        result = await service.reconcile_nas_session_counts(session)
    logger.info("nas.reconcile_sessions.task.complete", **result)
    return result
