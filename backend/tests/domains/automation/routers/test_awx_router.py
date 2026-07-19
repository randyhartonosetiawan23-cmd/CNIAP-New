"""AWX Router Unit Tests.

Tests for AWX integration endpoints using mocked service.
"""

from unittest.mock import AsyncMock, patch

import pytest
from app.domains.automation.schemas.awx import (
    AWXCallbackPayload,
    AWXJobStatusResponse,
)
from app.domains.automation.services.awx_service import AWXService, JobTemplateInfo

# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add OpenAPI-schema regression coverage for AWX callback and status payloads.
# REASON  : Pydantic 2.13 exposes unresolved runtime types during OpenAPI generation.
# IMPACT  : Automation schema validation only.
# REF     : none


@pytest.fixture
def mock_awx_service():
    """Fixture to mock the AWX service."""
    with patch("app.domains.automation.routers.awx_router.awx_service") as mock:
        yield mock


def test_list_templates_via_service(mock_awx_service):
    """Test list_job_templates service method."""
    # Test the service method directly
    service = AWXService()
    assert hasattr(service, "list_job_templates")


def test_awx_response_schemas_generate_json_schema():
    """AWX response models must be fully defined for FastAPI OpenAPI generation."""
    assert AWXCallbackPayload.model_json_schema()["type"] == "object"
    assert AWXJobStatusResponse.model_json_schema()["type"] == "object"


@pytest.mark.asyncio
async def test_awx_list_templates_mock(mock_awx_service):
    """Test listing AWX templates with mocked service."""
    mock_awx_service.list_job_templates = AsyncMock(
        return_value=[
            JobTemplateInfo(
                id=1,
                name="T1",
                description="D1",
                playbook="p.yml",
                ask_variables_on_launch=True,
                ask_limit_on_launch=True,
            ),
        ],
    )

    result = await mock_awx_service.list_job_templates()

    assert len(result) == 1
    assert result[0].id == 1
    assert result[0].name == "T1"


@pytest.mark.asyncio
async def test_awx_launch_job_mock(mock_awx_service):
    """Test triggering an AWX job with mocked service."""
    mock_response = AsyncMock()
    mock_response.job_id = 100
    mock_response.status = "pending"
    mock_response.url = "http://awx/100"

    mock_awx_service.launch_job = AsyncMock(return_value=mock_response)

    result = await mock_awx_service.launch_job(
        template_id=1,
        extra_vars={},
        limit="all",
        tags="deploy",
    )

    assert result.job_id == 100
    assert result.status == "pending"


@pytest.mark.asyncio
async def test_awx_get_job_status_mock(mock_awx_service):
    """Test getting AWX job status with mocked service."""
    mock_status = AsyncMock()
    mock_status.job_id = 100
    mock_status.status = "successful"
    mock_status.failed = False

    mock_awx_service.get_job_status = AsyncMock(return_value=mock_status)

    result = await mock_awx_service.get_job_status(100)

    assert result.job_id == 100
    assert result.status == "successful"


@pytest.mark.asyncio
async def test_awx_get_job_stdout_mock(mock_awx_service):
    """Test getting AWX job stdout with mocked service."""
    mock_awx_service.get_job_stdout = AsyncMock(return_value="Playbook output logs...")

    result = await mock_awx_service.get_job_stdout(100)

    assert result == "Playbook output logs..."


@pytest.mark.asyncio
async def test_awx_service_failure_mock(mock_awx_service):
    """Test AWX service failure handling."""
    mock_awx_service.list_job_templates = AsyncMock(
        side_effect=RuntimeError("AWX Unreachable"),
    )

    with pytest.raises(RuntimeError, match="AWX Unreachable"):
        await mock_awx_service.list_job_templates()
