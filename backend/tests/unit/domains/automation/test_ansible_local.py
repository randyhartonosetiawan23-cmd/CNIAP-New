from unittest.mock import AsyncMock, patch

import pytest
from app.domains.automation.routers import ansible_runner_router


@pytest.fixture
def mock_ansible_service():
    with patch(
        "app.domains.automation.routers.ansible_runner_router.ansible_runner_service"
    ) as mock:
        yield mock


@pytest.mark.asyncio
async def test_playbook_run(mock_ansible_service):
    mock_ansible_service.run_playbook = AsyncMock(
        return_value={"job_id": "abc-123", "status": "running"}
    )

    request = AsyncMock()
    request.playbook = "site.yml"
    request.extra_vars = {"target": "all"}

    result = await ansible_runner_router.run_playbook(
        request=request, current_user=AsyncMock()
    )

    assert result.job_id == "abc-123"
    assert result.status == "running"


@pytest.mark.asyncio
async def test_firmware_upgrade(mock_ansible_service):
    mock_ansible_service.upgrade_firmware = AsyncMock(
        return_value={"job_id": "upg-999", "status": "verifying"}
    )

    request = AsyncMock()
    request.device_name = "switch-01"
    request.firmware_version = "1.2.3"
    request.pre_check = True
    request.post_check = True

    result = await ansible_runner_router.upgrade_firmware(
        request=request, current_user=AsyncMock()
    )

    assert result.job_id == "upg-999"


@pytest.mark.asyncio
async def test_engine_health(mock_ansible_service):
    mock_ansible_service.check_health = AsyncMock(
        return_value={"status": "healthy", "version": "2.14.0"}
    )

    result = await ansible_runner_router.get_runner_status(current_user=AsyncMock())

    assert result["status"] == "healthy"
    assert result["version"] == "2.14.0"


@pytest.mark.asyncio
async def test_playbook_not_found(mock_ansible_service):
    mock_ansible_service.run_playbook = AsyncMock(
        side_effect=FileNotFoundError("Playbook missing")
    )

    request = AsyncMock()
    request.playbook = "ghost.yml"

    from fastapi import HTTPException

    with pytest.raises(HTTPException) as exc:
        await ansible_runner_router.run_playbook(
            request=request, current_user=AsyncMock()
        )

    assert exc.value.status_code == 404
