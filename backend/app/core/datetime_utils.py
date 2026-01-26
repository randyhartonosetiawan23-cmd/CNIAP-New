from datetime import UTC, datetime


def utcnow() -> datetime:
    """
    Consolidated UTC now provider.
    Ensures all timestamps are timezone-aware and consistent.
    """
    return datetime.now(UTC)
