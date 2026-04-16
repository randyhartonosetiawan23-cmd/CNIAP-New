"""
Policy Diff and Rollback Service.

Features:
1. Policy Diff - Show what changed before deployment
2. Deployment History - Track all deployments with snapshots
3. Rollback - Revert to previous policy state

Standards:
- OWASP ASVS V7.1: Audit logging
- Change management best practices
"""


import json
from datetime import UTC, datetime
from enum import StrEnum
from typing import TYPE_CHECKING, Any

from pydantic import BaseModel, Field
from sqlalchemy import select
from structlog import get_logger

from app.domains.policy.models.policy import PolicyRule

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("policy.history")


# ==============================================================================
# MODELS
# ==============================================================================


class DeploymentStatus(StrEnum):
    """Deployment status."""

    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    SUCCESS = "success"
    PARTIAL = "partial"  # Some targets succeeded
    FAILED = "failed"
    ROLLED_BACK = "rolled_back"


class PolicyChange(BaseModel):
    """Represents a single policy change."""

    policy_id: int
    policy_name: str
    change_type: str  # "added", "modified", "removed"
    old_value: dict[str, Any] | None = None
    new_value: dict[str, Any] | None = None


class PolicyDiff(BaseModel):
    """Diff between two policy states."""

    added: list[PolicyChange] = Field(default_factory=list)
    modified: list[PolicyChange] = Field(default_factory=list)
    removed: list[PolicyChange] = Field(default_factory=list)
    unchanged_count: int = 0

    @property
    def has_changes(self) -> bool:
        return bool(self.added or self.modified or self.removed)

    @property
    def total_changes(self) -> int:
        return len(self.added) + len(self.modified) + len(self.removed)


class DeploymentSnapshot(BaseModel):
    """Snapshot of policies at deployment time."""

    version: int
    timestamp: datetime
    deployed_by: str | None = None
    policies: list[dict[str, Any]]
    targets: list[str]
    status: DeploymentStatus = DeploymentStatus.PENDING
    diff: PolicyDiff | None = None
    error_message: str | None = None


# ==============================================================================
# HISTORY STORAGE (In-Memory for MVP, Redis/DB for production)
# ==============================================================================


class PolicyHistoryStorage:
    """
    Stores deployment history.

    MVP: In-memory storage (lost on restart)
    Production: Switch to Redis or database table
    """

    def __init__(self, max_history: int = 50) -> None:
        self._history: list[DeploymentSnapshot] = []
        self._max_history = max_history

    def add(self, snapshot: DeploymentSnapshot) -> None:
        """Add a deployment snapshot."""
        self._history.append(snapshot)
        # Trim old entries
        if len(self._history) > self._max_history:
            self._history = self._history[-self._max_history :]

    def get_latest(self) -> DeploymentSnapshot | None:
        """Get the most recent deployment."""
        return self._history[-1] if self._history else None

    def get_by_version(self, version: int) -> DeploymentSnapshot | None:
        """Get deployment by version number."""
        for snapshot in reversed(self._history):
            if snapshot.version == version:
                return snapshot
        return None

    def get_all(self, limit: int = 10) -> list[DeploymentSnapshot]:
        """Get recent deployments."""
        return list(reversed(self._history[-limit:]))

    def get_previous(self, current_version: int) -> DeploymentSnapshot | None:
        """Get the deployment before the given version."""
        for i, snapshot in enumerate(reversed(self._history)):
            if snapshot.version == current_version and i + 1 < len(self._history):
                return list(reversed(self._history))[i + 1]
        return None


# Singleton storage
_history_storage = PolicyHistoryStorage()


# ==============================================================================
# DIFF SERVICE
# ==============================================================================


class PolicyDiffService:
    """
    Computes differences between policy states.
    """

    def compute_diff(
        self,
        old_policies: list[dict[str, Any]],
        new_policies: list[dict[str, Any]],
    ) -> PolicyDiff:
        """
        Compute diff between old and new policy states.

        Args:
            old_policies: Previous policy list
            new_policies: Current policy list

        Returns:
            PolicyDiff with added, modified, removed changes
        """
        # Index by policy ID
        old_by_id = {p["id"]: p for p in old_policies}
        new_by_id = {p["id"]: p for p in new_policies}

        old_ids = set(old_by_id.keys())
        new_ids = set(new_by_id.keys())

        diff = PolicyDiff()

        # Added policies
        for pid in new_ids - old_ids:
            policy = new_by_id[pid]
            diff.added.append(
                PolicyChange(
                    policy_id=pid,
                    policy_name=policy.get("name", "unknown"),
                    change_type="added",
                    new_value=policy,
                ),
            )

        # Removed policies
        for pid in old_ids - new_ids:
            policy = old_by_id[pid]
            diff.removed.append(
                PolicyChange(
                    policy_id=pid,
                    policy_name=policy.get("name", "unknown"),
                    change_type="removed",
                    old_value=policy,
                ),
            )

        # Modified policies
        for pid in old_ids & new_ids:
            old_p = old_by_id[pid]
            new_p = new_by_id[pid]

            if self._policy_changed(old_p, new_p):
                diff.modified.append(
                    PolicyChange(
                        policy_id=pid,
                        policy_name=new_p.get("name", "unknown"),
                        change_type="modified",
                        old_value=old_p,
                        new_value=new_p,
                    ),
                )
            else:
                diff.unchanged_count += 1

        logger.info(
            "policy.diff.computed",
            added=len(diff.added),
            modified=len(diff.modified),
            removed=len(diff.removed),
            unchanged=diff.unchanged_count,
        )

        return diff

    def _policy_changed(
        self,
        old_policy: dict[str, Any],
        new_policy: dict[str, Any],
    ) -> bool:
        """Check if a policy has changed (ignoring non-critical fields)."""
        # Fields to compare
        compare_fields = [
            "name",
            "conditions",
            "effect",
            "priority",
            "is_active",
            "mode",
            "actions",
        ]

        for field in compare_fields:
            old_val = old_policy.get(field)
            new_val = new_policy.get(field)

            # Handle dict/list comparison
            if isinstance(old_val, (dict, list)) or isinstance(new_val, (dict, list)):
                if json.dumps(old_val, sort_keys=True) != json.dumps(
                    new_val,
                    sort_keys=True,
                ):
                    return True
            elif old_val != new_val:
                return True

        return False


# ==============================================================================
# ROLLBACK SERVICE
# ==============================================================================


class PolicyRollbackService:
    """
    Handles policy rollback operations.
    """

    def __init__(self) -> None:
        self.history = _history_storage
        self.diff_service = PolicyDiffService()

    async def preview_rollback(
        self,
        session: AsyncSession,
        target_version: int,
    ) -> dict[str, Any]:
        """
        Preview what would change if rolling back to a version.

        Args:
            session: Database session
            target_version: Version to rollback to

        Returns:
            Preview with diff information
        """
        # Get target snapshot
        target = self.history.get_by_version(target_version)
        if not target:
            return {
                "success": False,
                "error": f"Version {target_version} not found in history",
            }

        # Get current policies
        current_policies = await self._get_current_policies(session)

        # Compute diff
        diff = self.diff_service.compute_diff(
            old_policies=current_policies,
            new_policies=target.policies,
        )

        return {
            "success": True,
            "target_version": target_version,
            "target_timestamp": target.timestamp.isoformat(),
            "diff": diff.model_dump(),
            "warning": "This will revert all policy changes since this version",
        }

    async def execute_rollback(
        self,
        session: AsyncSession,
        target_version: int,
        executed_by: str,
    ) -> dict[str, Any]:
        """
        Execute rollback to a previous version.

        This restores the policy state from the snapshot.

        Args:
            session: Database session
            target_version: Version to rollback to
            executed_by: User performing rollback

        Returns:
            Rollback result
        """
        # Get target snapshot
        target = self.history.get_by_version(target_version)
        if not target:
            return {
                "success": False,
                "error": f"Version {target_version} not found",
            }

        logger.info(
            "policy.rollback.starting",
            target_version=target_version,
            executed_by=executed_by,
        )

        try:
            # Restore policies from snapshot
            restored_count = 0
            for policy_data in target.policies:
                policy = await session.get(PolicyRule, policy_data["id"])
                if policy:
                    # Update to snapshot state
                    policy.conditions = policy_data.get("conditions", {})
                    policy.effect = policy_data.get("effect")
                    policy.priority = policy_data.get("priority", 100)
                    policy.is_active = policy_data.get("is_active", True)
                    restored_count += 1

            await session.commit()

            # Record rollback in history
            new_snapshot = DeploymentSnapshot(
                version=target.version + 1000,  # Rollback versions are offset
                timestamp=datetime.now(UTC),
                deployed_by=executed_by,
                policies=target.policies,
                targets=["rollback"],
                status=DeploymentStatus.ROLLED_BACK,
            )
            self.history.add(new_snapshot)

            logger.info(
                "policy.rollback.success",
                target_version=target_version,
                restored_count=restored_count,
            )

            return {
                "success": True,
                "message": f"Rolled back to version {target_version}",
                "restored_policies": restored_count,
                "new_version": new_snapshot.version,
            }

        except Exception as e:
            await session.rollback()
            logger.exception(
                "policy.rollback.failed",
                target_version=target_version,
                error=str(e),
            )
            return {
                "success": False,
                "error": str(e),
            }

    async def _get_current_policies(
        self,
        session: AsyncSession,
    ) -> list[dict[str, Any]]:
        """Get current policy state as list of dicts."""
        stmt = (
            select(PolicyRule)
            .where(
                not PolicyRule.is_deleted,
            )
            .order_by(PolicyRule.priority)
        )

        result = await session.execute(stmt)
        policies = result.scalars().all()

        return [
            {
                "id": p.id,
                "name": p.name,
                "conditions": p.conditions,
                "effect": p.effect.value if p.effect else None,
                "priority": p.priority,
                "is_active": p.is_active,
                "mode": p.mode.value if hasattr(p, "mode") and p.mode else "enforce",
            }
            for p in policies
        ]


# Singleton instances
policy_diff_service = PolicyDiffService()
policy_rollback_service = PolicyRollbackService()


def get_history_storage() -> PolicyHistoryStorage:
    """Get the history storage singleton."""
    return _history_storage
