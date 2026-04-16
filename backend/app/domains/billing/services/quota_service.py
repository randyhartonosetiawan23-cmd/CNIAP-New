from datetime import UTC, datetime
from typing import TYPE_CHECKING

from sqlalchemy import func, select
from structlog import get_logger

from app.domains.radius.models.radius_models import RadAcct, RadCheck

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.billing.quota")


class QuotaService:
    async def check_usage_and_alert(
        self,
        session: AsyncSession,
        threshold_percent: int = 80,
    ) -> int:
        """
        Check all users for usage > threshold and trigger alert.
        Returns number of alerts triggered.
        """
        # 1. Get users with limits (Max-Octets or Max-Daily-Octets)
        # Assuming Max-Octets for simplicity (All-time or Monthly reset)
        stmt = select(RadCheck).where(RadCheck.attribute == "Max-Octets")
        res = await session.execute(stmt)
        users_with_limits = res.scalars().all()

        alerts_sent = 0
        for user_limit in users_with_limits:
            limit_bytes = int(user_limit.value)
            username = user_limit.username

            # 2. Calculate usage (Input + Output)
            # For "Monthly", we typically sum RadAcct from 1st of month.
            now = datetime.now(tz=UTC)
            start_of_month = now.replace(
                day=1,
                hour=0,
                minute=0,
                second=0,
                microsecond=0,
            )

            usage_stmt = (
                select(
                    func.sum(RadAcct.acctinputoctets),
                    func.sum(RadAcct.acctoutputoctets),
                )
                .where(RadAcct.username == username)
                .where(RadAcct.acctstarttime >= start_of_month)
            )
            usage_res = await session.execute(usage_stmt)
            cin, cout = usage_res.first() or (0, 0)
            total_usage = (cin or 0) + (cout or 0)

            # 3. Check Threshold
            if limit_bytes > 0:
                percent = (total_usage / limit_bytes) * 100
                if percent >= threshold_percent:
                    logger.info(
                        "quota.alert.triggered",
                        username=username,
                        usage_mb=total_usage / 1024 / 1024,
                        limit_mb=limit_bytes / 1024 / 1024,
                        percent=percent,
                    )
                    # [IMPLEMENTED] Trigger Notification Service
                    from app.tasks.notifications import send_quota_warning_task

                    await send_quota_warning_task.kiq(
                        username=username,
                        usage_mb=round(total_usage / 1024 / 1024, 2),
                        limit_mb=round(limit_bytes / 1024 / 1024, 2),
                        percent=round(percent, 2),
                        channels=["telegram"],
                    )
                    alerts_sent += 1

        return alerts_sent

    async def reset_quotas(self, session: AsyncSession, period: str = "monthly") -> int:
        """
        Reset quota counters (if we stored them explicitly).
        For standard SQL accounting, this might just mean logging a reset event or archiving old logs.
        """
        logger.info("quota.reset.start", period=period)
        # Implementation depends on strategy.
        # If relying on 'acctstarttime >= start_of_month' queries, no DB reset needed.
        # Just notify users "New billing cycle started".
        return 0


quota_service = QuotaService()
