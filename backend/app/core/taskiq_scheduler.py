"""
TaskIQ Scheduler Module - Periodic Task Scheduling.

This module creates a TaskiqScheduler instance for running periodic tasks.
Imported by: taskiq scheduler app.core.taskiq_scheduler:scheduler

Reference: https://taskiq-python.github.io/
"""

from app.core.config import settings
from app.core.taskiq_broker import broker

# Create scheduler instance only if enabled (respects ENABLE_SCHEDULER flag)
scheduler = None

if settings.ENABLE_SCHEDULER:
    from taskiq import TaskiqScheduler
    from taskiq.schedule_sources import LabelScheduleSource

    scheduler = TaskiqScheduler(
        broker=broker,
        sources=[LabelScheduleSource(broker)],
    )
