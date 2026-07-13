"""Override auth_async_client to avoid heavy DB setup for mock-only router tests.

All tests in this directory already mock the service layer. They don't need a real DB
session, superuser creation, or schema initialization. This conftest provides a
lightweight mock-only client fixture that replaces the root conftest's auth_async_client.
"""

from unittest.mock import AsyncMock, MagicMock

import pytest
from app.api.deps import get_current_user, get_session
from app.domains.identity.models.user_model import AdminRole, AdminUser
from app.main import app
from httpx import ASGITransport, AsyncClient


def _make_mock_session():
    """Create a mock session with proper execute().scalars().first/all() chain."""
    session = AsyncMock()

    # Configure execute() to return a result that supports:
    # - await session.execute(stmt) -> result
    # - result.scalars().first() / .all()
    # - result.one() / .scalar_one_or_none()
    mock_result = MagicMock()
    mock_scalars = MagicMock()
    mock_scalars.first.return_value = None
    mock_scalars.all.return_value = []
    mock_scalars.__iter__ = MagicMock(return_value=iter([]))
    mock_result.scalars.return_value = mock_scalars
    mock_result.one.return_value = None
    mock_result.scalar_one_or_none.return_value = None
    mock_result.scalar.return_value = None

    # Make execute() return the mock result (supports both sync and async patterns)
    mock_execute = AsyncMock(return_value=mock_result)
    mock_execute.return_value = mock_result
    session.execute = mock_execute

    # Ensure other common session methods work
    session.get = AsyncMock(return_value=None)
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.rollback = AsyncMock()
    session.refresh = AsyncMock()
    session.merge = AsyncMock()

    return session


@pytest.fixture
async def auth_async_client():
    """Mock-only async client â€” no DB, no schema init, no superuser creation."""

    async def _mock_session():
        yield _make_mock_session()

    mock_user = AdminUser(
        id=None,
        public_id=MagicMock(),
        username="mock_admin",
        email="mock@test.local",
        hashed_password="hashed",
        is_superuser=True,
        admin_role=AdminRole.SUPER_ADMIN,
        is_active=True,
        role_id=None,
    )

    app.dependency_overrides[get_session] = _mock_session
    app.dependency_overrides[get_current_user] = lambda: mock_user

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client

    app.dependency_overrides.clear()
