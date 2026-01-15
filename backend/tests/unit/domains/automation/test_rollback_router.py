from unittest.mock import AsyncMock, patch

import pytest
from app.domains.automation.routers import rollback_router


@pytest.fixture
def mock_rollback_service():
    with patch(
        "app.domains.automation.routers.rollback_router.rollback_service"
    ) as mock:
        yield mock


@pytest.mark.asyncio
async def test_list_snapshots(mock_rollback_service):
    mock_rollback_service.list_snapshots = AsyncMock(
        return_value=[{"id": 1, "name": "Backup-1"}]
    )

    result = await rollback_router.list_snapshots(current_user=AsyncMock())

    assert len(result) == 1
    assert result[0]["name"] == "Backup-1"


@pytest.mark.asyncio
async def test_create_snapshot(mock_rollback_service):
    mock_rollback_service.create_snapshot = AsyncMock(
        return_value={"id": 2, "name": "Manual-1"}
    )

    request = AsyncMock()
    request.name = "Manual-1"
    request.device_ids = [1, 2]

    result = await rollback_router.create_snapshot(
        request=request, current_user=AsyncMock()
    )

    assert result["id"] == 2


@pytest.mark.asyncio
async def test_restore_snapshot(mock_rollback_service):
    mock_rollback_service.restore_snapshot = AsyncMock(
        return_value={"job_id": 123, "status": "running"}
    )

    result = await rollback_router.restore_snapshot(
        snapshot_id=1, current_user=AsyncMock()
    )

    assert result["job_id"] == 123
    mock_rollback_service.restore_snapshot.assert_called_with(1)


@pytest.mark.asyncio
async def test_snapshot_not_found(mock_rollback_service):
    mock_rollback_service.restore_snapshot = AsyncMock(
        side_effect=LookupError("Snapshot not found")
    )

    from fastapi import HTTPException

    with pytest.raises(HTTPException) as exc:
        await rollback_router.restore_snapshot(
            snapshot_id=999, current_user=AsyncMock()
        )

    assert exc.value.status_code == 404
