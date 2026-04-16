"""
AWX Jobs Router.

API endpoints for triggering and monitoring AWX jobs from CNIAP.
"""

from typing import TYPE_CHECKING, Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from structlog import get_logger

from app.api.deps import get_current_user
from app.core.db import get_db
from app.domains.automation.schemas.awx import (
    AWXBackupRequest,
    AWXJobLaunchResponse,
    AWXJobStatusResponse,
    AWXJobTemplateResponse,
    AWXJobTriggerRequest,
    AWXUpgradeRequest,
)
from app.domains.automation.services.awx_service import (
    AWXJobTemplates,
    JobLaunchRequest,
    awx_service,
)

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

    from app.domains.identity.models.user_model import AdminUser as User

logger = get_logger("router.awx_jobs")

router = APIRouter(prefix="", tags=["AWX Jobs"])


# ==============================================================================
# JOB TEMPLATES
# ==============================================================================


@router.get(
    "/templates",
    response_model=list[AWXJobTemplateResponse],
    summary="List AWX Job Templates",
)
async def list_job_templates(
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[AWXJobTemplateResponse]:
    """
    List available AWX job templates.

    Returns templates configured in AWX that can be triggered from CNIAP.
    """
    try:
        templates = await awx_service.list_job_templates()
        return [
            AWXJobTemplateResponse(
                id=t.id,
                name=t.name,
                description=t.description,
                playbook=t.playbook,
                ask_variables_on_launch=t.ask_variables_on_launch,
                ask_limit_on_launch=t.ask_limit_on_launch,
            )
            for t in templates
        ]
    except RuntimeError as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(e),
        ) from e


# ==============================================================================
# JOB TRIGGER
# ==============================================================================


@router.post(
    "/jobs/trigger",
    response_model=AWXJobLaunchResponse,
    summary="Trigger AWX Job",
)
async def trigger_job(
    request: AWXJobTriggerRequest,
    session: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> AWXJobLaunchResponse:
    """
    Trigger an AWX job template.

    Generic endpoint to run any job template with custom variables.
    """
    try:
        launch_request = JobLaunchRequest(
            template_id=request.template_id,
            extra_vars=request.extra_vars,
            limit=request.limit,
            tags=request.tags,
        )

        result = await awx_service.launch_job(
            request=launch_request,
            launched_by=current_user.username,
        )

        logger.info(
            "awx.job_triggered",
            template_id=request.template_id,
            job_id=result.job_id,
            user=current_user.username,
        )

        return AWXJobLaunchResponse(
            job_id=result.job_id,
            status=result.status,
            message="Job launched successfully",
            url=result.url,
            created_at=result.created_at,
        )

    except RuntimeError as e:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(e),
        ) from e


# ==============================================================================
# CONVENIENCE ENDPOINTS
# ==============================================================================


@router.post(
    "/jobs/backup",
    response_model=AWXJobLaunchResponse,
    summary="Trigger Config Backup",
)
async def trigger_backup(
    request: AWXBackupRequest,
    session: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> AWXJobLaunchResponse:
    """
    Trigger a network config backup job.

    Backs up running config from all or specific devices.
    """
    try:
        launch_request = JobLaunchRequest(
            template_id=AWXJobTemplates.BACKUP_CONFIG,
            extra_vars={"backup_type": request.backup_type},
            limit=request.device_pattern,
        )

        result = await awx_service.launch_job(
            request=launch_request,
            launched_by=current_user.username,
        )

        return AWXJobLaunchResponse(
            job_id=result.job_id,
            status=result.status,
            message="Backup job started",
            created_at=result.created_at,
        )

    except RuntimeError as e:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(e),
        ) from e


@router.post(
    "/jobs/upgrade",
    response_model=AWXJobLaunchResponse,
    summary="Trigger Firmware Upgrade",
)
async def trigger_upgrade(
    request: AWXUpgradeRequest,
    session: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> AWXJobLaunchResponse:
    """
    Trigger a firmware upgrade job.

    Upgrades target device to specified firmware version.
    """
    try:
        launch_request = JobLaunchRequest(
            template_id=AWXJobTemplates.UPGRADE_FIRMWARE,
            extra_vars={
                "target_version": request.firmware_version,
                "pre_check": request.pre_check,
                "post_check": request.post_check,
            },
            limit=request.device_name,
        )

        result = await awx_service.launch_job(
            request=launch_request,
            launched_by=current_user.username,
        )

        return AWXJobLaunchResponse(
            job_id=result.job_id,
            status=result.status,
            message=f"Upgrade job started for {request.device_name}",
            created_at=result.created_at,
        )

    except RuntimeError as e:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(e),
        ) from e


# ==============================================================================
# JOB STATUS
# ==============================================================================


@router.get(
    "/jobs/{job_id}/status",
    response_model=AWXJobStatusResponse,
    summary="Get Job Status",
)
async def get_job_status(
    job_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
) -> AWXJobStatusResponse:
    """
    Get status of an AWX job.

    Poll this endpoint to check job progress.
    """
    try:
        status_result = await awx_service.get_job_status(job_id)

        return AWXJobStatusResponse(
            job_id=status_result.job_id,
            status=status_result.status,
            started=status_result.started,
            finished=status_result.finished,
            elapsed=status_result.elapsed,
            failed=status_result.failed,
            can_view_stdout=status_result.stdout_url is not None,
        )

    except RuntimeError as e:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(e),
        ) from e


@router.get(
    "/jobs/{job_id}/stdout",
    summary="Get Job Output",
)
async def get_job_stdout(
    job_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """
    Get stdout output of an AWX job.

    Returns the playbook execution log.
    """
    try:
        stdout = await awx_service.get_job_stdout(job_id)
        return {"job_id": job_id, "stdout": stdout}
    except RuntimeError as e:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(e),
        ) from e
