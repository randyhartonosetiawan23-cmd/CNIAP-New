from datetime import UTC, datetime
from typing import TYPE_CHECKING

from sqlalchemy import func, text
from sqlmodel import select
from structlog import get_logger

from app.domains.identity.models.user_model import AdminUser
from app.domains.policy.models.policy import PolicyScope
from app.domains.policy.services.policy_service import policy_service
from app.domains.radius.models import RadAcct
from app.domains.radius.models.radius_utils import utcnow
from app.domains.radius.services.radius_coa_service import radius_coa_service
from app.domains.radius.services.radius_service import radius_service

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.quota")


class QuotaService:
    """
    Service for calculating usage and enforcing quotas via Policy Engine.
    """

    async def get_usage_metrics(
        self,
        session: AsyncSession,
        username: str,
    ) -> dict[str, int]:
        """
        Calculate usage metrics for a user:
        - daily_input, daily_output, daily_total (Today)
        - monthly_input, monthly_output, monthly_total (This Month)
        - daily_time (Seconds today)
        - monthly_time (Seconds this month)
        """
        now = datetime.now(tz=UTC)
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

        # Helper to query sum
        async def query_sum(start_time: datetime) -> tuple[int, int, int]:
            stmt = select(
                func.coalesce(func.sum(RadAcct.acctinputoctets), 0),
                func.coalesce(func.sum(RadAcct.acctoutputoctets), 0),
                func.coalesce(func.sum(RadAcct.acctsessiontime), 0),
            ).where(
                RadAcct.username == username,
                RadAcct.acctstarttime >= start_time,
            )
            res = await session.execute(stmt)
            return res.one()

        d_in, d_out, d_time = await query_sum(today_start)
        m_in, m_out, m_time = await query_sum(month_start)

        return {
            "Usage-Data-Daily-In": d_in,
            "Usage-Data-Daily-Out": d_out,
            "Usage-Data-Daily-Total": d_in + d_out,
            "Usage-Time-Daily": d_time,
            "Usage-Data-Monthly-In": m_in,
            "Usage-Data-Monthly-Out": m_out,
            "Usage-Data-Monthly-Total": m_in + m_out,
            "Usage-Time-Monthly": m_time,
        }

    async def enforce_quotas(self, session: AsyncSession) -> dict[str, int]:
        """
        Iterate over active users and enforce quota policies.
        Returns stats on actions taken.
        """
        # 1. Get distinct users active recently (e.g. last 24h) or all users?
        # For efficiency, check users who have accounting records today or active sessions
        # But monthly quota might apply to someone offline (prevent login).
        # For now, let's just check users with active sessions OR valid users in DB.
        # Checking ALL users might be slow if 10k users.
        # Strategy: Check users with 'active' sessions first (Priority).

        # Get active sessions
        active_stmt = (
            select(RadAcct.username).where(RadAcct.acctstoptime.is_(None)).distinct()
        )
        res = await session.execute(active_stmt)
        active_usernames = res.scalars().all()

        actions_taken = 0
        checked_count = 0

        for username in active_usernames:
            if not username:
                continue

            checked_count += 1

            # 2. Get Usage
            metrics = await self.get_usage_metrics(session, username)

            # 3. Build Context
            # Add existing attributes (Group, etc.) ?
            # Fetch user details to get groups
            user_details = await radius_service.get_user_details(session, username)
            groups = user_details.groups if user_details else []

            # Fetch Identity User for Department info
            # Assuming RADIUS username == Identity username
            dept = None
            stmt_identity = select(AdminUser).where(AdminUser.username == username)
            res_identity = await session.execute(stmt_identity)
            identity_user = res_identity.scalars().first()
            if identity_user:
                dept = identity_user.department

            context = {
                "User-Name": username,
                "Groups": groups,
                "Department": dept,
                **metrics,
            }

            # 4. Evaluate Policy (Accounting Scope)
            decision = await policy_service.evaluate_context(
                session,
                PolicyScope.ACCOUNTING,
                context,
            )

            # 5. Execute Actions
            if decision["actions"]:
                logger.info(
                    "quota.enforce.triggered",
                    username=username,
                    actions=decision["actions"],
                )
                actions_taken += 1
                await self._execute_actions(session, username, decision["actions"])

        return {"checked": checked_count, "actions_triggered": actions_taken}

    async def _execute_actions(
        self,
        session: AsyncSession,
        username: str,
        actions: list[dict],
    ) -> None:
        """
        Execute actions returned by Policy Engine.
        Supported:
        - disconnect: Send CoA disconnect
        - log: Log message
        """
        for action in actions:
            act_type = action.get("type", "log")

            if act_type == "disconnect":
                # Need NAS IP? If not in context, we might need to find active session
                # Find active session for this user
                # We can mass disconnect all sessions for this user
                await radius_coa_service.disconnect_user(session, username)

            elif act_type == "log":
                msg = action.get("message", "Quota Policy Triggered")
                logger.info("quota.policy_log", username=username, message=msg)

            elif act_type == "change_group":
                new_groups = action.get("groups", [])
                if new_groups:
                    from app.domains.radius.schemas.radius_user import RadiusUserUpdate

                    # Need updated_by. Use 'system'
                    update_data = RadiusUserUpdate(groups=new_groups)
                    await radius_service.update_user(
                        session,
                        username=username,
                        user_in=update_data,
                        updated_by="system-quota",
                    )
                    # Also need to disconnect so they reconnect with new profile?
                    # Or CoA (CoA can't easily change group without re-auth, unless we send new attributes live)
                    # For now, disconnect to force re-auth
                    await radius_coa_service.disconnect_user(session, username)

    async def reconcile_stale_sessions(
        self,
        session: AsyncSession,
        stale_threshold_minutes: int = 60,
    ) -> int:
        """
        Close sessions that have 'ghosted' (no update for long time).
        Useful for cleanup after NAS reboot or network failures.
        """
        from sqlalchemy import update

        utcnow()
        # threshold = now - stale_threshold_minutes
        # Using simple timedelta logic (conceptual for now as utcnow returns db 'now()')
        # We'll use a raw SQL expression for the time comparison if needed,
        # but for robustness:

        stmt = (
            update(RadAcct)
            .where(
                RadAcct.acctstoptime.is_(None),
                RadAcct.acctupdatetime
                < text(f"now() - interval '{stale_threshold_minutes} minutes'"),
            )
            .values(
                acctstoptime=text("now()"),
                acctterminatecause="Stale-Session-Cleanup",
            )
        )
        res = await session.execute(stmt)
        count = res.rowcount
        if count > 0:
            await session.commit()
            logger.info("quota.reconcile_stale.success", cleaned_count=count)
        return count

    # Future: 'block_user', 'change_group', etc.


quota_service = QuotaService()
