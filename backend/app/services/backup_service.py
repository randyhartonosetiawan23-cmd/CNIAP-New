"""
Database Backup Service
=======================
PostgreSQL database backup using pg_dump.

This service handles database-level backups, distinct from device configuration
backups handled by app.domains.automation.services.backup_service.

For device configuration backups, see:
    app.domains.automation.services.backup_service.DeviceConfigBackupService
"""

import asyncio
import tempfile
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from structlog import get_logger

from app.core.config import settings

logger = get_logger("service.database_backup")

# [SEC] S108: Use configurable path instead of hardcoded /tmp
BACKUP_DIR = (
    Path(
        getattr(settings, "BACKUP_DIR", tempfile.gettempdir()) or tempfile.gettempdir(),
    )
    / "backups"
)


class DatabaseBackupService:
    """
    PostgreSQL Database Backup Service.

    Handles pg_dump based database snapshots for disaster recovery.
    """

    def __init__(self) -> None:
        BACKUP_DIR.mkdir(parents=True, exist_ok=True)

    async def create_db_snapshot(self) -> dict[str, Any]:
        """
        Create a PostgreSQL database snapshot using pg_dump.
        """
        timestamp = datetime.now(tz=UTC).strftime("%Y%m%d_%H%M%S")
        filename = f"backup_{settings.POSTGRES_DB}_{timestamp}.sql"
        filepath = BACKUP_DIR / filename

        # PGPASSWORD env var is unsafe, but for MVP/Docker usually easiest.
        # Better to use .pgpass file.
        # Assuming pg_dump is available in the container.

        cmd = [
            "pg_dump",
            "-h",
            settings.POSTGRES_SERVER,
            "-U",
            settings.POSTGRES_USER,
            "-d",
            settings.POSTGRES_DB,
            "-f",
            str(filepath),
        ]

        env = {"PGPASSWORD": settings.POSTGRES_PASSWORD.get_secret_value()}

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

            size_mb = filepath.stat().st_size / (1024 * 1024)
            logger.info("Backup created: %s (%.2f MB)", filename, size_mb)

            return {
                "status": "success",
                "filename": filename,
                "path": str(filepath),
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
