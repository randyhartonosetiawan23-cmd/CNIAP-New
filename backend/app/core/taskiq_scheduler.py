"""
TaskIQ Scheduler Module - Periodic Task Scheduling.

This module creates a TaskiqScheduler instance for running periodic tasks.
Imported by: taskiq scheduler app.core.taskiq_scheduler:scheduler

Reference: https://taskiq-python.github.io/
"""

from taskiq import TaskiqScheduler
from taskiq.schedule_sources import LabelScheduleSource

from app.core.taskiq_broker import broker

# Create scheduler instance (required by taskiq CLI)
scheduler = TaskiqScheduler(
    broker=broker,
    sources=[LabelScheduleSource(broker)],
)
