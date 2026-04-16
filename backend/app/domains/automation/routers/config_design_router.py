from fastapi import APIRouter, Depends, HTTPException, status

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
    status_code=status.HTTP_201_CREATED,
)
async def create_template(
    *,
    session: deps.SessionDep,
    template_in: ConfigTemplateCreate,
    current_user: deps.CurrentUserDep,
) -> ConfigTemplatePublic:
    template = await config_template_service.create(
        session,
        obj_in=template_in,
        created_by=current_user.username,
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
        session,
        db_obj=template,
        obj_in=template_in,
        updated_by=current_user.username,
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
        session,
        request=request,
        executed_by=current_user.username,
    )
    return ConfigDeploymentPublic.model_validate(job)
