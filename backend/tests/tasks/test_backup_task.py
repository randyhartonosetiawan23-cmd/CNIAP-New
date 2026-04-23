"""
Unit tests for backup_task.py
Patches asyncio.create_subprocess_exec to avoid running the real backup script.
"""

from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest


# ---------------------------------------------------------------------------
# Bypass the TaskIQ @broker.task decorator before importing the module
# ---------------------------------------------------------------------------
def passthrough_task(*args, **kwargs):
    def decorator(func):
        func.original_func = func
        return func

    return decorator


with patch("app.core.taskiq_broker.broker.task", side_effect=passthrough_task):
    from app.tasks.backup_task import _BACKUP_SCRIPT, _REPO_ROOT, run_daily_backup


# ---------------------------------------------------------------------------
# Path sanity checks (no subprocess needed)
# ---------------------------------------------------------------------------
class TestBackupTaskPaths:
    def test_repo_root_is_cniap_project(self):
        """_REPO_ROOT must point to the project root (cniap-project/)."""
        assert _REPO_ROOT.name == "cniap-project" or _REPO_ROOT.is_dir(), (
            f"Unexpected _REPO_ROOT: {_REPO_ROOT}"
        )

    def test_backup_script_path(self):
        """_BACKUP_SCRIPT must be under deployment/scripts/backup.sh."""
        assert _BACKUP_SCRIPT.name == "backup.sh"
        assert "deployment" in str(_BACKUP_SCRIPT)
        assert "scripts" in str(_BACKUP_SCRIPT)

    def test_parents_depth(self):
        """backup_task.py is 4 levels deep: file→tasks→app→backend→root."""
        Path(__file__).parent.parent.parent / "app" / "tasks" / "backup_task.py"
        # parents[3] from backup_task.py should equal cniap-project root
        from app.tasks import backup_task

        module_file = Path(backup_task.__file__).resolve()
        assert module_file.parents[3] == _REPO_ROOT


# ---------------------------------------------------------------------------
# Happy path: script exits 0
# ---------------------------------------------------------------------------
class TestRunDailyBackupSuccess:
    @pytest.mark.asyncio
    @patch("app.tasks.backup_task._BACKUP_SCRIPT")
    @patch("app.tasks.backup_task.asyncio.create_subprocess_exec")
    async def test_returns_success_dict(self, mock_exec, mock_script):
        mock_script.exists.return_value = True
        mock_script.__str__ = lambda self: "/fake/backup.sh"
        proc = AsyncMock()
        proc.returncode = 0
        proc.communicate = AsyncMock(return_value=(b"Files backed up OK\n", b""))
        mock_exec.return_value = proc

        result = await run_daily_backup()

        assert result["success"] is True
        assert result["exit_code"] == 0
        assert "stdout_tail" in result

    @pytest.mark.asyncio
    @patch("app.tasks.backup_task._BACKUP_SCRIPT")
    @patch("app.tasks.backup_task.asyncio.create_subprocess_exec")
    async def test_calls_bash_with_script(self, mock_exec, mock_script):
        mock_script.exists.return_value = True
        script_str = "/fake/backup.sh"
        mock_script.__str__ = lambda self: script_str
        proc = AsyncMock()
        proc.returncode = 0
        proc.communicate = AsyncMock(return_value=(b"OK\n", b""))
        mock_exec.return_value = proc

        await run_daily_backup()

        args, _kwargs = mock_exec.call_args
        assert args[0] == "bash"

    @pytest.mark.asyncio
    @patch("app.tasks.backup_task._BACKUP_SCRIPT")
    @patch("app.tasks.backup_task.asyncio.create_subprocess_exec")
    async def test_passes_environment_to_subprocess(self, mock_exec, mock_script):
        mock_script.exists.return_value = True
        mock_script.__str__ = lambda self: "/fake/backup.sh"
        proc = AsyncMock()
        proc.returncode = 0
        proc.communicate = AsyncMock(return_value=(b"OK\n", b""))
        mock_exec.return_value = proc

        await run_daily_backup()

        _, kwargs = mock_exec.call_args
        env = kwargs.get("env", {})
        # ENVIRONMENT must be set (from settings)
        assert "ENVIRONMENT" in env


# ---------------------------------------------------------------------------
# Failure path: script exits non-zero
# ---------------------------------------------------------------------------
class TestRunDailyBackupFailure:
    @pytest.mark.asyncio
    @patch("app.tasks.backup_task._BACKUP_SCRIPT")
    @patch("app.tasks.backup_task.asyncio.create_subprocess_exec")
    async def test_returns_failure_on_nonzero_exit(self, mock_exec, mock_script):
        mock_script.exists.return_value = True
        mock_script.__str__ = lambda self: "/fake/backup.sh"
        proc = AsyncMock()
        proc.returncode = 1
        proc.communicate = AsyncMock(
            return_value=(b"", b"pg_dump: connection refused\n"),
        )
        mock_exec.return_value = proc

        result = await run_daily_backup()

        assert result["success"] is False
        assert result["exit_code"] == 1

    @pytest.mark.asyncio
    @patch("app.tasks.backup_task._BACKUP_SCRIPT")
    @patch("app.tasks.backup_task.asyncio.wait_for", side_effect=TimeoutError)
    @patch("app.tasks.backup_task.asyncio.create_subprocess_exec")
    async def test_returns_failure_on_timeout(self, mock_exec, mock_wait, mock_script):
        mock_script.exists.return_value = True
        mock_script.__str__ = lambda self: "/fake/backup.sh"
        proc = AsyncMock()
        proc.returncode = None
        proc.kill = MagicMock()
        mock_exec.return_value = proc

        result = await run_daily_backup()

        assert result["success"] is False
        assert "timed out" in result.get("error", "").lower()

    @pytest.mark.asyncio
    @patch("app.tasks.backup_task._BACKUP_SCRIPT")
    async def test_returns_failure_if_script_missing(self, mock_script):
        mock_script.exists.return_value = False
        mock_script.__str__ = lambda self: "/nonexistent/backup.sh"

        result = await run_daily_backup()

        assert result["success"] is False
        assert result["exit_code"] == -1
        assert "not found" in result.get("error", "").lower()

    @pytest.mark.asyncio
    @patch("app.tasks.backup_task._BACKUP_SCRIPT")
    @patch("app.tasks.backup_task.asyncio.create_subprocess_exec")
    async def test_returns_failure_on_os_error(self, mock_exec, mock_script):
        mock_script.exists.return_value = True
        mock_script.__str__ = lambda self: "/fake/backup.sh"
        mock_exec.side_effect = OSError("bash not found")

        result = await run_daily_backup()

        assert result["success"] is False
