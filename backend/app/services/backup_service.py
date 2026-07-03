"""Database Backup Service
=======================
PostgreSQL database backup using pg_dump.

This service handles database-level backups, distinct from device configuration
backups handled by app.domains.automation.services.backup_service.

For device configuration backups, see:
    app.domains.automation.services.backup_service.DeviceConfigBackupService
"""

import asyncio
import hashlib
import os
import tempfile
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from structlog import get_logger

from app.core.config import settings

logger = get_logger("service.database_backup")

_DIRECT_BACKUP_ENABLED_VALUES = {"1", "true", "yes", "on"}


def _direct_in_app_backup_enabled() -> bool:
    """Return whether worker-local pg_dump backups are explicitly enabled.

    Production deployments should run database backups through the host-level
    guarded wrapper (/usr/local/bin/backup_with_guard.sh). The worker-local
    fallback cannot coordinate with TimescaleDB compression scheduling and can
    reintroduce backup+compression I/O contention.
    """
    return (
        os.getenv("ALLOW_IN_APP_DB_BACKUP", "").strip().lower()
        in _DIRECT_BACKUP_ENABLED_VALUES
    )

# [SEC] S108: Use configurable path instead of hardcoded /tmp
_BACKUP_DIR_ENV = os.getenv("BACKUP_DIR")
BACKUP_DIR = (
    Path(_BACKUP_DIR_ENV)
    if _BACKUP_DIR_ENV
    else Path(getattr(settings, "BACKUP_DIR", tempfile.gettempdir()) or tempfile.gettempdir())
    / "backups"
)


class DatabaseBackupService:
    """PostgreSQL Database Backup Service.

    Handles pg_dump based database snapshots for disaster recovery.
    """

    def __init__(self) -> None:
        BACKUP_DIR.mkdir(parents=True, exist_ok=True)

    async def create_db_snapshot(self) -> dict[str, Any]:
        """Create a PostgreSQL database snapshot using pg_dump.
        """
        if not _direct_in_app_backup_enabled():
            reason = (
                "Direct in-app pg_dump is disabled; use "
                "/usr/local/bin/backup_with_guard.sh on the Docker host"
            )
            logger.warning(
                "backup.deferred.direct_pg_dump_disabled",
                reason=reason,
                backup_dir=str(BACKUP_DIR),
            )
            return {"status": "deferred", "reason": reason}

        timestamp = datetime.now(tz=UTC).strftime("%Y%m%d_%H%M%S")
        filename = f"backup_{settings.POSTGRES_DB}_{timestamp}.dump"
        filepath = BACKUP_DIR / filename

        # PGPASSWORD env var is unsafe, but for MVP/Docker usually easiest.
        # Better to use .pgpass file.
        # Assuming pg_dump is available in the container.

        cmd = [
            "pg_dump",
            "-h",
            os.getenv("POSTGRES_BACKUP_SERVER", settings.POSTGRES_SERVER),
            "-p",
            os.getenv("POSTGRES_BACKUP_PORT", str(settings.POSTGRES_PORT)),
            "-U",
            settings.POSTGRES_USER,
            "-d",
            settings.POSTGRES_DB,
            "-Fc",
            "-Z",
            "6",
            "-f",
            str(filepath),
        ]

        env = {
            **os.environ,
            "PGPASSWORD": settings.POSTGRES_PASSWORD.get_secret_value(),
            "PGSSLMODE": settings.POSTGRES_SSL_MODE,
        }

        try:
            process = await asyncio.create_subprocess_exec(
                *cmd,
                env=env,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
            _stdout, stderr = await process.communicate()

            if process.returncode != 0:
                logger.error("Backup failed: %s", stderr.decode())
                return {"status": "error", "error": stderr.decode()}

            hasher = hashlib.sha256()
            with filepath.open("rb") as backup_file:
                for chunk in iter(lambda: backup_file.read(1024 * 1024), b""):
                    hasher.update(chunk)
            digest = hasher.hexdigest()
            checksum_path = filepath.with_suffix(filepath.suffix + ".sha256")
            checksum_path.write_text(f"{digest}  {filepath.name}\n", encoding="utf-8")

            size_mb = filepath.stat().st_size / (1024 * 1024)
            logger.info("Backup created: %s (%.2f MB)", filename, size_mb)

            return {
                "status": "success",
                "filename": filename,
                "path": str(filepath),
                "checksum": digest,
                "checksum_path": str(checksum_path),
                "size_mb": round(size_mb, 2),
                "created_at": timestamp,
            }

        except Exception as e:
            logger.exception("Backup exception")
            return {"status": "error", "error": str(e)}

    def list_backups(self) -> list[dict[str, Any]]:
        """List available backups."""
        backups = []
        for f in BACKUP_DIR.glob("backup_*.sql"):
            backups.append(
                {
                    "filename": f.name,
                    "size_mb": round(f.stat().st_size / (1024 * 1024), 2),
                    "created_at": datetime.fromtimestamp(
                        f.stat().st_ctime,
                        tz=UTC,
                    ).isoformat(),
                },
            )
        return sorted(backups, key=lambda x: x["created_at"], reverse=True)


backup_service = DatabaseBackupService()
# Alias for backward compatibility
database_backup_service = backup_service
