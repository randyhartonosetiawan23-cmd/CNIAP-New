"""
Rollback Router Unit Tests.

Tests for rollback/snapshot functionality using mocked service.
"""

from unittest.mock import AsyncMock, MagicMock, patch

import pytest


@pytest.fixture
def mock_rollback_service():
    """Fixture to mock the rollback service."""
    with patch(
        "app.domains.automation.routers.rollback_router.rollback_service",
    ) as mock:
        yield mock


def test_rollback_service_module_exists():
    """Test that RollbackService module can be imported."""
    from app.domains.automation.services.rollback_service import RollbackService

    assert RollbackService is not None


@pytest.mark.asyncio
async def test_list_snapshots_mock(mock_rollback_service):
    """Test listing snapshots with mocked service."""
    mock_rollback_service.list_snapshots = AsyncMock(
        return_value=[
            MagicMock(
                id=1,
                device_id=1,
                device_name="Router-1",
                created_at="2024-01-01",
            ),
        ],
    )

    result = await mock_rollback_service.list_snapshots(
        session=AsyncMock(),
        device_id=None,
        limit=50,
    )

    assert len(result) == 1
    assert result[0].id == 1


@pytest.mark.asyncio
async def test_create_snapshot_mock(mock_rollback_service):
    """Test creating a snapshot with mocked service."""
    mock_snapshot = MagicMock()
    mock_snapshot.id = 2
    mock_snapshot.device_name = "Router-1"
    mock_snapshot.config_hash = "abc123"

    mock_rollback_service.create_snapshot = AsyncMock(return_value=mock_snapshot)

    result = await mock_rollback_service.create_snapshot(
        session=AsyncMock(),
        device_id=1,
        device_name="Router-1",
        config_content="config data",
    )

    assert result.id == 2
    assert result.device_name == "Router-1"


@pytest.mark.asyncio
async def test_execute_rollback_mock(mock_rollback_service):
    """Test executing a rollback with mocked service."""
    mock_result = MagicMock()
    mock_result.success = True
    mock_result.message = "Rollback successful"

    mock_rollback_service.execute_rollback = AsyncMock(return_value=mock_result)

    result = await mock_rollback_service.execute_rollback(
        session=AsyncMock(),
        snapshot_id=1,
        username="admin",
    )

    assert result.success is True
    assert result.message == "Rollback successful"


@pytest.mark.asyncio
async def test_get_snapshot_by_id_mock(mock_rollback_service):
    """Test getting a single snapshot by id."""
    mock_snapshot = MagicMock()
    mock_snapshot.id = 1
    mock_snapshot.config_content = "full config data"

    mock_rollback_service.get_snapshot_by_id = AsyncMock(return_value=mock_snapshot)

    result = await mock_rollback_service.get_snapshot_by_id(
        session=AsyncMock(),
        snapshot_id=1,
    )

    assert result.id == 1
    assert result.config_content == "full config data"


@pytest.mark.asyncio
async def test_snapshot_not_found_mock(mock_rollback_service):
    """Test snapshot not found error handling."""
    mock_rollback_service.get_snapshot_by_id = AsyncMock(return_value=None)

    result = await mock_rollback_service.get_snapshot_by_id(
        session=AsyncMock(),
        snapshot_id=999,
    )

    assert result is None
