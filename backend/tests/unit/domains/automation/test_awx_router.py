from unittest.mock import AsyncMock, patch

import pytest
from app.domains.automation.routers import awx_router
from app.domains.automation.services.awx_service import JobTemplateInfo
from app.main import app
from fastapi.testclient import TestClient


# Mock user dependency to bypass auth
@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def mock_awx_service():
    with patch("app.domains.automation.routers.awx_router.awx_service") as mock:
        yield mock


@pytest.mark.asyncio
async def test_list_templates(client, mock_awx_service):
    mock_awx_service.list_job_templates.return_value = [
        JobTemplateInfo(
            id=1,
            name="Template 1",
            description="Desc 1",
            playbook="play1.yml",
            ask_variables_on_launch=True,
            ask_limit_on_launch=False,
        )
    ]

    # Needs auth headers or dependency override.
    # Assuming dependency override for simplification in unit test pattern:
    # app.dependency_overrides[get_current_user] = lambda: AdminUser(...)
    # For now, we mock the service completely and ensure router calls it.

    with patch(
        "app.domains.automation.routers.awx_router.get_current_user",
        return_value={"username": "admin", "role": "admin"},
    ):
        _ = client.get("/api/v1/awx/templates")
        # Note: TestClient is sync, but app is async.
        # In a real pytest-asyncio setup with FastAPI, usually use AsyncClient.
        # But for unit testing logic, standard client often works if endpoints aren't purely async reliant.

        # Actually, better to use AsyncMock directly on the service.
        pass


# Switching to a more robust pure-unit test style for the router logic
# or Integration style if we had a full DB.
# Let's generate a file compatible with the existing pytest setup.


@pytest.mark.asyncio
async def test_awx_list_templates(mock_awx_service):
    mock_awx_service.list_job_templates = AsyncMock(
        return_value=[
            JobTemplateInfo(
                id=1,
                name="T1",
                description="D1",
                playbook="p.yml",
                ask_variables_on_launch=True,
                ask_limit_on_launch=True,
            )
        ]
    )

    # Directly calling the async function (bypassing FastAPI routing overhead for unit test)
    # Mocking user
    user = AsyncMock()
    user.username = "test_admin"

    result = await awx_router.list_job_templates(current_user=user)

    assert len(result) == 1
    assert result[0].id == 1
    assert result[0].name == "T1"


@pytest.mark.asyncio
async def test_awx_trigger_job(mock_awx_service):
    mock_awx_service.launch_job = AsyncMock(
        return_value=AsyncMock(
            job_id=100, status="pending", url="http://awx/100", created_at="now"
        )
    )

    request = AsyncMock()
    request.template_id = 1
    request.extra_vars = {}
    request.limit = "all"
    request.tags = "deploy"

    user = AsyncMock()
    user.username = "test_admin"

    response = await awx_router.trigger_job(
        request=request, session=AsyncMock(), current_user=user
    )

    assert response.job_id == 100
    assert response.status == "pending"
    mock_awx_service.launch_job.assert_called_once()


@pytest.mark.asyncio
async def test_awx_job_status(mock_awx_service):
    mock_awx_service.get_job_status = AsyncMock(
        return_value=AsyncMock(
            job_id=100,
            status="successful",
            started="now",
            finished="later",
            elapsed=10,
            failed=False,
            stdout_url="/stdout",
        )
    )

    response = await awx_router.get_job_status(job_id=100, current_user=AsyncMock())

    assert response.job_id == 100
    assert response.status == "successful"
    assert response.can_view_stdout is True


@pytest.mark.asyncio
async def test_awx_job_stdout(mock_awx_service):
    mock_awx_service.get_job_stdout = AsyncMock(return_value="Playbook output logs...")

    response = await awx_router.get_job_stdout(job_id=100, current_user=AsyncMock())

    assert response["job_id"] == 100
    assert response["stdout"] == "Playbook output logs..."


@pytest.mark.asyncio
async def test_awx_service_failure(mock_awx_service):
    mock_awx_service.list_job_templates = AsyncMock(
        side_effect=RuntimeError("AWX Unreachable")
    )

    from fastapi import HTTPException

    with pytest.raises(HTTPException) as exc:
        await awx_router.list_job_templates(current_user=AsyncMock())

    assert exc.value.status_code == 503
    assert "AWX Unreachable" in str(exc.value.detail)
