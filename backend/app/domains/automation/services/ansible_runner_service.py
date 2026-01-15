"""
Ansible Runner Service - Local Playbook Execution.

Provides local Ansible execution WITHOUT requiring AWX:
- Hybrid approach: Nornir for simple tasks, Ansible for complex playbooks
- Uses ansible-runner library for programmatic execution
- Stores results in database for audit trail

Standards:
- OWASP ASVS V7.1: Audit logging
- Zero Trust: Credential isolation
"""

from __future__ import annotations

import asyncio
import json
import os
import tempfile
from datetime import UTC, datetime
from pathlib import Path
from typing import TYPE_CHECKING, Any
from uuid import uuid4

from structlog import get_logger

from app.core.config import BASE_DIR

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("automation.ansible_runner")

# Paths
ANSIBLE_BASE_DIR = BASE_DIR / "ansible"
PLAYBOOKS_DIR = ANSIBLE_BASE_DIR / "playbooks"
INVENTORY_SCRIPT = ANSIBLE_BASE_DIR / "inventory" / "cniap_inventory.py"


class AnsibleJobResult:
    """Result of an Ansible job execution."""

    def __init__(
        self,
        job_id: str,
        status: str,
        rc: int,
        stdout: str = "",
        stderr: str = "",
        stats: dict | None = None,
    ):
        self.job_id = job_id
        self.status = status  # "successful", "failed", "canceled"
        self.rc = rc  # Return code
        self.stdout = stdout
        self.stderr = stderr
        self.stats = stats or {}
        self.timestamp = datetime.now(UTC)

    def to_dict(self) -> dict[str, Any]:
        return {
            "job_id": self.job_id,
            "status": self.status,
            "rc": self.rc,
            "stdout": self.stdout[:5000] if self.stdout else "",  # Truncate for DB
            "stderr": self.stderr[:2000] if self.stderr else "",
            "stats": self.stats,
            "timestamp": self.timestamp.isoformat(),
        }


class AnsibleRunnerService:
    """
    Local Ansible execution service.

    This service runs Ansible playbooks locally using ansible-runner,
    without requiring AWX/Ansible Tower.

    Use cases:
    - Config backup (multi-vendor)
    - Firmware upgrade with pre/post checks
    - Compliance audits (STIG, CIS)
    - Disaster recovery
    """

    def __init__(self, session: AsyncSession | None = None):
        self.session = session
        self._runner_available = self._check_runner()

    def _check_runner(self) -> bool:
        """Check if ansible-runner is available."""
        try:
            import ansible_runner  # noqa: F401

            return True
        except ImportError:
            logger.warning(
                "ansible_runner.not_available",
                hint="Install with: pip install ansible-runner",
            )
            return False

    @property
    def is_available(self) -> bool:
        return self._runner_available

    async def run_playbook(
        self,
        playbook: str,
        extra_vars: dict[str, Any] | None = None,
        limit: str | None = None,
        tags: list[str] | None = None,
        check_mode: bool = False,
    ) -> AnsibleJobResult:
        """
        Run an Ansible playbook.

        Args:
            playbook: Playbook filename (e.g., "backup_config.yml")
            extra_vars: Extra variables to pass to playbook
            limit: Limit hosts pattern
            tags: Tags to run
            check_mode: Dry run (--check)

        Returns:
            AnsibleJobResult with execution details
        """
        if not self._runner_available:
            return AnsibleJobResult(
                job_id=str(uuid4()),
                status="failed",
                rc=1,
                stderr="ansible-runner not installed",
            )

        job_id = str(uuid4())[:8]
        playbook_path = PLAYBOOKS_DIR / playbook

        if not playbook_path.exists():
            return AnsibleJobResult(
                job_id=job_id,
                status="failed",
                rc=1,
                stderr=f"Playbook not found: {playbook}",
            )

        logger.info(
            "ansible.playbook.starting",
            job_id=job_id,
            playbook=playbook,
            limit=limit,
            check_mode=check_mode,
        )

        # Run in thread pool to not block
        result = await asyncio.get_event_loop().run_in_executor(
            None,
            self._run_playbook_sync,
            job_id,
            playbook_path,
            extra_vars or {},
            limit,
            tags or [],
            check_mode,
        )

        return result

    def _run_playbook_sync(
        self,
        job_id: str,
        playbook_path: Path,
        extra_vars: dict,
        limit: str | None,
        tags: list[str],
        check_mode: bool,
    ) -> AnsibleJobResult:
        """Synchronous playbook execution."""
        import ansible_runner

        # Create temp directory for runner artifacts
        with tempfile.TemporaryDirectory(prefix=f"ansible_{job_id}_") as tmpdir:
            # Prepare extravars file
            extravars_path = Path(tmpdir) / "extravars.json"
            with extravars_path.open("w") as f:
                json.dump(extra_vars, f)

            # Build cmdline args
            cmdline = []
            if limit:
                cmdline.extend(["--limit", limit])
            if tags:
                cmdline.extend(["--tags", ",".join(tags)])
            if check_mode:
                cmdline.append("--check")

            # Set environment for API access
            env = os.environ.copy()
            env["CNIAP_API_URL"] = "http://backend:8000"

            try:
                # Run Ansible
                runner = ansible_runner.run(
                    playbook=str(playbook_path),
                    inventory=str(INVENTORY_SCRIPT),
                    extravars=extra_vars,
                    cmdline=" ".join(cmdline) if cmdline else None,
                    quiet=True,
                    envvars=env,
                    artifact_dir=tmpdir,
                )

                # Collect results
                status = "successful" if runner.rc == 0 else "failed"
                stats = runner.stats if hasattr(runner, "stats") else {}

                # Collect stdout
                stdout_lines = []
                for event in runner.events:
                    if event.get("stdout"):
                        stdout_lines.append(event["stdout"])

                logger.info(
                    "ansible.playbook.completed",
                    job_id=job_id,
                    status=status,
                    rc=runner.rc,
                )

                return AnsibleJobResult(
                    job_id=job_id,
                    status=status,
                    rc=runner.rc,
                    stdout="\n".join(stdout_lines),
                    stderr=runner.stderr.read() if runner.stderr else "",
                    stats=stats,
                )

            except Exception as e:
                logger.exception("ansible.playbook.error", job_id=job_id)
                return AnsibleJobResult(
                    job_id=job_id,
                    status="failed",
                    rc=1,
                    stderr=str(e),
                )

    # =========================================================================
    # CONVENIENCE METHODS FOR COMMON PLAYBOOKS
    # =========================================================================

    async def backup_configs(
        self,
        device_pattern: str | None = None,
        backup_type: str = "running",
    ) -> AnsibleJobResult:
        """
        Run config backup playbook.

        Args:
            device_pattern: Limit to specific devices (e.g., "vendor_cisco")
            backup_type: "running" or "startup"
        """
        return await self.run_playbook(
            playbook="backup_config.yml",
            extra_vars={
                "backup_type": backup_type,
                "backup_timestamp": datetime.now(UTC).isoformat(),
            },
            limit=device_pattern,
        )

    async def upgrade_firmware(
        self,
        device_name: str,
        firmware_version: str,
        pre_check: bool = True,
        post_check: bool = True,
    ) -> AnsibleJobResult:
        """
        Run firmware upgrade playbook.

        Args:
            device_name: Target device
            firmware_version: Target version
            pre_check: Run pre-upgrade checks
            post_check: Run post-upgrade validation
        """
        return await self.run_playbook(
            playbook="upgrade_firmware.yml",
            extra_vars={
                "target_device": device_name,
                "firmware_version": firmware_version,
                "run_pre_check": pre_check,
                "run_post_check": post_check,
            },
            limit=device_name,
        )

    async def run_compliance_audit(
        self,
        vendor: str | None = None,
        generate_report: bool = True,
    ) -> AnsibleJobResult:
        """
        Run compliance audit playbook.

        Args:
            vendor: Filter by vendor
            generate_report: Generate compliance report
        """
        limit = f"vendor_{vendor}" if vendor else None

        return await self.run_playbook(
            playbook="compliance_audit.yml",
            extra_vars={
                "generate_report": generate_report,
                "audit_timestamp": datetime.now(UTC).isoformat(),
            },
            limit=limit,
        )


# Singleton instance
ansible_runner_service = AnsibleRunnerService()


async def get_ansible_runner_service(session: AsyncSession) -> AnsibleRunnerService:
    """Get AnsibleRunnerService with session."""
    return AnsibleRunnerService(session)
