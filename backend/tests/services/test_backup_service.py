from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest
from app.services.backup_service import DatabaseBackupService


@pytest.fixture
def mock_settings():
    with patch("app.services.backup_service.settings") as mock_settings:
        mock_settings.POSTGRES_SERVER = "localhost"
        mock_settings.POSTGRES_USER = "testuser"
        mock_settings.POSTGRES_DB = "testdb"
        mock_settings.POSTGRES_PASSWORD.get_secret_value.return_value = "secret"
        yield mock_settings


@pytest.fixture
def service():
    return DatabaseBackupService()


@pytest.mark.asyncio
async def test_create_db_snapshot_success(service, mock_settings, tmp_path):
    # Mock BACKUP_DIR to use tmp_path
    with patch("app.services.backup_service.BACKUP_DIR", tmp_path):
        # Mock subprocess
        mock_process = AsyncMock()
        mock_process.communicate.return_value = (b"", b"")
        mock_process.returncode = 0

        with patch(
            "asyncio.create_subprocess_exec",
            return_value=mock_process,
        ) as mock_exec:
            # We need to simulate the file existing for stat().
            # But we don't know the exact name yet because it has a timestamp.
            # We can just create a file that matches the pattern *or*
            # we can run the service and if it fails on stat, we accept that logic reached there.

            # Better: In Unit Test, we can mock Path.stat using patch on the class usage?
            # Or just let it write to tmp_path?
            # The issue is pg_dump isn't running to write the file.
            # So we must create a dummy file.

            # Let's use side_effect to capture the filepath and touch it.
            def side_effect(*args, **kwargs):
                # args: pg_dump, ..., -f, filepath
                filepath = args[-1]
                Path(filepath).touch()
                return mock_process

            mock_exec.side_effect = side_effect

            result = await service.create_db_snapshot()

            assert result["status"] == "success"
            assert result["filename"].startswith("backup_testdb_")
            assert result["size_mb"] == 0.0  # Empty touch file


@pytest.mark.asyncio
async def test_create_db_snapshot_failure(service, mock_settings, tmp_path):
    with patch("app.services.backup_service.BACKUP_DIR", tmp_path):
        mock_process = AsyncMock()
        mock_process.communicate.return_value = (
            b"",
            b"pg_dump: error: connection to server failed",
        )
        mock_process.returncode = 1

        with patch("asyncio.create_subprocess_exec", return_value=mock_process):
            result = await service.create_db_snapshot()
            assert result["status"] == "error"
            assert "connection to server failed" in result["error"]


@pytest.mark.asyncio
async def test_create_db_snapshot_exception(service, mock_settings):
    with patch(
        "asyncio.create_subprocess_exec",
        side_effect=Exception("Unexpected boom"),
    ):
        result = await service.create_db_snapshot()
        assert result["status"] == "error"
        assert "Unexpected boom" in result["error"]


def test_list_backups(service, tmp_path):
    # Create dummy backup files
    (tmp_path / "backup_1.sql").touch()
    (tmp_path / "backup_2.sql").touch()
    (tmp_path / "notes.txt").touch()  # Should be ignored

    with patch("app.services.backup_service.BACKUP_DIR", tmp_path):
        backups = service.list_backups()
        assert len(backups) == 2
        names = [b["filename"] for b in backups]
        assert "backup_1.sql" in names
        assert "backup_2.sql" in names
        assert "notes.txt" not in names
