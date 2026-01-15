from datetime import datetime
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.automation.services.awx_service import JobLaunchResponse
from app.tasks.automation_tasks import (
    backup_single_device_task,
    scheduled_backup_task,
    scheduled_compliance_task,
)


@pytest.mark.asyncio
async def test_scheduled_backup_task_success():
    """
    Test that scheduled_backup_task calls AWX service correctly.
    """
    mock_result = JobLaunchResponse(
        job_id=123,
        status="pending",
        url="http://awx/jobs/123",
        created_at=datetime.now(),
    )

    with patch(
        "app.tasks.automation_tasks.awx_service.launch_job", new_callable=AsyncMock
    ) as mock_launch:
        mock_launch.return_value = mock_result

        result = await scheduled_backup_task()

        assert result["status"] == "launched"
        assert result["job_id"] == 123
        assert result["method"] == "awx"
        mock_launch.assert_awaited_once()


@pytest.mark.asyncio
async def test_scheduled_compliance_task_success():
    """
    Test that scheduled_compliance_task calls AWX service correctly.
    """
    mock_result = JobLaunchResponse(
        job_id=456,
        status="pending",
        url="http://awx/jobs/456",
        created_at=datetime.now(),
    )

    with patch(
        "app.tasks.automation_tasks.awx_service.launch_job", new_callable=AsyncMock
    ) as mock_launch:
        mock_launch.return_value = mock_result

        result = await scheduled_compliance_task()

        assert result["status"] == "launched"
        assert result["job_id"] == 456
        mock_launch.assert_awaited_once()


@pytest.mark.asyncio
async def test_backup_single_device_task_success(db_session):
    """
    Test manual single device backup task.
    """
    # Mock backup_service.create_manual_backup
    mock_backup_result = MagicMock()
    mock_backup_result.success = True
    mock_backup_result.snapshot_id = "snap-101"
    mock_backup_result.error = None

    with patch(
        "app.tasks.automation_tasks.backup_service.create_manual_backup",
        new_callable=AsyncMock,
    ) as mock_create:
        mock_create.return_value = mock_backup_result

        # We also need to patch get_async_session to return our db_session context manager
        # However, the task uses `async with get_async_session() as session`.
        # Simplest way is to patch the module-level function used in the task.
        with patch("app.tasks.automation_tasks.get_async_session") as mock_get_session:
            # Setup the context manager mock
            mock_ctx = AsyncMock()
            mock_ctx.__aenter__.return_value = db_session
            mock_ctx.__aexit__.return_value = None
            mock_get_session.return_value = mock_ctx

            result = await backup_single_device_task(
                device_id=1, device_name="switch-01", triggered_by="admin"
            )

            assert result["status"] == "success"
            assert result["snapshot_id"] == "snap-101"
            mock_create.assert_awaited_once()
