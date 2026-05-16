from datetime import UTC, datetime


def utcnow() -> datetime:
    """Helper timestamp UTC timezone-aware."""
    return datetime.now(UTC)
