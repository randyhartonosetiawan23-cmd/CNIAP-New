"""Database Backup Task - CNIAP Enterprise v2.3.1
Runs daily via TaskIQ scheduler to create off-site-ready PostgreSQL backups.

[OPS] Backup is a shell-out to deployment/scripts/backup.sh which handles:
- Environment detection (dev/staging/prod container names)
- sha256 checksum generation
- pg_restore --list integrity verification
- Retention cleanup
"""

import asyncio
import os
import shutil
from pathlib import Path

from structlog import get_logger

from app.core.config import settings
from app.core.taskiq_broker import broker
from app.services.backup_service import database_backup_service

logger = get_logger("task.backup")

# Absolute path to the backup script (relative to project root, resolved at import time)
_REPO_ROOT = (
    Path(__file__).resolve().parents[3]
)  # backup_task.py → tasks → app → backend → cniap-project
_BACKUP_SCRIPT = _REPO_ROOT / "deployment" / "scripts" / "backup.sh"


@broker.task(schedule=[{"cron": "0 2 * * *"}])  # Daily at 02:00 UTC (09:00 WIB)
async def run_daily_backup() -> dict:
    """Run the database backup script as a subprocess.

    Returns:
        dict with keys: success, exit_code, stdout_tail, stderr_tail

    """
    env = settings.ENVIRONMENT
    script = str(_BACKUP_SCRIPT)

    logger.info("backup.start", env=env, script=script)

    if not _BACKUP_SCRIPT.exists() or shutil.which("docker") is None:
        logger.info(
            "backup.shell_script_unavailable",
            path=script,
            docker_available=shutil.which("docker") is not None,
        )
        result = await database_backup_service.create_db_snapshot()
        if result.get("status") == "success":
            return {"success": True, "exit_code": 0, **result}
        if result.get("status") == "deferred":
            logger.warning(
                "backup.deferred",
                reason=result.get("reason", "Database backup deferred"),
            )
            return {"success": True, "exit_code": 0, "deferred": True, **result}
        return {
            "success": False,
            "exit_code": -1,
            "error": result.get("error", "Database backup failed"),
        }

    # Build environment for subprocess  - pass current env + ENVIRONMENT override
    proc_env = {**os.environ, "ENVIRONMENT": env}

    try:
        proc = await asyncio.create_subprocess_exec(
            "bash",
            script,
            env=proc_env,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )

        # Wait with 30-minute timeout (large DBs may take longer in staging/prod)
        stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=1800)

        stdout_str = stdout.decode(errors="replace")
        stderr_str = stderr.decode(errors="replace")
        exit_code = proc.returncode

        # Log last 20 lines for observability
        stdout_tail = "\n".join(stdout_str.splitlines()[-20:])
        stderr_tail = "\n".join(stderr_str.splitlines()[-20:])

        if exit_code == 0:
            logger.info(
                "backup.success",
                env=env,
                exit_code=exit_code,
                stdout_tail=stdout_tail,
            )
            return {"success": True, "exit_code": exit_code, "stdout_tail": stdout_tail}
        logger.error(
            "backup.failed",
            env=env,
            exit_code=exit_code,
            stdout_tail=stdout_tail,
            stderr_tail=stderr_tail,
        )
        return {
            "success": False,
            "exit_code": exit_code,
            "stdout_tail": stdout_tail,
            "stderr_tail": stderr_tail,
        }

    except TimeoutError:
        logger.exception("backup.timeout", env=env, timeout_seconds=1800)
        if proc.returncode is None:
            proc.kill()
        return {
            "success": False,
            "exit_code": -1,
            "error": "Backup timed out after 30 minutes",
        }

    except Exception:
        logger.exception("backup.error", env=env)
        return {
            "success": False,
            "exit_code": -1,
            "error": "Unexpected error running backup",
        }
