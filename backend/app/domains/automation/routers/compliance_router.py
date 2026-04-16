"""
Compliance API Router.

REST endpoints for configuration compliance checking.
"""

from typing import TYPE_CHECKING, Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from structlog import get_logger

from app.api.deps import get_current_user
from app.core.db import get_db
from app.domains.automation.services.compliance_service import (
    ComplianceCheckResult,
    ComplianceSummary,
    compliance_service,
)

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

    from app.domains.identity.models.user_model import AdminUser as User

logger = get_logger("router.compliance")

router = APIRouter(prefix="", tags=["Compliance"])


# ==============================================================================
# SCHEMAS
# ==============================================================================


class ComplianceCheckRequest(BaseModel):
    """Request to run compliance check."""

    device_id: int
    device_name: str
    vendor: str  # cisco, juniper, mikrotik
    config_content: str


class DriftCheckRequest(BaseModel):
    """Request to check config drift."""

    device_id: int
    device_name: str
    current_config: str
    golden_config: str


class ComplianceRulesResponse(BaseModel):
    """List of compliance rules."""

    total: int
    rules: list[dict]


# ==============================================================================
# ENDPOINTS
# ==============================================================================


@router.get(
    "/rules",
    response_model=ComplianceRulesResponse,
    summary="Get Compliance Rules",
)
async def get_compliance_rules(
    current_user: Annotated[User, Depends(get_current_user)],
    vendor: str | None = None,
) -> ComplianceRulesResponse:
    """
    Get available compliance rules.

    Filter by vendor if specified.
    """
    if vendor:
        rules = compliance_service.get_rules_for_vendor(vendor)
    else:
        rules = compliance_service.rules

    return ComplianceRulesResponse(
        total=len(rules),
        rules=[r.model_dump() for r in rules],
    )


@router.post(
    "/check",
    response_model=ComplianceCheckResult,
    summary="Run Compliance Check",
)
async def run_compliance_check(
    request: ComplianceCheckRequest,
    session: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> ComplianceCheckResult:
    """
    Run compliance check on device configuration.

    Returns score, violations, and remediation suggestions.
    """
    result = await compliance_service.check_compliance(
        session=session,
        device_id=request.device_id,
        device_name=request.device_name,
        vendor=request.vendor,
        config_content=request.config_content,
    )

    logger.info(
        "compliance.check_requested",
        device_name=request.device_name,
        score=result.score,
        user=current_user.username,
    )

    return result


@router.post(
    "/drift",
    summary="Check Configuration Drift",
)
async def check_config_drift(
    request: DriftCheckRequest,
    session: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """
    Check for configuration drift from golden config.

    Returns added and removed lines.
    """
    return await compliance_service.detect_drift(
        session=session,
        device_id=request.device_id,
        device_name=request.device_name,
        current_config=request.current_config,
        golden_config=request.golden_config,
    )


@router.get(
    "/summary",
    response_model=ComplianceSummary,
    summary="Get Compliance Summary",
)
async def get_compliance_summary(
    session: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> ComplianceSummary:
    """
    Get overall compliance summary.

    Returns device counts, average score, and violation counts.
    """
    # Return empty summary if no compliance checks have been run
    # In production, this would aggregate from stored check results
    return ComplianceSummary(
        total_devices=0,
        compliant_devices=0,
        non_compliant_devices=0,
        average_score=0.0,
        critical_violations=0,
        high_violations=0,
    )


@router.get(
    "/status",
    summary="Get Device Compliance Status (Widget)",
)
async def get_compliance_status(
    session: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """
    Return per-device compliance status for the compliance page.
    Shape: { devices: DeviceCompliance[], summary: ComplianceSummary }

    Currently returns stub data — actual compliance results are stored
    per check run via /compliance/check endpoint.
    """
    summary = ComplianceSummary(
        total_devices=0,
        compliant_devices=0,
        non_compliant_devices=0,
        average_score=0.0,
        critical_violations=0,
        high_violations=0,
    )
    return {"devices": [], "summary": summary.model_dump()}
