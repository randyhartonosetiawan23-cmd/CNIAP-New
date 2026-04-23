"""
Academic Policy Enforcement Task.

[AUTOMATION] Hourly cron that auto-activates / deactivates exam-mode
for ExamSchedule entries based on their configured start_time / end_time.

Flow:
  1. Query all ExamSchedules that should be active right now (start <= NOW <= end).
  2. For each:
     a. If is_active is False  → call ExamService.toggle_exam_mode(enable=True)
        (sets Redis key + triggers Mass CoA via RabbitMQ → Go Engine).
     b. If is_active is True but outside the window → disable it.
  3. Log outcome and return summary dict for TaskIQ result backend.

Redis keys set by ExamService:
  site:{location_id}:academic_mode = policy_id   (active exam)
  nas:{ip}:exam_policy              = policy_id   (per-NAS enforcement)
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from structlog import get_logger

from app.core.db import get_async_session
from app.core.taskiq_broker import broker
from app.domains.academic.models.academic import ExamSchedule
from app.domains.academic.services.exam_service import ExamService

logger = get_logger("tasks.academic_policy")


@broker.task(
    task_name="academic.enforce_exam_policy",
    schedule=[
        {
            "cron": "0 * * * *",  # Every hour at :00
            "labels": {
                "description": "Auto-activate/deactivate exam bandwidth policies",
            },
        },
    ],
)
async def enforce_exam_policy_task() -> dict[str, Any]:
    """
    Hourly task: sync ExamSchedule.is_active with current wall-clock time.

    Returns a summary dict with:
      activated   - schedules turned ON this run
      deactivated - schedules turned OFF this run
      errors      - schedules that failed to toggle
    """
    now_utc = datetime.now(UTC)
    logger.info("academic.policy.start", now=now_utc.isoformat())

    summary: dict[str, Any] = {
        "run_at": now_utc.isoformat(),
        "activated": [],
        "deactivated": [],
        "errors": [],
        "skipped": 0,
    }

    try:
        async with get_async_session() as session:
            exam_service = ExamService(session)

            # Fetch ALL exam schedules (paged or all; exam count is typically small)
            all_schedules_result = await session.execute(select(ExamSchedule))
            schedules: list[ExamSchedule] = list(all_schedules_result.scalars().all())

        logger.info("academic.policy.fetched", total=len(schedules))

        for schedule in schedules:
            # Ensure datetimes are timezone-aware for comparison
            start = schedule.start_time
            end = schedule.end_time

            if start.tzinfo is None:
                start = start.replace(tzinfo=UTC)
            if end.tzinfo is None:
                end = end.replace(tzinfo=UTC)

            should_be_active = start <= now_utc <= end

            if should_be_active == schedule.is_active:
                # Already in the correct state — no action needed
                summary["skipped"] += 1
                continue

            action = "activate" if should_be_active else "deactivate"
            logger.info(
                "academic.policy.toggle",
                schedule_id=str(schedule.id),
                name=schedule.name,
                action=action,
                start=start.isoformat(),
                end=end.isoformat(),
            )

            try:
                async with get_async_session() as session:
                    exam_service = ExamService(session)
                    await exam_service.toggle_exam_mode(
                        schedule_id=schedule.id,
                        enable=should_be_active,
                    )

                entry = {
                    "id": str(schedule.id),
                    "name": schedule.name,
                    "locations": [str(loc) for loc in (schedule.location_ids or [])],
                }
                if should_be_active:
                    summary["activated"].append(entry)
                else:
                    summary["deactivated"].append(entry)

            except Exception as exc:
                logger.exception(
                    "academic.policy.toggle_failed",
                    schedule_id=str(schedule.id),
                    action=action,
                    error=str(exc),
                )
                summary["errors"].append(
                    {
                        "id": str(schedule.id),
                        "name": schedule.name,
                        "action": action,
                        "error": str(exc),
                    },
                )

    except Exception as exc:
        logger.exception("academic.policy.fatal_error", error=str(exc))
        summary["fatal_error"] = str(exc)

    logger.info(
        "academic.policy.done",
        activated=len(summary["activated"]),
        deactivated=len(summary["deactivated"]),
        errors=len(summary["errors"]),
        skipped=summary["skipped"],
    )
    return summary
