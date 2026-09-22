"""Regression guard for the TaskIQ listener lifecycle fix."""

from importlib.metadata import version

from packaging.version import Version


# [DATE: 2026-09-22] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Require the TaskIQ listener lifecycle fix released in 0.12.5.
# REASON  : TaskIQ 0.12.4 leaves a cancelled broker read unobserved when a
#           child reaches --max-tasks-per-child, producing StopAsyncIteration.
# IMPACT  : Worker child recycling remains enabled without an unhandled task.
# REF     : TASKIQ-RECEIVER-LIFECYCLE-2026-09-22
def test_taskiq_listener_lifecycle_fix_is_installed() -> None:
    """Keep the worker on a TaskIQ release with safe listener shutdown."""
    assert Version(version("taskiq")) >= Version("0.12.5")
