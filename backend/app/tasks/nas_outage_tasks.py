"""
NAS Outage Detection Background Task — Phase 1
══════════════════════════════════════════════════════════════════════════════

Periodically polls Redis canonical channels for all monitored NAS devices,
detects state transitions, and manages outage incidents.

Runs on a configurable interval (default: 60 seconds).
Controlled by feature flag NAS_OUTAGE_AUDIT_ENABLED.

[2026-07-03] OpenCode
CHANGE  : Initial Phase 1 NAS Outage background task.
REASON  : Periodic Redis polling for transition detection without modifying Rust engine.
IMPACT  : New background task consuming Redis and DB resources.
REF     : Phase 1 — NAS Outage Audit & SLA
[2026-07-03] Fix: Use SQLModel AsyncSession which provides .exec() method.
CHANGE  : Replaced plain SQLAlchemy AsyncSessionLocal with SQLModel session factory.
REASON  : Outage service uses session.exec() which is a SQLModel extension not available
          on plain SQLAlchemy AsyncSession.
IMPACT  : nas_outage_tasks.py only; no changes to session.py or other tasks.
REF     : nas_outage.detection_cycle_failed 'AsyncSession' object has no attribute 'exec'
"""

# ============================================================
# CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-04] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Restrict outage polling to active monitored NAS registry records and encapsulate detector lifecycle state.
# REASON      : DeviceStatus retains historical projections after decommissioning, which must not drive current incidents.
# RISK        : An incorrect target filter can omit a valid monitored NAS; incorrect lifecycle state can duplicate a polling loop.
# MITIGATION  : Join the authoritative NAS registry, require is_monitored and non-deleted status, and keep task/running state in one runtime object.
# TESTING     : Focused get_monitored_nas_ids and outage service regression tests.
# APPROVAL    : Pending repository review.
# REF         : NAS-OUTAGE-TARGET-SELECTION-2026-09-04
# ============================================================

from __future__ import annotations

import asyncio
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker
from sqlmodel.ext.asyncio.session import AsyncSession as SQLModelAsyncSession

from app.core.config import settings
from app.domains.observability.models.monitoring_model import DeviceStatus
from app.domains.observability.services.nas_outage_service import (
    nas_outage_service,
)
from app.domains.radius.models import Nas

logger = structlog.get_logger(__name__)


# ═══════════════════════════════════════════════════════════════════════════════
# CONFIGURATION
# ═══════════════════════════════════════════════════════════════════════════════

DEFAULT_POLL_INTERVAL_SECONDS: int = 60
DEFAULT_BATCH_SIZE: int = 50  # NAS devices per batch to avoid DB overload


# ═══════════════════════════════════════════════════════════════════════════════
# SESSION FACTORY — SQLModel-aware (provides .exec())
# ═══════════════════════════════════════════════════════════════════════════════


def _get_outage_session_factory() -> async_sessionmaker[SQLModelAsyncSession]:
    """Create a SQLModel-aware async session factory for outage detection.

    Uses the same database URL as AsyncSessionLocal but with SQLModelAsyncSession
    which provides the .exec() method needed by the outage service.
    """
    # Import the engine from db.session to reuse the same connection pool
    from app.db.session import engine

    return async_sessionmaker(
        bind=engine,
        class_=SQLModelAsyncSession,
        expire_on_commit=False,
    )


OutageSessionLocal = _get_outage_session_factory()


# ═══════════════════════════════════════════════════════════════════════════════
# CORE DETECTION LOOP
# ═══════════════════════════════════════════════════════════════════════════════


async def get_monitored_nas_ids(session: SQLModelAsyncSession) -> list[int]:
    """Get active monitored NAS IDs that have a device-status projection."""
    result = await session.exec(
        select(DeviceStatus.nas_id)
        .join(Nas, Nas.id == DeviceStatus.nas_id)
        .where(
            DeviceStatus.nas_id.isnot(None),
            Nas.is_deleted.is_(False),
            Nas.is_monitored.is_(True),
        )
        .distinct(),
    )
    # .scalars().all() returns plain Python values, not Row tuples
    return [int(v) for v in result.scalars().all() if v is not None]


async def run_detection_cycle() -> dict[str, Any]:
    """Run one full detection cycle for all monitored NAS devices.

    Returns a summary dict for logging and metrics.
    """
    start_time = datetime.now(UTC)

    async with OutageSessionLocal() as session:
        nas_ids = await get_monitored_nas_ids(session)
        logger.info(
            "nas_outage.detection_cycle_start",
            nas_count=len(nas_ids),
        )

        if not nas_ids:
            return {
                "status": "skipped",
                "reason": "no_monitored_nas",
                "nas_scanned": 0,
                "duration_seconds": 0,
            }

        # Process in batches
        summary: dict[str, Any] = {
            "status": "completed",
            "nas_scanned": 0,
            "transitions_detected": 0,
            "incidents_opened": 0,
            "incidents_updated": 0,
            "incidents_closed": 0,
            "errors": [],
            "duration_seconds": 0,
        }

        for i in range(0, len(nas_ids), DEFAULT_BATCH_SIZE):
            batch = nas_ids[i : i + DEFAULT_BATCH_SIZE]
            batch_summary = await nas_outage_service.run_detection_cycle(
                batch,
                session,
            )
            for key in (
                "nas_scanned",
                "transitions_detected",
                "incidents_opened",
                "incidents_updated",
                "incidents_closed",
            ):
                summary[key] += batch_summary.get(key, 0)
            summary["errors"].extend(batch_summary.get("errors", []))

        duration = (datetime.now(UTC) - start_time).total_seconds()
        summary["duration_seconds"] = round(duration, 3)

        logger.info(
            "nas_outage.detection_cycle_end",
            **summary,
        )
        return summary


# ═══════════════════════════════════════════════════════════════════════════════
# BACKGROUND TASK LIFECYCLE
# ═══════════════════════════════════════════════════════════════════════════════


@dataclass
class _DetectionRuntime:
    task: asyncio.Task[None] | None = None
    running: bool = False


_detection_runtime = _DetectionRuntime()


async def start_outage_detection() -> None:
    """Start the periodic outage detection background task."""
    if not settings.NAS_OUTAGE_AUDIT_ENABLED:
        logger.info(
            "nas_outage.detection_disabled",
            feature_flag="NAS_OUTAGE_AUDIT_ENABLED",
        )
        return

    if _detection_runtime.running:
        logger.warning("nas_outage.detection_already_running")
        return

    _detection_runtime.running = True
    interval = max(
        30,
        getattr(
            settings,
            "NAS_OUTAGE_POLL_INTERVAL_SECONDS",
            DEFAULT_POLL_INTERVAL_SECONDS,
        ),
    )

    logger.info(
        "nas_outage.detection_starting",
        interval_seconds=interval,
    )

    async def _loop() -> None:
        try:
            while _detection_runtime.running:
                try:
                    await run_detection_cycle()
                except asyncio.CancelledError:
                    raise
                except Exception as exc:
                    logger.exception(
                        "nas_outage.detection_cycle_failed",
                        error=str(exc),
                    )
                await asyncio.sleep(interval)
        except asyncio.CancelledError:
            logger.info("nas_outage.detection_cancelled")
        finally:
            _detection_runtime.running = False

    _detection_runtime.task = asyncio.create_task(_loop())


async def stop_outage_detection() -> None:
    """Stop the periodic outage detection background task."""
    _detection_runtime.running = False
    if _detection_runtime.task is not None:
        _detection_runtime.task.cancel()
        try:
            await _detection_runtime.task
        except asyncio.CancelledError:
            pass
        _detection_runtime.task = None

    logger.info("nas_outage.detection_stopped")


async def run_single_cycle() -> dict[str, Any]:
    """Run a single detection cycle (for manual trigger or testing).

    Does not start the periodic loop.
    """
    return await run_detection_cycle()
