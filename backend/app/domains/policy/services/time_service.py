"""
Time-Based Policy Service.

Manages time-based access restrictions.
[SECURITY] Used by RADIUS to determine access.
"""

from __future__ import annotations

from datetime import time
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from structlog import get_logger

from app.domains.policy.models.time import (
    PolicyAction,
    PolicySchedule,
    TimeBasedPolicy,
)

logger = get_logger("service.time_policy")


class TimePolicyService:
    """
    Time-based policy management.

    Features:
    - Policy CRUD
    - User/group policy matching
    - Schedule templates
    """

    # ==========================================================================
    # POLICY CRUD
    # ==========================================================================

    async def create_policy(
        self,
        session: AsyncSession,
        *,
        name: str,
        start_time: time,
        end_time: time,
        days: list[str],
        action: PolicyAction = PolicyAction.ALLOW,
        target_groups: list[str] | None = None,
        target_users: list[str] | None = None,
        limit_upload: int | None = None,
        limit_download: int | None = None,
        priority: int = 100,
        created_by: str | None = None,
    ) -> TimeBasedPolicy:
        """Create a new time-based policy."""
        policy = TimeBasedPolicy(
            name=name,
            start_time=start_time,
            end_time=end_time,
            days_of_week=days,
            action=action,
            target_groups=target_groups or [],
            target_users=target_users or [],
            limit_upload_kbps=limit_upload,
            limit_download_kbps=limit_download,
            priority=priority,
            created_by=created_by,
        )

        session.add(policy)
        await session.commit()
        await session.refresh(policy)

        logger.info("time_policy.created", policy_id=policy.id, name=name)
        return policy

    async def get_policies(
        self,
        session: AsyncSession,
        *,
        active_only: bool = True,
    ) -> list[TimeBasedPolicy]:
        """Get all policies ordered by priority."""
        stmt = select(TimeBasedPolicy).order_by(TimeBasedPolicy.priority)
        if active_only:
            stmt = stmt.where(TimeBasedPolicy.is_active)

        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def get_policy(
        self,
        session: AsyncSession,
        policy_id: int,
    ) -> TimeBasedPolicy | None:
        """Get a specific policy."""
        return await session.get(TimeBasedPolicy, policy_id)

    async def update_policy(
        self,
        session: AsyncSession,
        policy_id: int,
        **updates: Any,
    ) -> TimeBasedPolicy | None:
        """Update a policy."""
        policy = await session.get(TimeBasedPolicy, policy_id)
        if not policy:
            return None

        for key, value in updates.items():
            if hasattr(policy, key) and value is not None:
                setattr(policy, key, value)

        session.add(policy)
        await session.commit()
        await session.refresh(policy)

        logger.info("time_policy.updated", policy_id=policy_id)
        return policy

    async def delete_policy(
        self,
        session: AsyncSession,
        policy_id: int,
    ) -> bool:
        """Soft-delete a policy."""
        policy = await session.get(TimeBasedPolicy, policy_id)
        if not policy:
            return False

        policy.is_active = False
        session.add(policy)
        await session.commit()

        logger.info("time_policy.deleted", policy_id=policy_id)
        return True

    # ==========================================================================
    # POLICY EVALUATION
    # ==========================================================================

    async def evaluate_access(
        self,
        session: AsyncSession,
        username: str,
        groups: list[str],
    ) -> dict[str, Any]:
        """
        Evaluate if user has access at current time.

        Returns:
            {
                "allowed": bool,
                "reason": str,
                "policy_id": int | None,
                "bandwidth_limit": {"upload": int, "download": int} | None
            }
        """
        policies = await self.get_policies(session, active_only=True)

        matching_policies = []

        for policy in policies:
            # Check if policy applies to this user
            if username in policy.target_users or any(
                g in policy.target_groups for g in groups
            ):
                matching_policies.append(policy)
            elif not policy.target_users and not policy.target_groups:
                # Policy applies to everyone
                matching_policies.append(policy)

        if not matching_policies:
            # No policies = allow by default
            return {
                "allowed": True,
                "reason": "no_matching_policy",
                "policy_id": None,
                "bandwidth_limit": None,
            }

        # Sort by priority and check current time
        matching_policies.sort(key=lambda p: p.priority)

        for policy in matching_policies:
            if policy.is_currently_active():
                if policy.action == PolicyAction.ALLOW:
                    return {
                        "allowed": True,
                        "reason": f"allowed_by:{policy.name}",
                        "policy_id": policy.id,
                        "bandwidth_limit": None,
                    }
                elif policy.action == PolicyAction.DENY:
                    return {
                        "allowed": False,
                        "reason": f"denied_by:{policy.name}",
                        "policy_id": policy.id,
                        "bandwidth_limit": None,
                    }
                elif policy.action == PolicyAction.LIMIT:
                    return {
                        "allowed": True,
                        "reason": f"limited_by:{policy.name}",
                        "policy_id": policy.id,
                        "bandwidth_limit": {
                            "upload": policy.limit_upload_kbps,
                            "download": policy.limit_download_kbps,
                        },
                    }

        # No active policy at current time = allow
        return {
            "allowed": True,
            "reason": "outside_policy_window",
            "policy_id": None,
            "bandwidth_limit": None,
        }

    # ==========================================================================
    # SCHEDULE TEMPLATES
    # ==========================================================================

    async def get_schedule_templates(
        self,
        session: AsyncSession,
    ) -> list[PolicySchedule]:
        """Get all schedule templates."""
        stmt = select(PolicySchedule).order_by(PolicySchedule.name)
        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def seed_default_schedules(
        self,
        session: AsyncSession,
    ) -> int:
        """
        Create default schedule templates if they don't exist.

        Returns number of templates created.
        """
        defaults = [
            {
                "name": "Business Hours",
                "description": "Monday-Friday 08:00-17:00",
                "start_time": time(8, 0),
                "end_time": time(17, 0),
                "days": ["monday", "tuesday", "wednesday", "thursday", "friday"],
            },
            {
                "name": "After Hours",
                "description": "Weekday evenings 17:00-08:00",
                "start_time": time(17, 0),
                "end_time": time(8, 0),
                "days": ["monday", "tuesday", "wednesday", "thursday", "friday"],
            },
            {
                "name": "Weekend",
                "description": "Saturday and Sunday all day",
                "start_time": time(0, 0),
                "end_time": time(23, 59),
                "days": ["saturday", "sunday"],
            },
            {
                "name": "24/7",
                "description": "Always active",
                "start_time": time(0, 0),
                "end_time": time(23, 59),
                "days": [
                    "monday",
                    "tuesday",
                    "wednesday",
                    "thursday",
                    "friday",
                    "saturday",
                    "sunday",
                ],
            },
        ]

        created = 0
        for template in defaults:
            # Check if exists
            stmt = select(PolicySchedule).where(PolicySchedule.name == template["name"])
            result = await session.execute(stmt)
            if result.scalar_one_or_none():
                continue

            schedule = PolicySchedule(
                name=template["name"],
                description=template["description"],
                start_time=template["start_time"],
                end_time=template["end_time"],
                days_of_week=template["days"],
                is_system=True,
            )
            session.add(schedule)
            created += 1

        if created > 0:
            await session.commit()
            logger.info("time_policy.schedules_seeded", count=created)

        return created


# Singleton
time_policy_service = TimePolicyService()
