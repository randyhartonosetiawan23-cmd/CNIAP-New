from unittest.mock import AsyncMock, patch

import pytest
from app.domains.automation.routers import compliance_router


@pytest.fixture
def mock_compliance_service():
    with patch(
        "app.domains.automation.routers.compliance_router.compliance_service"
    ) as mock:
        yield mock


@pytest.mark.asyncio
async def test_run_audit(mock_compliance_service):
    mock_compliance_service.run_ad_hoc_audit = AsyncMock(
        return_value={"job_id": 55, "status": "running"}
    )

    result = await compliance_router.run_audit(
        request=AsyncMock(), current_user=AsyncMock()
    )

    assert result.job_id == 55


@pytest.mark.asyncio
async def test_get_report(mock_compliance_service):
    mock_compliance_service.get_compliance_report = AsyncMock(
        return_value={"score": 98, "violations": []}
    )

    result = await compliance_router.get_latest_report(current_user=AsyncMock())

    assert result["score"] == 98
    assert result["violations"] == []


@pytest.mark.asyncio
async def test_fix_violation(mock_compliance_service):
    mock_compliance_service.auto_remediate = AsyncMock(return_value={"job_id": 56})

    result = await compliance_router.fix_violation(
        violation_id=1, current_user=AsyncMock()
    )

    assert result["job_id"] == 56
