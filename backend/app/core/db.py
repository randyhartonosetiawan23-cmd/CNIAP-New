"""
Database dependency proxy module.

This module provides a consistent import path for database session dependencies
used across the application. It re-exports utilities from app.db.session.

[BACKWARD COMPAT] This module maintains compatibility with code using:
    from app.core.db import get_db
    from app.core.db import get_async_session
"""

from __future__ import annotations

from app.db.session import (
    AsyncSessionLocal,
    get_session,
    session_scope,
)

# Alias for FastAPI Depends() usage
# Example: session: AsyncSession = Depends(get_db)
get_db = get_session

# Alias for background task/worker context manager usage
# Example: async with get_async_session() as session: ...
get_async_session = session_scope

# Alias for backward compatibility (some services expect async_session_maker)
async_session_maker = AsyncSessionLocal
async_session_factory = AsyncSessionLocal

__all__ = [
    "AsyncSessionLocal",
    "async_session_factory",
    "async_session_maker",
    "get_async_session",
    "get_db",
]
