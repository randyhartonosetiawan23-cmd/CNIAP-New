from datetime import UTC, datetime
from typing import TYPE_CHECKING

from sqlalchemy import func, select

from app.domains.academic.models.graduate_model import GraduateRule, GraduateRuleStatus
from app.domains.academic.models.profile import AcademicProfile
from app.domains.radius.models.radius_models import RadCheck

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


class GraduateService:
    async def preview_affected_users(
        self,
        session: AsyncSession,
        batch_year: int,
    ) -> dict:
        """
        Preview how many users would be affected by this batch year.
        """
        stmt = select(func.count(AcademicProfile.username)).where(
            AcademicProfile.batch_year == batch_year,
        )
        count = (await session.execute(stmt)).scalar() or 0

        # Get sample users (top 5)
        stmt_users = (
            select(AcademicProfile)
            .where(AcademicProfile.batch_year == batch_year)
            .limit(5)
        )
        users = (await session.execute(stmt_users)).scalars().all()

        return {"affected_count": count, "sample_users": [u.username for u in users]}

    async def execute_rule(self, session: AsyncSession, rule_id: str) -> dict:
        """
        Execute the deactivation rule.
        Set 'Simultaneous-Use' := 0 for all users in the batch.
        """
        rule = await session.get(GraduateRule, rule_id)
        if not rule:
            msg = "Rule not found"
            raise ValueError(msg)

        if rule.status == GraduateRuleStatus.PROCESSED:
            msg = "Rule already processed"
            raise ValueError(msg)

        # 1. Get targeted usernames
        stmt = select(AcademicProfile.username).where(
            AcademicProfile.batch_year == rule.target_batch_year,
        )
        usernames = (await session.execute(stmt)).scalars().all()

        if not usernames:
            rule.status = GraduateRuleStatus.PROCESSED
            rule.affected_count = 0
            rule.executed_at = datetime.now(tz=UTC)
            await session.commit()
            return {"count": 0, "status": "No users found"}

        # 2. Bulk Update/Insert RadCheck
        # We want to force Simultaneous-Use = 0.
        # Strategy: Delete existing Simultaneous-Use check if exists, then insert new one.
        # Or just use "Auth-Type := Reject" ?
        # "Simultaneous-Use := 0" is safer as it keeps the account technically "valid" but unusable.

        # For simplicity and performance, we'll iterate and upsert.
        # In a massive system, raw SQL update would be better.

        count = 0
        for username in usernames:
            # Check if exists
            stmt_chk = select(RadCheck).where(
                RadCheck.username == username,
                RadCheck.attribute == "Simultaneous-Use",
            )
            existing = (await session.execute(stmt_chk)).scalars().first()

            if existing:
                existing.value = "0"
                session.add(existing)
            else:
                new_check = RadCheck(
                    username=username,
                    attribute="Simultaneous-Use",
                    op=":=",
                    value="0",
                )
                session.add(new_check)
            count += 1

        # 3. Update Rule Status
        rule.status = GraduateRuleStatus.PROCESSED
        rule.affected_count = count
        rule.executed_at = datetime.now(tz=UTC)
        session.add(rule)

        await session.commit()
        return {"count": count, "status": "executed"}


graduate_service = GraduateService()
