"""
AWX/Ansible Tower Integration Service.

Provides API client for triggering and monitoring Ansible jobs from CNIAP.

Use Cases:
- Scheduled config backups
- OS/Firmware upgrades
- Compliance audits
- Complex multi-vendor orchestration

Standards:
- OWASP ASVS V7.1: Audit logging
- Secure token storage
"""


import hashlib
import hmac
from datetime import UTC, datetime
from enum import StrEnum
from typing import TYPE_CHECKING, Any

import httpx
from pydantic import BaseModel, Field
from structlog import get_logger

from app.core.config import settings

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.awx")


# ==============================================================================
# ENUMS & SCHEMAS
# ==============================================================================


class AWXJobStatus(StrEnum):
    """AWX Job status values."""

    PENDING = "pending"
    WAITING = "waiting"
    RUNNING = "running"
    SUCCESSFUL = "successful"
    FAILED = "failed"
    ERROR = "error"
    CANCELED = "canceled"


class JobTemplateInfo(BaseModel):
    """AWX Job Template information."""

    id: int
    name: str
    description: str | None = None
    playbook: str | None = None
    ask_variables_on_launch: bool = False
    ask_limit_on_launch: bool = False


class JobLaunchRequest(BaseModel):
    """Request to launch an AWX job."""

    template_id: int
    extra_vars: dict[str, Any] = Field(default_factory=dict)
    limit: str | None = None  # Host pattern to limit execution
    tags: str | None = None  # Playbook tags
    skip_tags: str | None = None


class JobLaunchResponse(BaseModel):
    """Response from job launch."""

    job_id: int
    status: str
    url: str
    created_at: datetime


class JobStatusResponse(BaseModel):
    """Job status response."""

    job_id: int
    status: AWXJobStatus
    started: datetime | None = None
    finished: datetime | None = None
    elapsed: float | None = None
    failed: bool = False
    stdout_url: str | None = None


# ==============================================================================
# AWX SERVICE
# ==============================================================================


class AWXService:
    """
    AWX/Ansible Tower REST API client.

    Handles:
    - Authentication with Bearer token
    - Job template listing
    - Job launching
    - Job status polling
    - Webhook signature verification
    """

    def __init__(self) -> None:
        self.base_url = settings.AWX_URL
        # Handle SecretStr properly
        self.token = settings.AWX_TOKEN.get_secret_value() if settings.AWX_TOKEN else ""
        self.webhook_secret = (
            settings.AWX_CALLBACK_SECRET.get_secret_value()
            if settings.AWX_CALLBACK_SECRET
            else ""
        )
        self.timeout = getattr(settings, "AWX_TIMEOUT", 30)
        self._client: httpx.AsyncClient | None = None

    async def _get_client(self) -> httpx.AsyncClient:
        """Get or create HTTP client with auth headers."""
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(
                base_url=self.base_url,
                headers={
                    "Authorization": f"Bearer {self.token}",
                    "Content-Type": "application/json",
                },
                timeout=30.0,
            )
        return self._client

    async def close(self) -> None:
        """Close the HTTP client."""
        if self._client:
            await self._client.aclose()
            self._client = None

    # --------------------------------------------------------------------------
    # Job Templates
    # --------------------------------------------------------------------------

    async def list_job_templates(
        self,
        page: int = 1,
        page_size: int = 50,
    ) -> list[JobTemplateInfo]:
        """
        List available job templates in AWX.

        Returns:
            List of job template info
        """
        client = await self._get_client()

        try:
            response = await client.get(
                "/api/v2/job_templates/",
                params={"page": page, "page_size": page_size},
            )
            response.raise_for_status()
            data = response.json()

            templates = []
            for item in data.get("results", []):
                templates.append(
                    JobTemplateInfo(
                        id=item["id"],
                        name=item["name"],
                        description=item.get("description"),
                        playbook=item.get("playbook"),
                        ask_variables_on_launch=item.get(
                            "ask_variables_on_launch",
                            False,
                        ),
                        ask_limit_on_launch=item.get("ask_limit_on_launch", False),
                    ),
                )

            logger.info("awx.templates_listed", count=len(templates))
            return templates

        except httpx.HTTPStatusError as e:
            logger.exception("awx.list_templates_error", status=e.response.status_code)
            msg = f"AWX API error: {e.response.status_code}"
            raise RuntimeError(msg) from e
        except httpx.RequestError as e:
            logger.exception("awx.connection_error", error=str(e))
            msg = f"AWX connection error: {e}"
            raise RuntimeError(msg) from e

    async def get_job_template(self, template_id: int) -> JobTemplateInfo | None:
        """Get a specific job template by ID."""
        client = await self._get_client()

        try:
            response = await client.get(f"/api/v2/job_templates/{template_id}/")
            response.raise_for_status()
            item = response.json()

            return JobTemplateInfo(
                id=item["id"],
                name=item["name"],
                description=item.get("description"),
                playbook=item.get("playbook"),
                ask_variables_on_launch=item.get("ask_variables_on_launch", False),
                ask_limit_on_launch=item.get("ask_limit_on_launch", False),
            )
        except httpx.HTTPStatusError:
            return None

    # --------------------------------------------------------------------------
    # Job Launch
    # --------------------------------------------------------------------------

    async def launch_job(
        self,
        request: JobLaunchRequest,
        launched_by: str = "system",
    ) -> JobLaunchResponse:
        """
        Launch an AWX job template.

        Args:
            request: Job launch parameters
            launched_by: Username triggering the job

        Returns:
            JobLaunchResponse with job ID and status
        """
        client = await self._get_client()

        payload: dict[str, Any] = {}

        if request.extra_vars:
            payload["extra_vars"] = request.extra_vars
        if request.limit:
            payload["limit"] = request.limit
        if request.tags:
            payload["job_tags"] = request.tags
        if request.skip_tags:
            payload["skip_tags"] = request.skip_tags

        try:
            response = await client.post(
                f"/api/v2/job_templates/{request.template_id}/launch/",
                json=payload,
            )
            response.raise_for_status()
            data = response.json()

            job_response = JobLaunchResponse(
                job_id=data["id"],
                status=data["status"],
                url=data.get("url", ""),
                created_at=datetime.now(UTC),
            )

            logger.info(
                "awx.job_launched",
                template_id=request.template_id,
                job_id=job_response.job_id,
                launched_by=launched_by,
            )

            return job_response

        except httpx.HTTPStatusError as e:
            logger.exception(
                "awx.launch_error",
                template_id=request.template_id,
                status=e.response.status_code,
                body=e.response.text[:500],
            )
            msg = f"Failed to launch job: {e.response.status_code}"
            raise RuntimeError(msg) from e

    # --------------------------------------------------------------------------
    # Job Status
    # --------------------------------------------------------------------------

    async def get_job_status(self, job_id: int) -> JobStatusResponse:
        """
        Get status of a running or completed job.

        Args:
            job_id: AWX job ID

        Returns:
            JobStatusResponse with current status
        """
        client = await self._get_client()

        try:
            response = await client.get(f"/api/v2/jobs/{job_id}/")
            response.raise_for_status()
            data = response.json()

            return JobStatusResponse(
                job_id=data["id"],
                status=AWXJobStatus(data["status"]),
                started=data.get("started"),
                finished=data.get("finished"),
                elapsed=data.get("elapsed"),
                failed=data.get("failed", False),
                stdout_url=data.get("related", {}).get("stdout"),
            )

        except httpx.HTTPStatusError as e:
            logger.exception(
                "awx.status_error",
                job_id=job_id,
                status=e.response.status_code,
            )
            msg = f"Failed to get job status: {e.response.status_code}"
            raise RuntimeError(
                msg,
            ) from e

    async def get_job_stdout(self, job_id: int) -> str:
        """Get job stdout output."""
        client = await self._get_client()

        try:
            response = await client.get(
                f"/api/v2/jobs/{job_id}/stdout/",
                params={"format": "txt"},
            )
            response.raise_for_status()
            return response.text
        except httpx.HTTPStatusError:
            return ""

    # --------------------------------------------------------------------------
    # Webhook Verification
    # --------------------------------------------------------------------------

    def verify_webhook_signature(
        self,
        payload: bytes,
        signature: str,
    ) -> bool:
        """
        Verify AWX webhook callback signature.

        Args:
            payload: Raw request body
            signature: X-AWX-Webhook-Signature header value

        Returns:
            True if signature is valid
        """
        if not self.webhook_secret:
            logger.warning("awx.webhook_secret_not_configured")
            return False

        expected = hmac.new(
            self.webhook_secret.encode(),
            payload,
            hashlib.sha256,
        ).hexdigest()

        return hmac.compare_digest(f"sha256={expected}", signature)


# ==============================================================================
# PREDEFINED JOB TEMPLATES
# ==============================================================================


class AWXJobTemplates:
    """
    Predefined AWX job template IDs from settings.

    Configure template IDs in backend.env:
    - AWX_TEMPLATE_BACKUP
    - AWX_TEMPLATE_UPGRADE
    - AWX_TEMPLATE_COMPLIANCE
    - AWX_TEMPLATE_DISASTER_RECOVERY
    """

    BACKUP_CONFIG = getattr(settings, "AWX_TEMPLATE_BACKUP", 1)
    UPGRADE_FIRMWARE = getattr(settings, "AWX_TEMPLATE_UPGRADE", 2)
    COMPLIANCE_AUDIT = getattr(settings, "AWX_TEMPLATE_COMPLIANCE", 3)
    DISASTER_RECOVERY = getattr(settings, "AWX_TEMPLATE_DISASTER_RECOVERY", 4)


# ==============================================================================
# CONVENIENCE FUNCTIONS
# ==============================================================================


async def trigger_backup_job(
    session: AsyncSession,
    device_name: str | None = None,
    launched_by: str = "system",
) -> JobLaunchResponse:
    """
    Trigger a config backup job.

    Args:
        session: Database session (for logging)
        device_name: Optional device name to limit backup
        launched_by: Username triggering the job

    Returns:
        Job launch response
    """
    service = AWXService()

    try:
        request = JobLaunchRequest(
            template_id=AWXJobTemplates.BACKUP_CONFIG,
            extra_vars={"backup_timestamp": datetime.now(UTC).isoformat()},
            limit=device_name,
        )

        return await service.launch_job(request, launched_by)
    finally:
        await service.close()


async def trigger_upgrade_job(
    session: AsyncSession,
    device_name: str,
    firmware_version: str,
    launched_by: str,
) -> JobLaunchResponse:
    """
    Trigger a firmware upgrade job.

    Args:
        session: Database session
        device_name: Target device
        firmware_version: Target firmware version
        launched_by: Username triggering the job

    Returns:
        Job launch response
    """
    service = AWXService()

    try:
        request = JobLaunchRequest(
            template_id=AWXJobTemplates.UPGRADE_FIRMWARE,
            extra_vars={
                "target_version": firmware_version,
                "pre_check": True,
                "post_check": True,
            },
            limit=device_name,
        )

        return await service.launch_job(request, launched_by)
    finally:
        await service.close()


# Singleton instance
awx_service = AWXService()
