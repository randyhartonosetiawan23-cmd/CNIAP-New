from datetime import UTC, datetime
import warnings
from collections.abc import Mapping


async def _exec_raw(
    session: "AsyncSession",
    statement,
    params: Mapping[str, object] | None = None,
):
    """Execute raw SQL via connection, bypassing SQLModel ORM warning."""
    conn = await session.connection()
    if params is not None:
        return await conn.execute(statement, params)
    return await conn.execute(statement)


async def _exec_model(session, statement):
    """Return scalar/model results across SQLModel and SQLAlchemy async sessions."""
    if hasattr(session, "exec"):
        return await session.exec(statement)
    import warnings

    with warnings.catch_warnings():
        warnings.filterwarnings(
            "ignore",
            message=r".*session\.exec\(\).*",
            category=DeprecationWarning,
        )
        result = await session.execute(statement)
    return result.scalars()


from typing import TYPE_CHECKING, Any

from sqlalchemy import text
from sqlmodel import select
from structlog import get_logger

from app.domains.identity.models.user_model import AdminUser
from app.domains.policy.models.policy import PolicyScope
from app.domains.policy.services.policy_service import policy_service
from app.domains.radius.models import RadAcct
from app.domains.radius.models.radius_utils import utcnow
from app.domains.radius.services.nas_service import nas_service
from app.domains.radius.services.radius_coa_service import radius_coa_service
from app.domains.radius.services.redis_session_validator import (
    filter_active_sessions_redis,
)
from app.domains.radius.services.radius_service import radius_service

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.quota")

_bw_cache: dict[tuple[str, str], tuple[int, int, float]] = {}
_BW_CACHE_TTL = 300


class QuotaService:
    """Service for calculating usage and enforcing quotas via Policy Engine."""

    def _default_metrics(self) -> dict[str, int]:
        """Return a dictionary with zeroed-out usage metrics."""
        return {
            "Usage-Data-Daily-In": 0,
            "Usage-Data-Daily-Out": 0,
            "Usage-Data-Daily-Total": 0,
            "Usage-Time-Daily": 0,
            "Usage-Data-Monthly-In": 0,
            "Usage-Data-Monthly-Out": 0,
            "Usage-Data-Monthly-Total": 0,
            "Usage-Time-Monthly": 0,
        }

    async def get_bulk_usage_metrics(
        self,
        session: AsyncSession,
        usernames: list[str],
    ) -> dict[str, dict[str, int]]:
        """[PERF] Bulk fetch usage metrics for multiple users in 2 queries instead of 2N.
        Uses TimescaleDB Continuous Aggregates for maximum speed.
        """
        if not usernames:
            return {}

        now = datetime.now(tz=UTC)
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

        # 1. Query for Monthly Usage (Daily View)
        monthly_stmt = text("""
            SELECT username,
                   SUM(total_upload) as m_in,
                   SUM(total_download) as m_out,
                   SUM(total_sessions) as m_time
            FROM analytics_daily_usage
            WHERE username = ANY(:usernames)
              AND day_bucket >= :month_start
            GROUP BY username
        """)

        # 2. Query for Daily Usage (Hourly View)
        daily_stmt = text("""
            SELECT username,
                   SUM(total_upload) as d_in,
                   SUM(total_download) as d_out,
                   SUM(session_count) as d_time
            FROM analytics_hourly_usage
            WHERE username = ANY(:usernames)
              AND bucket >= :today_start
            GROUP BY username
        """)

        # Execute
        m_res = await _exec_raw(session, monthly_stmt, {"usernames": usernames, "month_start": month_start})
        d_res = await _exec_raw(session, daily_stmt, {"usernames": usernames, "today_start": today_start})

        # Map results
        results = {u: self._default_metrics() for u in usernames}

        for row in m_res:
            results[row.username].update(
                {
                    "Usage-Data-Monthly-In": int(row.m_in),
                    "Usage-Data-Monthly-Out": int(row.m_out),
                    "Usage-Data-Monthly-Total": int(row.m_in + row.m_out),
                    "Usage-Time-Monthly": int(row.m_time),
                },
            )

        for row in d_res:
            results[row.username].update(
                {
                    "Usage-Data-Daily-In": int(row.d_in),
                    "Usage-Data-Daily-Out": int(row.d_out),
                    "Usage-Data-Daily-Total": int(row.d_in + row.d_out),
                    "Usage-Time-Daily": int(row.d_time),
                },
            )

        return results

    async def get_usage_metrics(
        self,
        session: AsyncSession,
        username: str,
    ) -> dict[str, int]:
        """Calculate usage metrics for a user:
        - daily_input, daily_output, daily_total (Today)
        - monthly_input, monthly_output, monthly_total (This Month)
        - daily_time (Seconds today)
        - monthly_time (Seconds this month)

        Uses TimescaleDB Continuous Aggregates for high performance.
        """
        now = datetime.now(tz=UTC)
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

        # 1. Query for Monthly Usage (Daily View)
        monthly_stmt = text("""
            SELECT SUM(total_upload) as m_in,
                   SUM(total_download) as m_out,
                   SUM(total_sessions) as m_time
            FROM analytics_daily_usage
            WHERE username = :username
              AND day_bucket >= :month_start
        """)

        # 2. Query for Daily Usage (Hourly View)
        daily_stmt = text("""
            SELECT SUM(total_upload) as d_in,
                   SUM(total_download) as d_out,
                   SUM(session_count) as d_time
            FROM analytics_hourly_usage
            WHERE username = :username
              AND bucket >= :today_start
        """)

        # Execute
        m_res = await _exec_raw(session, monthly_stmt, {"username": username, "month_start": month_start})
        m_row = m_res.one()

        d_res = await _exec_raw(session, daily_stmt, {"username": username, "today_start": today_start})
        d_row = d_res.one()

        # Extract values (handle None)
        m_in = int(m_row.m_in or 0)
        m_out = int(m_row.m_out or 0)
        m_time = int(m_row.m_time or 0)

        d_in = int(d_row.d_in or 0)
        d_out = int(d_row.d_out or 0)
        d_time = int(d_row.d_time or 0)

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
        """Iterate over active users and enforce quota policies.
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
        res = await _exec_model(session, active_stmt)
        active_usernames = [u for u in res.all() if u]

        if not active_usernames:
            return {"checked": 0, "actions_triggered": 0}

        # [PERF] Bulk Fetch Usage Metrics (Eliminates N+1)
        bulk_metrics = await self.get_bulk_usage_metrics(session, active_usernames)

        actions_taken = 0
        checked_count = 0

        for username in active_usernames:
            checked_count += 1

            # 2. Get Usage (from bulk cache)
            metrics = bulk_metrics.get(username, self._default_metrics())

            # 3. Build Context
            # Fetch user details to get groups
            user_details = await radius_service.get_user_details(session, username)
            groups = user_details.groups if user_details else []

            # Fetch Identity User for Department info
            dept = None
            stmt_identity = select(AdminUser).where(AdminUser.username == username)
            res_identity = await _exec_model(session, stmt_identity)
            identity_user = res_identity.first()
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
                logger.debug(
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
        actions: list[dict[str, Any]],
        context: dict[str, Any] | None = None,
    ) -> None:
        """Execute actions returned by Policy Engine.
        Supported:
        - disconnect: Send CoA disconnect
        - radius_coa_disconnect_oldest: Send CoA to oldest session exceeding limit
        - bandwidth_limit_dynamic: Apply split bandwidth
        - log: Log message
        """
        for action in actions:
            act_type = action.get("type", "log")

            if act_type == "disconnect":
                await radius_coa_service.disconnect_user(session, username)

            elif act_type == "radius_coa_disconnect_oldest":
                # Find active sessions sorted by start time (oldest first)
                from sqlmodel import select

                from app.domains.radius.models import RadAcct

                stmt = (
                    select(RadAcct)
                    .where(
                        RadAcct.username == username,
                        RadAcct.acctstoptime.is_(None),
                    )
                    .order_by(RadAcct.acctstarttime.asc())
                )
                res = await _exec_model(session, stmt)
                active_sessions = res.all()
                # [2026-06-08] Codex
                # CHANGE  : Filter stale sessions before sending CoA
                # REASON  : radacct may have sessions with acctstoptime=NULL that are no longer
                #           active on the NAS. Sending CoA for stale sessions spams MikroTik
                #           logs with "unknown ip" / "wrong attributes".
                # IMPACT  : Reduced CoA errors on NAS, cleaner MikroTik logs.
                # REF     : CNIAP-DEV-CPU-OPT-2026-06-08
                active_sessions = await filter_active_sessions_redis(username, active_sessions)

                # Robustly get limit
                try:
                    limit_raw = action.get("limit", 1)
                    if isinstance(limit_raw, str):
                        limit = int(limit_raw) if limit_raw.isdigit() else 1
                    else:
                        limit = int(limit_raw)
                except (ValueError, TypeError):
                    limit = 1

                # If we have more sessions than the limit, disconnect the oldest (first in list)
                if len(active_sessions) > limit:
                    to_kick_count = len(active_sessions) - limit
                    for i in range(to_kick_count):
                        acct = active_sessions[i]
                        if not acct.nasipaddress:
                            continue

                        # Resolve NAS by primary IP or alias for robust CoA delivery
                        nas = await nas_service.get_by_any_ip(
                            session, str(acct.nasipaddress),
                        )

                        if nas and nas.secret:
                            from pydantic import SecretStr

                            ok = await radius_coa_service.send_disconnect_request(
                                nas_ip=str(acct.nasipaddress),
                                secret=SecretStr(nas.secret),
                                username=acct.username or username,
                                session_id=acct.acctsessionid,
                                session=session,
                                framed_ip=str(acct.framedipaddress)
                                if acct.framedipaddress
                                else None,
                                calling_station_id=acct.callingstationid,
                            )
                            if ok:
                                logger.debug(
                                    "quota.auto_disconnect.oldest",
                                    username=username,
                                    session_id=acct.acctsessionid,
                                    kicked_ip=acct.framedipaddress,
                                )
                            else:
                                logger.warning(
                                    "quota.auto_disconnect.failed",
                                    username=username,
                                    session_id=acct.acctsessionid,
                                )

            elif act_type == "bandwidth_limit_dynamic":
                from sqlmodel import select

                from app.domains.radius.models import RadAcct
                from app.domains.radius.models.radius_qos import RadiusBandwidthProfile

                profile_id_raw = action.get("profile_id")
                if not profile_id_raw:
                    continue

                # Safely convert to int if possible
                try:
                    if isinstance(profile_id_raw, str):
                        profile_id = (
                            int(profile_id_raw) if profile_id_raw.isdigit() else None
                        )
                    else:
                        profile_id = int(profile_id_raw)
                except (ValueError, TypeError):
                    profile_id = None

                if profile_id is None:
                    continue

                # [2026-05-06] Antigravity
                # CHANGE  : Exclude stopping session from active list
                # REASON  : If accounting.stop triggered this, the DB may still have it as active.
                # IMPACT  : Real-time logout bandwidth recovery
                stopping_session_id = None
                if context and context.get("Routing-Key") == "accounting.stop":
                    stopping_session_id = context.get("Acct-Session-Id")

                # Find active sessions
                stmt = select(RadAcct).where(
                    RadAcct.username == username,
                    RadAcct.acctstoptime.is_(None),
                )
                if stopping_session_id:
                    stmt = stmt.where(RadAcct.acctsessionid != stopping_session_id)

                res = await _exec_raw(session, stmt)
                active_sessions = res.all()
                # [2026-06-08] Codex
                # CHANGE  : Filter stale sessions before sending CoA
                # REASON  : Same as radius_coa_disconnect_oldest - prevent stale CoA to NAS.
                # IMPACT  : Reduced CoA errors on NAS.
                # REF     : CNIAP-DEV-CPU-OPT-2026-06-08
                active_sessions = await filter_active_sessions_redis(username, active_sessions)

                # [2026-05-06] Antigravity
                # CHANGE  : Redis Fallback for session lookup
                # REASON  : RadAcct may have lag. Go Engine's Redis is real-time.
                #           Crucial for multi-device login scenarios.
                if not active_sessions:
                    try:
                        import ssl

                        import redis.asyncio as redis

                        from app.core.config import settings
                        from app.domains.radius.models.radius_models import RadAcct

                        redis_url = str(settings.redis_uri).rsplit("/", 1)[0] + "/0"
                        ssl_params = {}
                        if settings.REDIS_SSL:
                            cert_dir = settings.REDIS_CERT_DIR
                            ssl_params = {
                                "ssl_certfile": f"{cert_dir}/client.crt",
                                "ssl_keyfile": f"{cert_dir}/client.key",
                                "ssl_ca_certs": f"{cert_dir}/ca.crt",
                                "ssl_cert_reqs": ssl.CERT_REQUIRED,
                                "ssl_check_hostname": False,
                            }

                        r = await redis.from_url(
                            redis_url, decode_responses=True, **ssl_params,
                        )
                        async with r:
                            user_session_key = f"radius:user_sessions:{username}"
                            session_ids = await r.smembers(user_session_key)

                            for sid in session_ids:
                                if sid == stopping_session_id:
                                    continue
                                sdata = await r.get(f"radius:session:{sid}")
                                if sdata:
                                    import json

                                    d = json.loads(sdata)
                                    # Handle potential double-serialization
                                    if isinstance(d, str):
                                        d = json.loads(d)

                                    if isinstance(d, dict):
                                        # Create a mock RadAcct object for compatibility
                                        # [2026-05-10] engineer@sistem.id
                                        # CHANGE  : Explicitly map framed_ip from Redis
                                        # REASON  : MikroTik requires Framed-IP-Address for reliable CoA
                                        mock_acct = RadAcct(
                                            username=username,
                                            acctsessionid=sid,
                                            nasipaddress=d.get("nas_ip"),
                                            framedipaddress=d.get("framed_ip"),
                                            callingstationid=d.get(
                                                "calling_station_id",
                                            ),
                                        )
                                        active_sessions.append(mock_acct)

                        if active_sessions:
                            logger.debug(
                                "quota.dynamic_split.redis_fallback_hit",
                                username=username,
                                count=len(active_sessions),
                            )
                    except Exception as e:
                        logger.warning(
                            "quota.dynamic_split.redis_fallback_failed", error=str(e),
                        )

                # [2026-05-10] engineer@sistem.id
                # CHANGE  : Add current session from context if not in DB/Redis yet
                # REASON  : On Acct-Start, the DB/Redis record might be 100ms delayed.
                #           Ensures the 'new' session is counted and limited immediately.
                if context and context.get("Routing-Key") == "accounting.start":
                    current_sid = context.get("Acct-Session-Id")
                    if current_sid and not any(s.acctsessionid == current_sid for s in active_sessions):
                        from app.domains.radius.models import RadAcct
                        mock_curr = RadAcct(
                            username=username,
                            acctsessionid=current_sid,
                            nasipaddress=context.get("NAS-IP-Address") or context.get("nas_ip"),
                            framedipaddress=context.get("Framed-IP-Address") or context.get("framed_ip"),
                            callingstationid=context.get("Calling-Station-Id"),
                        )
                        active_sessions.append(mock_curr)
                        logger.debug("quota.dynamic_split.added_current_from_context", username=username, sid=current_sid)

                n_sessions = len(active_sessions)
                if n_sessions == 0:
                    logger.debug(
                        "quota.dynamic_split.skip_no_sessions", username=username,
                    )
                    continue

                # Fetch base bandwidth
                bp_stmt = select(RadiusBandwidthProfile).where(
                    RadiusBandwidthProfile.id == profile_id,
                )
                bp_res = await _exec_model(session, bp_stmt)
                bp = bp_res.first()

                if bp:
                    # Calculate split (ensure at least 1kbps if very low)
                    # Convert bps to kbps (MikroTik uses 1000/1024 depending on literal, coa service uses 1024)
                    new_down_kbps = max(bp.download_limit // (1024 * n_sessions), 1)
                    new_up_kbps = max(bp.upload_limit // (1024 * n_sessions), 1)

                    for acct in active_sessions:
                        if not acct.nasipaddress:
                            continue

                        # Resolve NAS by primary IP or alias for robust CoA delivery
                        nas = await nas_service.get_by_any_ip(
                            session, str(acct.nasipaddress),
                        )

                        if nas and nas.secret:
                            cache_key = (username, acct.acctsessionid)
                            now = datetime.now(tz=UTC).timestamp()
                            prev = _bw_cache.get(cache_key)
                            if prev is not None:
                                p_down, p_up, p_ts = prev
                                if (now - p_ts) < _BW_CACHE_TTL and p_down == new_down_kbps and p_up == new_up_kbps:
                                    logger.debug(
                                        "quota.dynamic_split.skip_unchanged",
                                        username=username,
                                        session_id=acct.acctsessionid,
                                        down_kbps=new_down_kbps,
                                        up_kbps=new_up_kbps,
                                    )
                                    continue

                            _bw_cache[cache_key] = (new_down_kbps, new_up_kbps, now)

                            from pydantic import SecretStr

                            try:
                                await radius_coa_service.change_bandwidth(
                                    nas_ip=str(acct.nasipaddress),
                                    secret=SecretStr(nas.secret),
                                    username=username,
                                    max_down_kbps=new_down_kbps,
                                    max_up_kbps=new_up_kbps,
                                    vendor=nas.type_.value
                                    if hasattr(nas.type_, "value")
                                    else str(nas.type_),
                                    session=session,
                                    session_id=acct.acctsessionid,
                                    framed_ip=str(acct.framedipaddress)
                                    if acct.framedipaddress
                                    else None,
                                )
                            except Exception:
                                logger.exception(
                                    "quota.dynamic_split.coa_failed",
                                    username=username,
                                    nas=acct.nasipaddress,
                                )
                                continue

                    logger.debug(
                        "quota.dynamic_split.applied",
                        username=username,
                        n_sessions=n_sessions,
                        down_kbps=new_down_kbps,
                        up_kbps=new_up_kbps,
                    )
                else:
                    logger.warning(
                        "quota.dynamic_split.profile_not_found",
                        username=username,
                        profile_id=profile_id,
                    )

            elif act_type == "log":
                msg = action.get("message", "Quota Policy Triggered")
                logger.debug("quota.policy_log", username=username, message=msg)

            elif act_type == "change_group":
                new_groups = action.get("groups", [])
                if new_groups:
                    from app.domains.radius.schemas.radius_user import RadiusUserUpdate

                    update_data = RadiusUserUpdate(groups=new_groups)
                    await radius_service.update_user(
                        session,
                        username=username,
                        user_in=update_data,
                        updated_by="system-quota",
                    )
                    await radius_coa_service.disconnect_user(session, username)


    async def reconcile_stale_sessions(
        self,
        session: AsyncSession,
        stale_threshold_minutes: int = 60,
    ) -> int:
        """Close sessions that have 'ghosted' (no update for long time).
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
        res = await _exec_model(session, stmt)
        count = res.rowcount
        if count > 0:
            await session.commit()
            logger.info("quota.reconcile_stale.success", cleaned_count=count)
        return count

    # Future: 'block_user', 'change_group', etc.


quota_service = QuotaService()
