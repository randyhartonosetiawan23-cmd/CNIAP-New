from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.api import deps
from app.domains.automation.schemas.automation import (
    ConfigDeploymentPublic,
    ConfigDeploymentRequest,
    ConfigTemplateCreate,
    ConfigTemplatePublic,
    ConfigTemplateUpdate,
)
from app.domains.automation.services.automation_service import (
    config_deployment_service,
    config_template_service,
)
from app.domains.automation.services.nornir_service import NornirService
from app.domains.automation.services.security import (
    SecureBackupRequest,
    SecureCommandRequest,
    SecurePushRequest,
    audit_log,
    sanitize_output,
)
from app.domains.identity.models.auth_types_model import Permission

router = APIRouter()


# ==============================================================================
# CONFIG TEMPLATES
# ==============================================================================
@router.get(
    "/templates",
    dependencies=[Depends(deps.PermissionChecker(Permission.JOB_READ))],
)
async def read_templates(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> list[ConfigTemplatePublic]:
    templates = await config_template_service.get_multi(session, skip=skip, limit=limit)
    return [ConfigTemplatePublic.model_validate(t) for t in templates]


@router.post(
    "/templates",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_CONFIG))],
)
async def create_template(
    *,
    session: deps.SessionDep,
    template_in: ConfigTemplateCreate,
    current_user: deps.CurrentUserDep,
) -> ConfigTemplatePublic:
    template = await config_template_service.create(
        session, obj_in=template_in, created_by=current_user.username
    )
    return ConfigTemplatePublic.model_validate(template)


@router.get(
    "/templates/{template_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.JOB_READ))],
)
async def read_template(
    template_id: int,
    session: deps.SessionDep,
) -> ConfigTemplatePublic:
    template = await config_template_service.get(session, id=template_id)
    if not template:
        raise HTTPException(status_code=404, detail="Config Template not found")
    return ConfigTemplatePublic.model_validate(template)


@router.patch(
    "/templates/{template_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_CONFIG))],
)
async def update_template(
    *,
    session: deps.SessionDep,
    template_id: int,
    template_in: ConfigTemplateUpdate,
    current_user: deps.CurrentUserDep,
) -> ConfigTemplatePublic:
    template = await config_template_service.get(session, id=template_id)
    if not template:
        raise HTTPException(status_code=404, detail="Config Template not found")
    updated = await config_template_service.update(
        session, db_obj=template, obj_in=template_in, updated_by=current_user.username
    )
    return ConfigTemplatePublic.model_validate(updated)


@router.delete(
    "/templates/{template_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_CONFIG))],
)
async def delete_template(
    *,
    session: deps.SessionDep,
    template_id: int,
) -> ConfigTemplatePublic:
    template = await config_template_service.get(session, id=template_id)
    if not template:
        raise HTTPException(status_code=404, detail="Config Template not found")
    deleted = await config_template_service.remove(session, id=template_id)
    return ConfigTemplatePublic.model_validate(deleted)


# ==============================================================================
# CONFIG DEPLOYMENT
# ==============================================================================
@router.post(
    "/deploy",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_CONFIG))],
)
async def deploy_config(
    *,
    session: deps.SessionDep,
    request: ConfigDeploymentRequest,
    current_user: deps.CurrentUserDep,
) -> ConfigDeploymentPublic:
    """
    Trigger config deployment job.
    """
    job = await config_deployment_service.create_job(
        session, request=request, executed_by=current_user.username
    )
    return ConfigDeploymentPublic.model_validate(job)


# ==============================================================================
# NORNIR NETWORK AUTOMATION (Device-Level Operations)
# ==============================================================================

# Use secure request models (imported from security.py at top)
# BackupRequest = SecureBackupRequest
# CommandRequest = SecureCommandRequest
# PushConfigRequest = SecurePushRequest
# BackupRequest = SecureBackupRequest
# CommandRequest = SecureCommandRequest
# PushConfigRequest = SecurePushRequest


class BackupBatchRequest(BaseModel):
    """Request to backup multiple devices."""

    group: str | None = Field(None, max_length=64, description="Filter by group")
    vendor: str | None = Field(None, max_length=64, description="Filter by vendor")


class AutomationResponse(BaseModel):
    """Standard automation response."""

    success: bool
    message: str | None = None
    error: str | None = None
    data: dict[str, Any] | None = None


@router.post(
    "/backup",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_CONFIG))],
)
async def backup_device(
    request: SecureBackupRequest,
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
) -> AutomationResponse:
    """Backup running config from a single device via SSH/NAPALM."""
    service = NornirService(session)
    await service.initialize()

    result = await service.backup_device(request.device_name)

    # Audit log (OWASP A09)
    audit_log(
        event_type="automation",
        action="backup",
        status="success" if result["success"] else "failure",
        user=current_user,
        device_name=request.device_name,
        details={"config_length": len(result.get("config", ""))},
    )

    if not result["success"]:
        raise HTTPException(status_code=400, detail=result.get("error"))

    return AutomationResponse(
        success=True,
        message=f"Backup completed for {request.device_name}",
        data={
            "device": request.device_name,
            "config_length": len(result.get("config", "")),
            "timestamp": result.get("timestamp"),
        },
    )


@router.post(
    "/backup/batch",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_CONFIG))],
)
async def backup_batch(
    request: BackupBatchRequest,
    session: deps.SessionDep,
) -> AutomationResponse:
    """Backup running config from multiple devices in parallel."""
    service = NornirService(session)
    await service.initialize()

    result = await service.backup_all(group=request.group, vendor=request.vendor)

    if not result["success"]:
        raise HTTPException(status_code=400, detail=result.get("error"))

    return AutomationResponse(
        success=True,
        message=f"Backup completed: {result['succeeded']}/{result['total']} devices",
        data={
            "total": result["total"],
            "succeeded": result["succeeded"],
            "failed": result["failed"],
        },
    )


@router.post(
    "/command",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_CONFIG))],
)
async def run_command(
    request: SecureCommandRequest,
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
) -> AutomationResponse:
    """Execute ad-hoc command on a network device (injection-protected)."""
    service = NornirService(session)
    await service.initialize()

    result = await service.run_command(request.device_name, request.command)

    # Audit log (OWASP A09)
    audit_log(
        event_type="automation",
        action="command",
        status="success" if result["success"] else "failure",
        user=current_user,
        device_name=request.device_name,
        details={"command": request.command[:50]},  # Truncate for log
    )

    if not result["success"]:
        raise HTTPException(status_code=400, detail=result.get("error"))

    # Sanitize output to mask credentials
    output = sanitize_output(result.get("output", ""))

    return AutomationResponse(
        success=True,
        message="Command executed",
        data={"device": request.device_name, "output": output},
    )


@router.post(
    "/push",
    dependencies=[Depends(deps.PermissionChecker(Permission.DEVICE_CONFIG))],
)
async def push_config(
    request: SecurePushRequest,
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
) -> AutomationResponse:
    """Push configuration to a device (validated, use dry_run=true first)."""
    service = NornirService(session)
    await service.initialize()

    result = await service.push_config(
        request.device_name, request.config, request.dry_run
    )

    # Audit log (OWASP A09)
    audit_log(
        event_type="automation",
        action="push",
        status="success" if result["success"] else "failure",
        user=current_user,
        device_name=request.device_name,
        details={"dry_run": request.dry_run, "config_length": len(request.config)},
    )

    if not result["success"]:
        raise HTTPException(status_code=400, detail=result.get("error"))

    return AutomationResponse(
        success=True,
        message="Config pushed" if not request.dry_run else "Dry run completed",
        data={"device": request.device_name, "diff": result.get("diff", "")},
    )


@router.get("/vendors")
async def list_vendors() -> dict[str, Any]:
    """Get list of supported network device vendors."""
    from app.domains.automation.services.inventory_plugin import VENDOR_PLATFORM_MAP

    vendors = [
        {
            "vendor": v,
            "napalm": c.get("napalm"),
            "netmiko": c.get("netmiko"),
            "preferred": c.get("preferred"),
        }
        for v, c in VENDOR_PLATFORM_MAP.items()
    ]
    return {"vendors": vendors, "total": len(vendors)}
