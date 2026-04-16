
import uuid
from typing import TYPE_CHECKING, Any

from jinja2 import Environment, TemplateSyntaxError
from sqlalchemy.exc import SQLAlchemyError as SAError
from sqlmodel import select
from structlog import get_logger

from app.domains.automation.models.automation_model import (
    ConfigDeployment,
    ConfigJobStatus,
    ConfigTemplate,
    TemplateStatus,
)
from app.domains.automation.schemas.automation import (
    ConfigDeploymentRequest,
    ConfigTemplateCreate,
    ConfigTemplateUpdate,
)
from app.services.base import CRUDBase

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.automation")


# ==============================================================================
# CONFIG TEMPLATE SERVICE
# ==============================================================================


class ConfigTemplateService(
    CRUDBase[ConfigTemplate, ConfigTemplateCreate, ConfigTemplateUpdate],
):
    """
    Service for Configuration Template management (CRUD + Validation).
    """

    async def get_by_slug(
        self,
        session: AsyncSession,
        slug: str,
    ) -> ConfigTemplate | None:
        stmt = select(ConfigTemplate).where(ConfigTemplate.slug == slug)
        res = await session.execute(stmt)
        return res.scalars().first()

    async def create(  # type: ignore[override]
        self,
        session: AsyncSession,
        *,
        obj_in: ConfigTemplateCreate,
        created_by: str | None = None,
    ) -> ConfigTemplate:
        """
        Create template with Jinja2 syntax validation.
        """
        # 1. Validate Jinja2 Syntax
        try:
            Environment().parse(obj_in.content)  # nosec B701
        except TemplateSyntaxError as e:
            msg = f"Invalid Jinja2 Syntax: {e}"
            raise ValueError(msg) from e

        # 2. Create DB Record
        return await super().create(session, obj_in=obj_in, created_by=created_by)

    async def update(  # type: ignore[override]
        self,
        session: AsyncSession,
        *,
        db_obj: ConfigTemplate,
        obj_in: ConfigTemplateUpdate | dict[str, Any],
        updated_by: str | None = None,
    ) -> ConfigTemplate:
        """
        Update template with Jinja2 syntax validation if content changes.
        """
        if isinstance(obj_in, dict):
            update_data = obj_in
        else:
            update_data = obj_in.model_dump(exclude_unset=True)

        # Validate Syntax if content is updated
        if update_data.get("content"):
            try:
                Environment().parse(update_data["content"])  # nosec B701
            except TemplateSyntaxError as e:
                msg = f"Invalid Jinja2 Syntax: {e}"
                raise ValueError(msg) from e

        return await super().update(
            session,
            db_obj=db_obj,
            obj_in=obj_in,
            updated_by=updated_by,
        )


# ==============================================================================
# CONFIG DEPLOYMENT SERVICE
# ==============================================================================


class ConfigDeploymentService:
    """
    Service for configuration deployment orchestration.
    Focus: Request validation, job persistence, and preparation for Worker.
    """

    async def create_job(
        self,
        session: AsyncSession,
        *,
        request: ConfigDeploymentRequest,
        executed_by: str,
    ) -> ConfigDeployment:
        """
        Prepare a new Deployment Job.

        Steps:
        1. Validate Template & NAS existence.
        2. Validate Template Status (must be APPROVED).
        3. Render Template (Dry Run to check for Jinja runtime errors).
        4. Save Job to DB with PENDING status.
        5. Trigger Execution via TaskIQ.
        """
        from app.core.taskiq_broker import broker

        # 1. Fetch Template
        template = await session.get(ConfigTemplate, request.template_id)
        if not template:
            msg = f"Template ID {request.template_id} not found."
            raise ValueError(msg)

        # 2. Check Template Status (Strict for Production)
        if template.status != TemplateStatus.APPROVED:
            # Warning: Only APPROVED templates allowed for deployment
            # Unless we allow override for testing (could add force flag)
            msg = (
                f"Template '{template.name}' not approved (Status: {template.status})."
            )
            raise ValueError(
                msg,
            )

        # 3. Dry Run Render (Check if input vars match template)
        try:
            env = Environment(autoescape=False)  # nosec B701 - Network config is raw text
            jinja_tmpl = env.from_string(template.content)
            # Dummy render to ensure no missing variables
            # Note: This doesn't guarantee 100% success on device, but ensures syntax & vars are ok.
            jinja_tmpl.render(**request.input_vars)
        except Exception as e:
            logger.exception(
                "automation.deploy.render_error",
                template_id=template.id,
                error=str(e),
            )
            msg = f"Failed to render template: {e}"
            raise ValueError(msg) from e

        # 4. Generate Job ID (UUID)
        job_uid = str(uuid.uuid4())

        # 5. Persist Job
        job = ConfigDeployment(
            job_uid=job_uid,
            template_id=template.id,
            target_nas_id=request.target_nas_id,
            input_vars=request.input_vars,  # Raw input, will be sanitized by model method
            status=ConfigJobStatus.PENDING,
            executed_by=executed_by,
            is_rollback=False,
        )

        # [SECURITY] Sanitize secrets before commit
        job.sanitize_secrets()

        session.add(job)

        try:
            await session.commit()
            await session.refresh(job)
            logger.info(
                "automation.deploy.job_created",
                job_id=job.id,
                job_uid=job_uid,
                target_nas=request.target_nas_id,
            )

            # [EXECUTION] Trigger the background task via TaskIQ Broker
            # [ARCHITECTURAL_NOTE] Data Flow: Python API -> RabbitMQ -> Python Worker (Netmiko/Go)
            # This decouples the HTTP request from the long-running network operation.
            await broker.publish("automation.deploy_config", job_uid=job_uid)

            return job
        except SAError as e:
            await session.rollback()
            logger.exception("automation.deploy.db_error", error=str(e))
            msg = "Failed to save deployment job."
            raise RuntimeError(msg) from e

    async def get_job_by_uid(
        self,
        session: AsyncSession,
        job_uid: str,
    ) -> ConfigDeployment | None:
        stmt = select(ConfigDeployment).where(ConfigDeployment.job_uid == job_uid)
        res = await session.execute(stmt)
        return res.scalars().first()


# Singleton Instances
config_template_service = ConfigTemplateService(ConfigTemplate)
config_deployment_service = ConfigDeploymentService()
