"""
Automation Tasks - TaskIQ Scheduled Jobs.

Scheduled tasks for network automation:
- Daily config backup
- Weekly compliance audit
- Rollback monitoring

Standards:
- OWASP ASVS V7.1: Audit logging
- Secure handling of credentials
- [C02-FIX] Distributed locking for multi-instance deployments
- [C05-FIX] Retry logic for transient failures
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from structlog import get_logger

from app.core.cache import cache
from app.core.db import get_async_session
from app.core.taskiq_broker import broker
from app.domains.automation.services.awx_service import (
    AWXJobTemplates,
    JobLaunchRequest,
    awx_service,
)
from app.domains.automation.services.backup_service import backup_service
from app.domains.automation.services.compliance_service import compliance_service

logger = get_logger("tasks.automation")


# ==============================================================================
# SCHEDULED BACKUP TASK
# ==============================================================================


# [C05-FIX] Added max_retries=3 for transient failure resilience
@broker.task(
    task_name="automation.scheduled_backup",
    max_retries=3,
    retry_on_error=True,
    schedule=[
        {
            "cron": "0 2 * * *",  # Daily at 02:00
            "labels": {"description": "Daily network config backup"},
        },
    ],
)
async def scheduled_backup_task() -> dict[str, Any]:
    """
    Daily scheduled backup of all network device configurations.

    This task:
    1. [C02-FIX] Acquires distributed lock to prevent duplicate runs
    2. Gets list of all NAS devices from topology
    3. Triggers AWX backup job OR runs Nornir backup
    4. Logs results to audit trail

    Returns:
        Task result summary
    """
    # [C02-FIX] Distributed lock prevents duplicate execution across workers
    async with cache.distributed_lock(
        "scheduled_backup",
        ttl=3600,  # 1 hour max lock
        blocking=False,  # Don't wait, skip if another instance is running
    ) as acquired:
        if not acquired:
            logger.info(
                "automation.scheduled_backup.skipped",
                reason="Another instance is already running this task",
            )
            return {
                "status": "skipped",
                "reason": "lock_not_acquired",
            }

        logger.info("automation.scheduled_backup.started")
        started_at = datetime.now(UTC)

        try:
            # Option 1: Use AWX for backup (recommended for complex multi-vendor)
            request = JobLaunchRequest(
                template_id=AWXJobTemplates.BACKUP_CONFIG,
                extra_vars={
                    "backup_timestamp": started_at.isoformat(),
                    "backup_type": "running",
                },
            )

            result = await awx_service.launch_job(request, launched_by="scheduled_task")

            logger.info(
                "automation.scheduled_backup.awx_triggered",
                job_id=result.job_id,
                status=result.status,
            )

            return {
                "status": "launched",
                "method": "awx",
                "job_id": result.job_id,
                "started_at": started_at.isoformat(),
            }

        except Exception as e:
            # Fallback: Log error but don't fail silently
            logger.exception(
                "automation.scheduled_backup.failed",
            )
            return {
                "status": "failed",
                "error": str(e),
                "started_at": started_at.isoformat(),
            }


# ==============================================================================
# SCHEDULED COMPLIANCE TASK
# ==============================================================================


# [C05-FIX] Added max_retries=3 for transient failure resilience
@broker.task(
    task_name="automation.scheduled_compliance",
    max_retries=3,
    retry_on_error=True,
    schedule=[
        {
            "cron": "0 3 * * 0",  # Weekly on Sunday at 3:00 AM
            "labels": {"description": "Weekly compliance audit"},
        },
    ],
)
async def scheduled_compliance_task() -> dict[str, Any]:
    """
    Weekly compliance audit of all network devices.

    This task:
    1. [C02-FIX] Acquires distributed lock to prevent duplicate runs
    2. Gets list of devices by vendor
    3. Runs compliance checks per vendor
    4. Generates compliance report
    5. Triggers auto-remediation if configured

    Returns:
        Compliance summary
    """
    # [C02-FIX] Distributed lock prevents duplicate execution across workers
    async with cache.distributed_lock(
        "scheduled_compliance",
        ttl=7200,  # 2 hours max lock for compliance
        blocking=False,
    ) as acquired:
        if not acquired:
            logger.info(
                "automation.scheduled_compliance.skipped",
                reason="Another instance is already running this task",
            )
            return {
                "status": "skipped",
                "reason": "lock_not_acquired",
            }

        logger.info("automation.scheduled_compliance.started")
        started_at = datetime.now(UTC)

        try:
            # Option 1: Use AWX for compliance (has STIG playbooks)
            request = JobLaunchRequest(
                template_id=AWXJobTemplates.COMPLIANCE_AUDIT,
                extra_vars={
                    "audit_timestamp": started_at.isoformat(),
                    "generate_report": True,
                },
            )

            result = await awx_service.launch_job(request, launched_by="scheduled_task")

            logger.info(
                "automation.scheduled_compliance.awx_triggered",
                job_id=result.job_id,
            )

            return {
                "status": "launched",
                "method": "awx",
                "job_id": result.job_id,
                "started_at": started_at.isoformat(),
            }

        except Exception as e:
            logger.exception(
                "automation.scheduled_compliance.failed",
            )
            return {
                "status": "failed",
                "error": str(e),
                "started_at": started_at.isoformat(),
            }


# ==============================================================================
# ON-DEMAND TASKS
# ==============================================================================


@broker.task(task_name="automation.backup_single_device")
async def backup_single_device_task(
    device_id: int,
    device_name: str,
    triggered_by: str = "manual",
) -> dict[str, Any]:
    """
    Backup a single device configuration.

    Args:
        device_id: Device identifier
        device_name: Device hostname
        triggered_by: Who triggered the backup

    Returns:
        Backup result
    """
    logger.info(
        "automation.backup_device.started",
        device_id=device_id,
        device_name=device_name,
    )

    async with get_async_session() as session:
        try:
            from app.domains.automation.services.backup_service import BackupRequest

            request = BackupRequest(
                device_id=device_id,
                device_name=device_name,
                backup_type="running",
                triggered_by=triggered_by,
            )

            result = await backup_service.create_manual_backup(session, request)

            return {
                "status": "success" if result.success else "failed",
                "device_name": device_name,
                "snapshot_id": str(result.snapshot_id) if result.snapshot_id else None,
                "error": result.error,
            }

        except Exception as e:
            logger.exception(
                "automation.backup_device.failed",
                device_name=device_name,
            )
            return {
                "status": "failed",
                "device_name": device_name,
                "error": str(e),
            }


@broker.task(task_name="automation.check_compliance_single")
async def check_compliance_single_task(
    device_id: int,
    device_name: str,
    vendor: str,
    config_content: str,
) -> dict[str, Any]:
    """
    Run compliance check on a single device.

    Args:
        device_id: Device identifier
        device_name: Device hostname
        vendor: Device vendor (cisco, juniper, mikrotik)
        config_content: Device configuration

    Returns:
        Compliance check result
    """
    logger.info(
        "automation.compliance_check.started",
        device_name=device_name,
        vendor=vendor,
    )

    async with get_async_session() as session:
        try:
            result = await compliance_service.check_compliance(
                session,
                device_id=device_id,
                device_name=device_name,
                vendor=vendor,
                config_content=config_content,
            )

            return {
                "status": "success",
                "device_name": device_name,
                "score": result.score,
                "passed": result.passed,
                "failed": result.failed,
                "violations": [v.model_dump() for v in result.violations],
            }

        except Exception as e:
            logger.exception(
                "automation.compliance_check.failed",
                device_name=device_name,
            )
            return {
                "status": "failed",
                "device_name": device_name,
                "error": str(e),
            }


@broker.task(task_name="automation.deploy_config", max_retries=2, retry_on_error=True)
async def deploy_config_task(
    job_uid: str,
) -> dict[str, Any]:
    """
    Execute a text-based configuration deployment job.

    [C07-FIX] Added device-level distributed locking to prevent race conditions
    when multiple config deployments target the same device.

    Args:
        job_uid: Unique Job Identifier (ConfigDeployment.job_uid)

    Returns:
        Job execution result
    """
    from app.domains.automation.models.automation_model import (
        ConfigJobStatus,
    )
    from app.domains.automation.services.automation_service import (
        config_deployment_service,
    )
    from app.domains.automation.services.nornir_service import NornirService

    logger.info("automation.deploy_config.started", job_uid=job_uid)

    async with get_async_session() as session:
        # 1. Fetch Job
        job = await config_deployment_service.get_job_by_uid(session, job_uid)
        if not job:
            logger.error("automation.deploy_config.job_not_found", job_uid=job_uid)
            return {"status": "failed", "error": "Job not found"}

        if job.status not in [ConfigJobStatus.PENDING]:
            logger.warning("automation.deploy_config.invalid_status", status=job.status)
            return {"status": "skipped", "reason": "Job not in PENDING status"}

        # [C07-FIX] Acquire device-level lock to prevent concurrent deployments
        # This prevents race conditions when multiple jobs target the same device
        device_lock_name = f"deploy_config:device:{job.target_nas_id}"

        async with cache.distributed_lock(
            device_lock_name,
            ttl=900,  # 15 minutes max for deployment
            blocking=True,
            blocking_timeout=30.0,  # Wait up to 30 seconds for lock
        ) as acquired:
            if not acquired:
                logger.warning(
                    "automation.deploy_config.lock_timeout",
                    job_uid=job_uid,
                    target_nas_id=job.target_nas_id,
                )
                return {
                    "status": "failed",
                    "error": "Could not acquire device lock - another deployment in progress",
                }

            # 2. Update Status to PENDING -> RUNNING
            job.status = ConfigJobStatus.RUNNING
            job.executed_at = datetime.now(UTC)
            session.add(job)
            await session.commit()

            # 3. Resolve Template Content (Rendered)
            from jinja2 import Environment

            from app.domains.automation.models.automation_model import ConfigTemplate

            template = await session.get(ConfigTemplate, job.template_id)
            if not template:
                job.status = ConfigJobStatus.FAILED
                job.error_log = "Template not found"
                session.add(job)
                await session.commit()
                return {"status": "failed", "error": "Template not found"}

            try:
                # Re-render with input_vars
                # nosec B701 / S701: Network config templates are NOT HTML
                # autoescape=False is intentional for network configuration
                env = Environment(autoescape=False)  # noqa: S701  # nosec B701
                jinja_tmpl = env.from_string(template.content)
                config_content = jinja_tmpl.render(**(job.input_vars or {}))

                # 4. Push Config via Nornir
                from app.domains.radius.models import Nas

                nas = await session.get(Nas, job.target_nas_id)

                if not nas:
                    msg = f"Target NAS ID {job.target_nas_id} not found"
                    raise ValueError(msg)

                device_name = nas.nasname

                # [CRITICAL] Ensure Nornir is initialized
                nornir_svc = NornirService(session)
                await nornir_svc.initialize()

                try:
                    # Use 'dry_run=False' because this IS the deployment task
                    result = await nornir_svc.push_config(
                        device_name,
                        config_content,
                        dry_run=False,
                    )

                    # 5. Handle Result
                    if result["success"]:
                        job.status = ConfigJobStatus.COMPLETED
                        logger.info(
                            "automation.deploy_config.success",
                            job_uid=job_uid,
                            device_name=device_name,
                            user=job.executed_by,
                        )
                    else:
                        job.status = ConfigJobStatus.FAILED
                        job.error_log = result.get("error", "Unknown error")
                        logger.error(
                            "automation.deploy_config.failure",
                            job_uid=job_uid,
                            device_name=device_name,
                            user=job.executed_by,
                            error=job.error_log,
                        )
                finally:
                    await nornir_svc.close()

            except Exception as e:
                logger.exception(
                    "automation.deploy_config.execution_failed",
                    error=str(e),
                )
                job.status = ConfigJobStatus.FAILED
                job.error_log = str(e)

            # 6. Save Final State
            session.add(job)
            await session.commit()

            return {"status": job.status, "job_uid": job_uid, "error": job.error_log}
