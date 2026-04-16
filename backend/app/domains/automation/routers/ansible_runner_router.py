"""
Ansible Runner Router - Local Playbook Execution API.

Provides REST endpoints for triggering Ansible playbooks locally,
without requiring AWX. Falls back gracefully if ansible-runner
is not installed.

This router complements the AWX router - use AWX for production
with full UI, use this for lightweight/dev environments.
"""

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from structlog import get_logger

from app.api import deps
from app.domains.automation.services.ansible_runner_service import (
    AnsibleJobResult,
    ansible_runner_service,
)
from app.domains.identity.models.auth_types_model import Permission

logger = get_logger("router.ansible_runner")

router = APIRouter(prefix="/ansible-local", tags=["ansible-local"])


# Request/Response Models
class PlaybookRunRequest(BaseModel):
    """Request to run a playbook."""

    playbook: str = Field(..., description="Playbook filename", max_length=100)
    extra_vars: dict[str, Any] | None = Field(
        default=None,
        description="Extra variables",
    )
    limit: str | None = Field(
        default=None,
        description="Limit hosts pattern",
        max_length=100,
    )
    tags: list[str] | None = Field(default=None, description="Tags to run")
    check_mode: bool = Field(default=False, description="Dry run mode")


class BackupRequest(BaseModel):
    """Request for config backup."""

    device_pattern: str | None = Field(default=None, max_length=100)
    backup_type: str = Field(default="running", pattern="^(running|startup)$")


class UpgradeRequest(BaseModel):
    """Request for firmware upgrade."""

    device_name: str = Field(..., max_length=100)
    firmware_version: str = Field(..., max_length=50)
    pre_check: bool = Field(default=True)
    post_check: bool = Field(default=True)


class ComplianceRequest(BaseModel):
    """Request for compliance audit."""

    vendor: str | None = Field(default=None, max_length=50)
    generate_report: bool = Field(default=True)


class JobResponse(BaseModel):
    """Response from job execution."""

    job_id: str
    status: str
    message: str
    data: dict[str, Any] | None = None


def _result_to_response(result: AnsibleJobResult, action: str) -> JobResponse:
    """Convert AnsibleJobResult to API response."""
    return JobResponse(
        job_id=result.job_id,
        status=result.status,
        message=f"{action} {'completed' if result.status == 'successful' else 'failed'}",
        data=result.to_dict(),
    )


# Endpoints
@router.get("/status")
async def get_status() -> dict[str, Any]:
    """Check if Ansible Runner is available."""
    return {
        "available": ansible_runner_service.is_available,
        "message": (
            "Ansible Runner ready"
            if ansible_runner_service.is_available
            else "ansible-runner not installed"
        ),
    }


@router.post(
    "/run",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_CONFIG))],
)
async def run_playbook(
    request: PlaybookRunRequest,
    current_user: deps.CurrentUserDep,
) -> JobResponse:
    """
    Run an arbitrary playbook.

    Requires DEVICE_CONFIG permission.
    """
    if not ansible_runner_service.is_available:
        raise HTTPException(
            status_code=503,
            detail="Ansible Runner not available. Install ansible-runner package.",
        )

    logger.info(
        "ansible.api.run_playbook",
        playbook=request.playbook,
        user=current_user.username,
    )

    result = await ansible_runner_service.run_playbook(
        playbook=request.playbook,
        extra_vars=request.extra_vars,
        limit=request.limit,
        tags=request.tags,
        check_mode=request.check_mode,
    )

    return _result_to_response(result, f"Playbook {request.playbook}")


@router.post(
    "/backup",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_CONFIG))],
)
async def backup_configs(
    request: BackupRequest,
    current_user: deps.CurrentUserDep,
) -> JobResponse:
    """
    Run config backup using Ansible playbook.

    This uses the backup_config.yml playbook which supports:
    - Cisco IOS/NX-OS
    - Juniper JunOS
    - MikroTik RouterOS
    - Generic CLI devices
    """
    if not ansible_runner_service.is_available:
        raise HTTPException(
            status_code=503,
            detail="Ansible Runner not available",
        )

    logger.info(
        "ansible.api.backup",
        pattern=request.device_pattern,
        type=request.backup_type,
        user=current_user.username,
    )

    result = await ansible_runner_service.backup_configs(
        device_pattern=request.device_pattern,
        backup_type=request.backup_type,
    )

    return _result_to_response(result, "Config backup")


@router.post(
    "/upgrade",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_CONFIG))],
)
async def upgrade_firmware(
    request: UpgradeRequest,
    current_user: deps.CurrentUserDep,
) -> JobResponse:
    """
    Run firmware upgrade using Ansible playbook.

    Includes pre/post upgrade checks for safety.
    """
    if not ansible_runner_service.is_available:
        raise HTTPException(
            status_code=503,
            detail="Ansible Runner not available",
        )

    logger.info(
        "ansible.api.upgrade",
        device=request.device_name,
        version=request.firmware_version,
        user=current_user.username,
    )

    result = await ansible_runner_service.upgrade_firmware(
        device_name=request.device_name,
        firmware_version=request.firmware_version,
        pre_check=request.pre_check,
        post_check=request.post_check,
    )

    return _result_to_response(result, "Firmware upgrade")


@router.post(
    "/compliance",
    dependencies=[Depends(deps.PermissionChecker(Permission.JOB_READ))],
)
async def run_compliance(
    request: ComplianceRequest,
    current_user: deps.CurrentUserDep,
) -> JobResponse:
    """
    Run compliance audit using Ansible playbook.

    Checks devices against STIG/CIS benchmarks.
    """
    if not ansible_runner_service.is_available:
        raise HTTPException(
            status_code=503,
            detail="Ansible Runner not available",
        )

    logger.info(
        "ansible.api.compliance",
        vendor=request.vendor,
        user=current_user.username,
    )

    result = await ansible_runner_service.run_compliance_audit(
        vendor=request.vendor,
        generate_report=request.generate_report,
    )

    return _result_to_response(result, "Compliance audit")
