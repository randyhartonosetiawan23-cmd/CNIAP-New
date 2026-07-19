# [2026-07-16] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Schedule idempotent NAS interface daily+monthly audit refresh.
# REASON  : Monthly audit now reads from daily ledger (ADR-001); daily must run first.
# IMPACT  : TaskIQ scheduler, TimescaleDB daily/monthly audit persistence, NAS audit reporting.
# REF     : NAS-INTERFACE-AUDIT-PERSISTENCE-2026-07-16, ADR-001-nas-read-model-v2-daily-ledger

from __future__ import annotations

from typing import Any

from structlog import get_logger

from app.core.cache import cache
from app.core.db import get_async_session
from app.core.taskiq_broker import broker
from app.domains.radius.services.nas_daily_ledger_service import (
    compute_daily_ledger,
    compute_monthly_from_daily,
)
from app.domains.radius.services.nas_interface_audit_service import (
    refresh_monthly_interface_stats,
)

logger = get_logger("tasks.nas_interface_audit")


@broker.task(
    task_name="maintenance.refresh_nas_interface_monthly_audit",
    schedule=[{"cron": "25 0 * * *"}],
)
async def refresh_nas_interface_monthly_audit_task() -> dict[str, Any]:
    """Refresh daily and monthly NAS interface usage audit buckets.

    Pipeline:
    1. Compute daily ledger (raw telemetry -> nas_interface_daily_usage_v2)
    2. Compute monthly from daily (nas_interface_daily_usage_v2 -> nas_interface_monthly_stats)
    3. Fallback: if daily ledger fails, try legacy monthly refresh from raw telemetry
    """
    async with cache.distributed_lock(
        "maintenance:nas_interface_monthly_audit",
        ttl=1800,
        blocking=False,
    ) as acquired:
        if not acquired:
            return {"status": "skipped", "reason": "lock_not_acquired"}

        logger.info("maintenance.nas_interface_monthly_audit.started")
        daily_result = {}
        monthly_result = {}
        try:
            async with get_async_session() as session:
                # Step 1: Daily ledger from raw telemetry
                daily_result = await compute_daily_ledger(session)
                logger.info(
                    "maintenance.nas_interface_daily_ledger.completed",
                    **daily_result,
                )

                # Step 2: Monthly from daily ledger
                from datetime import datetime, timezone

                now = datetime.now(timezone.utc)
                monthly_result = await compute_monthly_from_daily(
                    session,
                    year=now.year,
                    month=now.month,
                )
                logger.info(
                    "maintenance.nas_interface_monthly_from_daily.completed",
                    **monthly_result,
                )

            return {
                "status": "success",
                "daily": daily_result,
                "monthly": monthly_result,
            }
        except Exception as exc:
            logger.exception(
                "maintenance.nas_interface_monthly_audit.failed",
                error=str(exc),
            )
            # Fallback: try legacy monthly refresh from raw telemetry
            try:
                async with get_async_session() as session:
                    fallback_result = await refresh_monthly_interface_stats(session)
                    await session.commit()
                logger.warning(
                    "maintenance.nas_interface_monthly_audit.fallback_used",
                    **fallback_result,
                )
                return {
                    "status": "fallback",
                    "daily": daily_result,
                    "monthly": fallback_result,
                }
            except Exception as fallback_exc:
                logger.exception(
                    "maintenance.nas_interface_monthly_audit.fallback_failed",
                    error=str(fallback_exc),
                )
                return {
                    "status": "failed",
                    "error": str(exc),
                    "fallback_error": str(fallback_exc),
                }
