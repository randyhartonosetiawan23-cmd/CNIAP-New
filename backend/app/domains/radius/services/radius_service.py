from __future__ import annotations

import warnings
from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING, Any, Literal

from sqlalchemy import (
    String,
    cast,
    distinct,
    func,
    text,
)
from sqlalchemy.exc import SQLAlchemyError as SAError
from sqlmodel import delete, select
from structlog import get_logger

from app.domains.analytics.models.aggregation_models import (
    AnalyticsDailyUsage,
    AnalyticsHourlyUsage,
)
from app.domains.radius.models import (
    Nas,
    RadAcct,
    RadCheck,
    RadiusUserMetadata,
    RadPostAuth,
    RadReply,
    RadUserGroup,
)
from app.domains.radius.schemas.radius_common import (
    RadiusAttribute,
    RadiusAttributeKind,
)
from app.domains.radius.schemas.radius_usage import (
    RadiusUsageBucket,
    RadiusUsageSummary,
)
from app.domains.radius.schemas.radius_user import (
    RadiusUserBulkCreate,
    RadiusUserCreate,
    RadiusUserRead,
    RadiusUserUpdate,
)

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


async def _exec_raw(
    session: Any,
    statement: Any,
    params: dict[str, Any] | None = None,
) -> Any:
    """Execute raw SQL via connection, bypassing SQLModel ORM warning."""
    conn = await session.connection()
    if params is not None:
        return await conn.execute(statement, params)
    return await conn.execute(statement)


async def _exec_model(session: Any, statement: Any) -> Any:
    """Return scalar/model results across SQLModel and SQLAlchemy async sessions."""
    if hasattr(session, "exec"):
        return await session.exec(statement)

    with warnings.catch_warnings():
        warnings.filterwarnings(
            "ignore",
            message=r".*session\.exec\(\).*",
            category=DeprecationWarning,
        )
        result = await session.execute(statement)
    return result.scalars()


logger = get_logger("service.radius")

# Constants to avoid typos & facilitate schema changes
# NOTE: This is a RADIUS attribute name, not a secret password -> safe.
RADCHECK_PASSWORD_ATTR = "Cleartext-Password"  # [SECURITY] Use cleartext for MikroTik Hotspot CHAP compatibility
PASSWORD_ATTRIBUTE_PRIORITY = {
    "Cleartext-Password": 0,
    "User-Password": 1,
}
UsageGranularity = Literal["hour", "day", "week", "month", "year"]


class RadiusService:
    """Service specific for complex FreeRADIUS logic.

    Why not use CRUDBase?
    - A single "user" is scattered across multiple tables (radcheck, radreply, radusergroup).
    - Operations must be atomic: if one fails -> all are rolled back.
    - Includes usage audit features (radacct) which are read-heavy.
    """

    async def _get_radchecks_for_user(
        self,
        session: AsyncSession,
        username: str,
    ) -> list[RadCheck]:
        """Get all RadCheck entries for a specific username.

        Usually there is at least 1:
        - Cleartext-Password (primary)
        - Can also have other attributes (Simultaneous-Use, etc.).
        """
        stmt = select(RadCheck).where(RadCheck.username == username)
        res = await _exec_model(session, stmt)
        checks = list(res.all())
        return sorted(
            checks,
            key=lambda check: (
                PASSWORD_ATTRIBUTE_PRIORITY.get(check.attribute, 99),
                -(check.id or 0),
            ),
        )

    async def user_exists(self, session: AsyncSession, username: str) -> bool:
        """Quick check if RADIUS user exists (based on Cleartext-Password)."""
        stmt = select(RadCheck).where(
            RadCheck.username == username,
            RadCheck.attribute == RADCHECK_PASSWORD_ATTR,
        )
        res = await _exec_model(session, stmt)
        return res.first() is not None

    # ------------------------------------------------------------------
    # CREATE USER (Atomic)
    # ------------------------------------------------------------------
    async def create_user(
        self,
        session: AsyncSession,
        user_in: RadiusUserCreate,
        created_by: str,
    ) -> RadCheck:
        """[ATOMIC TRANSACTION]
        Create Complete RADIUS User:
        1. RadCheck (Username & Password)
        2. RadUserGroup (Assign Profile)
        3. RadCheck / RadReply additionals (custom_attributes)

        Secure SDLC Notes:
        - Never log password / sensitive attributes.
        - Check username duplication before insertion.
        """
        logger.info("radius.create_user.start", username=user_in.username)

        try:
            # Check if username already exists
            existing_user = await self.get_user_details(session, user_in.username)
            if existing_user:
                # [IDEMPOTENCY] Check if the existing user matches the requested creation
                # We check groups and basic attributes. Password is not easily checked if hashed,
                # but if Cleartext we can.
                existing_password = None
                if existing_user.id:
                    existing_check = await session.get(RadCheck, existing_user.id)
                    existing_password = existing_check.value if existing_check else None
                matches = (
                    set(existing_user.groups) == set(user_in.groups)
                    and existing_password == user_in.password.get_secret_value()
                )
                if matches:
                    logger.info(
                        "radius.create_user.idempotent_hit",
                        username=user_in.username,
                    )
                    # Return the existing user as if it was just created
                    return await session.get(RadCheck, existing_user.id)

                logger.warning(
                    "radius.create_user.duplicate_conflict",
                    username=user_in.username,
                )
                msg = "RADIUS username already registered with different properties."
                raise ValueError(msg)

            # 1. Primary Entry: Password (RadCheck)
            db_user = RadCheck(
                username=user_in.username,
                attribute=RADCHECK_PASSWORD_ATTR,
                op=":=",
                value=user_in.password.get_secret_value(),
                comment=user_in.comment,
                created_by=created_by,
            )
            session.add(db_user)

            # 2. Assign Groups (RadUserGroup)
            for idx, group in enumerate(user_in.groups):
                db_group = RadUserGroup(
                    username=user_in.username,
                    groupname=group,
                    priority=idx + 1,  # Priority matches list order
                    created_by=created_by,
                    comment=f"Assigned via NMS by {created_by}",
                )
                session.add(db_group)

            # 3a. [NOC-HARDENING] Individual QoS/Quota overrides provisioning
            # [2026-05-12] Antigravity
            # CHANGE  : Persist per-user bandwidth and quota into radreply/radcheck atomically
            # REASON  : Allow direct bandwidth control without relying solely on group profiles
            # IMPACT  : FreeRADIUS reply pipeline for MikroTik NAS targets
            # REF     : NOC-USER-COMPLETENESS
            if user_in.bandwidth_limit_kbps or user_in.upload_limit_kbps:
                up = user_in.upload_limit_kbps or 0
                down = user_in.bandwidth_limit_kbps or 0
                session.add(
                    RadReply(
                        username=user_in.username,
                        attribute="Mikrotik-Rate-Limit",
                        op=":=",
                        value=f"{up}k/{down}k",
                        created_by=created_by,
                    ),
                )
            if user_in.data_quota_mb:
                session.add(
                    RadCheck(
                        username=user_in.username,
                        attribute="Usage-Data-Monthly-Limit",
                        op=":=",
                        value=str(user_in.data_quota_mb),
                        created_by=created_by,
                    ),
                )
            if user_in.time_quota_hours:
                session.add(
                    RadCheck(
                        username=user_in.username,
                        attribute="Usage-Time-Monthly-Limit",
                        op=":=",
                        value=str(user_in.time_quota_hours),
                        created_by=created_by,
                    ),
                )

            # 3b. Custom Attributes (RadCheck / RadReply) - check vs reply
            for attr in user_in.custom_attributes:
                # Guard: do not allow overriding Cleartext-Password from custom_attributes
                if (
                    attr.kind == RadiusAttributeKind.CHECK
                    and attr.attribute == RADCHECK_PASSWORD_ATTR
                ):
                    logger.warning(
                        "radius.create_user.custom_attr_conflict",
                        username=user_in.username,
                        attribute=attr.attribute,
                    )
                    msg = "Custom attribute cannot modify Cleartext-Password."
                    raise ValueError(
                        msg,
                    )

                if attr.kind == RadiusAttributeKind.CHECK:
                    db_check = RadCheck(
                        username=user_in.username,
                        attribute=attr.attribute,
                        op=attr.op,
                        value=attr.value,
                        created_by=created_by,
                    )
                    session.add(db_check)
                else:
                    db_reply = RadReply(
                        username=user_in.username,
                        attribute=attr.attribute,
                        op=attr.op,
                        value=attr.value,
                        created_by=created_by,
                    )
                    session.add(db_reply)

            # 4. Save Metadata (Display Name, etc) - Resilient Upsert
            # [2026-05-19] engineer@sistem.id
            # CHANGE  : Use upsert pattern for RadiusUserMetadata instead of blind INSERT
            # REASON  : Prevent uq_radius_user_metadata_username unique constraint violations
            #           when historical metadata records exist but radcheck has been truncated.
            # IMPACT  : RadiusUserMetadata persistence
            # REF     : none
            from sqlalchemy import select

            meta_stmt = select(RadiusUserMetadata).where(
                RadiusUserMetadata.username == user_in.username,
            )
            meta_res = await _exec_model(session, meta_stmt)
            db_meta = meta_res.first()

            if db_meta:
                db_meta.full_name = user_in.full_name
                db_meta.is_active = user_in.is_active
                db_meta.department = user_in.department
            else:
                db_meta = RadiusUserMetadata(
                    username=user_in.username,
                    full_name=user_in.full_name,
                    is_active=user_in.is_active,
                    department=user_in.department,
                )
                session.add(db_meta)

            # Commit ONCE for all operations (Atomic)
            await session.commit()
            await session.refresh(db_user)

            logger.info("radius.create_user.success", username=user_in.username)
            return db_user

        except ValueError:
            # Business error (duplicate, etc.) -> rollback & re-raise
            await session.rollback()
            raise
        except SAError as exc:
            await session.rollback()
            logger.exception("radius.create_user.db_error")
            msg = "Failed to save RADIUS user to database."
            raise RuntimeError(msg) from exc
        except Exception:
            await session.rollback()
            logger.exception("radius.create_user.failed")
            raise

    async def bulk_create_users(
        self,
        session: AsyncSession,
        bulk_in: RadiusUserBulkCreate,
        created_by: str = "system",
    ) -> dict[str, Any]:
        """Create multiple RADIUS users in a single transaction.
        Ideal for CSV imports.
        """
        logger.info("radius.bulk_create.start", count=len(bulk_in.users))

        results = {
            "created": [],
            "failed": [],
            "total_processed": 0,
        }

        for user_in in bulk_in.users:
            results["total_processed"] += 1
            try:
                # 1. Check if user already exists
                existing = await self._get_radchecks_for_user(session, user_in.username)
                if existing:
                    results["failed"].append(
                        {"username": user_in.username, "reason": "Already exists"},
                    )
                    continue

                # 2. Add RadCheck (Password)
                password_value = user_in.password.get_secret_value()

                db_user = RadCheck(
                    username=user_in.username,
                    attribute=RADCHECK_PASSWORD_ATTR,
                    op=":=",
                    value=password_value,
                    comment=user_in.comment,
                    created_by=created_by,
                )
                session.add(db_user)

                # 3. Add Groups
                all_groups = set(user_in.groups)
                if bulk_in.common_groups:
                    all_groups.update(bulk_in.common_groups)

                for group_name in all_groups:
                    db_group = RadUserGroup(
                        username=user_in.username,
                        groupname=group_name,
                        created_at=datetime.now(UTC),
                    )
                    session.add(db_group)

                # 4. Add Custom Attributes
                for attr in user_in.custom_attributes:
                    if attr.kind == RadiusAttributeKind.CHECK:
                        session.add(
                            RadCheck(
                                username=user_in.username,
                                attribute=attr.attribute,
                                op=attr.op,
                                value=attr.value,
                                created_by=created_by,
                            ),
                        )
                    else:
                        session.add(
                            RadReply(
                                username=user_in.username,
                                attribute=attr.attribute,
                                op=attr.op,
                                value=attr.value,
                                created_by=created_by,
                            ),
                        )

                results["created"].append(user_in.username)

                # 5. Add Metadata
                session.add(
                    RadiusUserMetadata(
                        username=user_in.username,
                        full_name=user_in.full_name,
                        created_by=created_by,
                    ),
                )

            except Exception as e:
                logger.exception(
                    "radius.bulk_create.user_failed",
                    username=user_in.username,
                    error=str(e),
                )
                results["failed"].append(
                    {"username": user_in.username, "reason": str(e)},
                )

        try:
            if results["created"]:
                await session.commit()
                logger.info(
                    "radius.bulk_create.success",
                    created=len(results["created"]),
                    failed=len(results["failed"]),
                )
            else:
                logger.warning("radius.bulk_create.no_users_created")
        except Exception as e:
            await session.rollback()
            logger.exception("radius.bulk_create.commit_failed")
            results["failed"].extend(
                [
                    {"username": u, "reason": f"Commit failed: {e}"}
                    for u in results["created"]
                ],
            )
            results["created"] = []

        return results

    # ------------------------------------------------------------------
    # READ DETAIL USER (gabungkan beberapa tabel)
    # ------------------------------------------------------------------
    async def get_user_details(
        self,
        session: AsyncSession,
        username: str,
    ) -> RadiusUserRead | None:
        """Get full user data (Check, Reply, Group) for UI display.
        Uses Redis Cache (TTL 5 mins).
        """
        from app.core.cache import cache

        cache_key = f"radius:user:{username}"

        # 1. Check Cache
        cached_data = await cache.get(cache_key)
        if cached_data:
            logger.debug("radius.get_user_details.cache_hit", username=username)
            # Deserialize dict back to Pydantic model
            return RadiusUserRead(**cached_data)

        logger.debug("radius.get_user_details.db_fetch", username=username)

        checks = await self._get_radchecks_for_user(session, username=username)
        if not checks:
            logger.info("radius.get_user_details.not_found", username=username)
            return None

        # Take one as "primary record" (prioritize Cleartext-Password)
        primary = next(
            (c for c in checks if c.attribute == RADCHECK_PASSWORD_ATTR),
            checks[0],
        )

        # 2. Get RadUserGroup (profile)
        stmt_groups = select(RadUserGroup).where(RadUserGroup.username == username)
        res_groups = await _exec_model(session, stmt_groups)
        groups = res_groups.all()
        group_names = [g.groupname for g in groups]

        # 3. Get RadReply (custom reply attributes)
        stmt_reply = select(RadReply).where(RadReply.username == username)
        res_reply = await _exec_model(session, stmt_reply)
        replies = res_reply.all()

        # 4. Convert to RadiusAttribute (CHECK & REPLY)
        custom_attrs: list[RadiusAttribute] = []

        # All RadChecks except Cleartext-Password are considered custom CHECK
        for c in checks:
            if c.attribute == RADCHECK_PASSWORD_ATTR:
                continue
            # Cast op to Literal (Assuming valid in DB)
            op_literal: Any = c.op
            custom_attrs.append(
                RadiusAttribute(
                    kind=RadiusAttributeKind.CHECK,
                    attribute=c.attribute,
                    op=op_literal,
                    value=c.value,
                    # Can be hardened further if we want is_sensitive per-attribute flag
                    is_sensitive=False,
                ),
            )

        # All RadReply -> custom REPLY
        for r in replies:
            # Cast op to Literal
            op_literal_reply: Any = r.op
            custom_attrs.append(
                RadiusAttribute(
                    kind=RadiusAttributeKind.REPLY,
                    attribute=r.attribute,
                    op=op_literal_reply,
                    value=r.value,
                    is_sensitive=False,
                ),
            )

        # 5. Fetch Metadata
        stmt_meta = select(RadiusUserMetadata).where(
            RadiusUserMetadata.username == username,
        )
        res_meta = await _exec_model(session, stmt_meta)
        meta = res_meta.first()

        # 6. [NOC-HARDENING] Operational Telemetry (Live)
        from app.domains.radius.services.quota_service import quota_service

        usage = await quota_service.get_usage_metrics(session, username)

        # Real-time active session counts from Redis
        active_sessions = 0
        try:
            import ssl

            import redis.asyncio as redis

            from app.core.config import settings

            redis_url = str(settings.redis_uri).rsplit("/", 1)[0] + "/1"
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

            r = await redis.from_url(redis_url, decode_responses=True, **ssl_params)
            async with r:
                active_sessions = await r.scard(f"radius:user_sessions:{username}")
        except Exception:
            logger.warning("radius.get_user_details.redis_error", username=username)

        # 7. [NOC-HARDENING] Resolve effective QoS/Quota from attributes
        effective_down = None
        effective_up = None
        effective_data = None
        effective_time = None

        for c in checks:
            if c.attribute == "Usage-Data-Monthly-Limit":
                effective_data = int(c.value) if c.value.isdigit() else None
            elif c.attribute == "Usage-Time-Monthly-Limit":
                effective_time = int(c.value) if c.value.isdigit() else None

        for r in replies:
            if r.attribute == "Mikrotik-Rate-Limit":
                # Parse "upk/downk"
                parts = r.value.split("/")
                if len(parts) == 2:
                    effective_up = (
                        int(parts[0].replace("k", ""))
                        if parts[0].replace("k", "").isdigit()
                        else None
                    )
                    effective_down = (
                        int(parts[1].replace("k", ""))
                        if parts[1].replace("k", "").isdigit()
                        else None
                    )

        # 8. [2026-05-18] engineer@sistem.id
        # CHANGE  : Explicitly map is_active from RadiusUserMetadata to RadiusUserRead
        # REASON  : Ensure frontend displays the active/disabled status of accounts accurately
        # IMPACT  : RadiusUserRead model mapping
        # REF     : none
        user_read = RadiusUserRead(
            id=primary.id or 0,
            username=primary.username,
            full_name=meta.full_name if meta else None,
            department=meta.department if meta else None,
            is_active=meta.is_active if meta else True,
            comment=primary.comment,
            groups=group_names,
            custom_attributes=custom_attrs,
            created_at=getattr(primary, "created_at", None),
            created_by=getattr(primary, "created_by", None),
            # Telemetry
            active_sessions=active_sessions,
            total_usage_30d=usage.get("Usage-Data-Monthly-Total", 0),
            # QoS/Quota
            bandwidth_limit_kbps=effective_down,
            upload_limit_kbps=effective_up,
            data_quota_mb=effective_data,
            time_quota_hours=effective_time,
        )

        # 6. Save to Cache (TTL 300s)
        # model_dump(mode='json') so datetime is serialized correctly
        await cache.set(cache_key, user_read.model_dump(mode="json"), ttl=300)

        logger.debug("radius.get_user_details.success", username=username)
        return user_read

    # ------------------------------------------------------------------
    # UPDATE USER
    # ------------------------------------------------------------------
    async def get_users_details_bulk(
        self,
        session: AsyncSession,
        usernames: list[str],
    ) -> list[RadiusUserRead]:
        """Get details for multiple users at once (Bulk Fetch).
        Reduces N+1 Query issues when listing users.
        """
        if not usernames:
            return []

        # [NOC-HARDENING] Bulk Operational Telemetry Fetch
        from app.domains.radius.services.quota_service import quota_service

        bulk_usage = await quota_service.get_bulk_usage_metrics(session, usernames)

        # Real-time active session counts from Redis
        session_counts: dict[str, int] = {}
        try:
            import ssl

            import redis.asyncio as redis

            from app.core.config import settings

            redis_url = str(settings.redis_uri).rsplit("/", 1)[0] + "/1"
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

            r = await redis.from_url(redis_url, decode_responses=True, **ssl_params)
            async with r:
                for u in usernames:
                    count = await r.scard(f"radius:user_sessions:{u}")
                    session_counts[u] = count
        except Exception:
            logger.warning("radius.bulk_fetch.redis_error", usernames=len(usernames))

        logger.info("radius.get_users_details_bulk.start", count=len(usernames))

        # 1. Fetch RadChecks (Credentials & Attributes)
        stmt_checks = select(RadCheck).where(RadCheck.username.in_(usernames))
        res_checks = await _exec_model(session, stmt_checks)
        all_checks = res_checks.all()

        # 2. Fetch RadUserGroups (Profiles)
        stmt_groups = select(RadUserGroup).where(RadUserGroup.username.in_(usernames))
        res_groups = await _exec_model(session, stmt_groups)
        all_groups = res_groups.all()

        # 3. Fetch RadReply (Reply Attributes)
        stmt_replies = select(RadReply).where(RadReply.username.in_(usernames))
        res_replies = await _exec_model(session, stmt_replies)
        all_replies = res_replies.all()
        # 4. Fetch Metadata
        stmt_meta = select(RadiusUserMetadata).where(
            RadiusUserMetadata.username.in_(usernames),
        )
        res_meta = await _exec_model(session, stmt_meta)
        all_meta = res_meta.all()
        # [2026-05-18] engineer@sistem.id
        # CHANGE  : Store both full_name and is_active in meta_map
        # REASON  : Ensure list endpoint populates the correct active/disabled status
        # IMPACT  : RADIUS bulk user listing
        # REF     : none
        meta_map = {
            m.username: {
                "full_name": m.full_name,
                "department": m.department,
                "is_active": m.is_active,
            }
            for m in all_meta
        }

        # Grouping by username
        checks_map: dict[str, list[RadCheck]] = {u: [] for u in usernames}
        for c in all_checks:
            checks_map[c.username].append(c)

        groups_map: dict[str, list[str]] = {u: [] for u in usernames}
        for g in all_groups:
            groups_map[g.username].append(g.groupname)

        replies_map: dict[str, list[RadReply]] = {u: [] for u in usernames}
        for r in all_replies:
            replies_map[r.username].append(r)

        results: list[RadiusUserRead] = []

        for username in usernames:
            checks = checks_map.get(username, [])
            # Skip if user exists in other tables but not in RadCheck (inconsistent state)
            if not checks:
                continue

            # Primary record (Cleartext-Password)
            primary = next(
                (c for c in checks if c.attribute == RADCHECK_PASSWORD_ATTR),
                checks[0],
            )

            # Convert Attributes
            custom_attrs: list[RadiusAttribute] = []

            # Checks
            for c in checks:
                if c.attribute == RADCHECK_PASSWORD_ATTR:
                    continue
                custom_attrs.append(
                    RadiusAttribute(
                        kind=RadiusAttributeKind.CHECK,
                        attribute=c.attribute,
                        op=c.op,  # type: ignore
                        value=c.value,
                        is_sensitive=False,
                    ),
                )

            # Replies
            for r in replies_map.get(username, []):
                custom_attrs.append(
                    RadiusAttribute(
                        kind=RadiusAttributeKind.REPLY,
                        attribute=r.attribute,
                        op=r.op,  # type: ignore
                        value=r.value,
                        is_sensitive=False,
                    ),
                )

            # [NOC-HARDENING] Resolve effective QoS/Quota from attributes
            effective_down = None
            effective_up = None
            effective_data = None
            effective_time = None

            for c in checks:
                if c.attribute == "Usage-Data-Monthly-Limit":
                    effective_data = int(c.value) if c.value.isdigit() else None
                elif c.attribute == "Usage-Time-Monthly-Limit":
                    effective_time = int(c.value) if c.value.isdigit() else None

            for r in replies_map.get(username, []):
                if r.attribute == "Mikrotik-Rate-Limit":
                    # Parse "upk/downk"
                    parts = r.value.split("/")
                    if len(parts) == 2:
                        effective_up = (
                            int(parts[0].replace("k", ""))
                            if parts[0].replace("k", "").isdigit()
                            else None
                        )
                        effective_down = (
                            int(parts[1].replace("k", ""))
                            if parts[1].replace("k", "").isdigit()
                            else None
                        )

            # [2026-05-18] engineer@sistem.id
            # CHANGE  : Map both full_name and is_active to RadiusUserRead in bulk list
            # REASON  : Prevent inactive user accounts from falsely showing up as Active on UI
            # IMPACT  : RADIUS bulk user listing model
            # REF     : none
            meta_info = meta_map.get(username)
            results.append(
                RadiusUserRead(
                    id=primary.id or 0,
                    username=username,
                    full_name=meta_info["full_name"] if meta_info else None,
                    department=meta_info["department"] if meta_info else None,
                    is_active=meta_info["is_active"] if meta_info else True,
                    comment=primary.comment,
                    groups=groups_map.get(username, []),
                    custom_attributes=custom_attrs,
                    created_at=getattr(primary, "created_at", None),
                    created_by=getattr(primary, "created_by", None),
                    bandwidth_limit_kbps=effective_down,
                    upload_limit_kbps=effective_up,
                    data_quota_mb=effective_data,
                    time_quota_hours=effective_time,
                ),
            )

        # Final enrichment with telemetry
        for res in results:
            usage = bulk_usage.get(res.username, {})
            res.total_usage_30d = usage.get("Usage-Data-Monthly-Total", 0)
            res.active_sessions = session_counts.get(res.username, 0)

        logger.info("radius.get_users_details_bulk.success", count=len(results))
        return results

    # ------------------------------------------------------------------
    # UPDATE USER
    # ------------------------------------------------------------------
    async def update_user(
        self,
        session: AsyncSession,
        username: str,
        user_in: RadiusUserUpdate,
        updated_by: str,
    ) -> RadCheck | None:
        """Update radius user.
        Since this is FreeRADIUS, update = overwrite specific record.

        - Password: update RadCheck attribute Cleartext-Password
        - Groups: delete old RadUserGroup + insert new
        - Comment: update RadCheck comment (optional)
        """
        logger.info("radius.update_user.start", username=username)

        # 1. Ensure user exists
        checks = await self._get_radchecks_for_user(session, username)
        if not checks:
            logger.warning("radius.update_user.not_found", username=username)
            return None

        primary = next(
            (
                c
                for c in checks
                if c.attribute in ["Cleartext-Password", "User-Password"]
            ),
            checks[0],
        )

        try:
            # 2. Update Password if provided
            if user_in.password and primary:
                primary.attribute = (
                    RADCHECK_PASSWORD_ATTR  # Automatically upgrade to preferred format
                )
                primary.value = user_in.password.get_secret_value()
                primary.op = ":="  # Ensure op is set
                session.add(primary)

            # 3. Update Comment if provided
            if user_in.comment is not None and primary:
                primary.comment = user_in.comment
                session.add(primary)

            # 4. Update Groups if provided
            if user_in.groups is not None:
                from sqlalchemy import delete

                # Delete existing groups
                await _exec_raw(
                    session,
                    delete(RadUserGroup).where(RadUserGroup.username == username),
                )
                # Add new groups
                for idx, group in enumerate(user_in.groups):
                    db_group = RadUserGroup(
                        username=username,
                        groupname=group,
                        priority=idx + 1,
                        created_by=updated_by,
                        comment=f"Updated via NMS by {updated_by}",
                    )
                    session.add(db_group)

            # 4a. [2026-05-18] engineer@sistem.id
            # CHANGE  : Moved QoS/Quota overrides outside of the groups condition
            # REASON  : Allows updating bandwidth and quota limits without requiring groups modification
            # IMPACT  : FreeRADIUS limit updates
            # REF     : none
            from sqlalchemy import delete

            if (
                user_in.bandwidth_limit_kbps is not None
                or user_in.upload_limit_kbps is not None
            ):
                # Delete old
                await _exec_raw(
                    session,
                    delete(RadReply).where(
                        RadReply.username == username,
                        RadReply.attribute == "Mikrotik-Rate-Limit",
                    ),
                )
                # Add new if values provided
                up = user_in.upload_limit_kbps or 0
                down = user_in.bandwidth_limit_kbps or 0
                if up > 0 or down > 0:
                    session.add(
                        RadReply(
                            username=username,
                            attribute="Mikrotik-Rate-Limit",
                            op=":=",
                            value=f"{up}k/{down}k",
                            created_by=updated_by,
                        ),
                    )

            if user_in.data_quota_mb is not None:
                await _exec_raw(
                    session,
                    delete(RadCheck).where(
                        RadCheck.username == username,
                        RadCheck.attribute == "Usage-Data-Monthly-Limit",
                    ),
                )
                if user_in.data_quota_mb > 0:
                    session.add(
                        RadCheck(
                            username=username,
                            attribute="Usage-Data-Monthly-Limit",
                            op=":=",
                            value=str(user_in.data_quota_mb),
                            created_by=updated_by,
                        ),
                    )

            if user_in.time_quota_hours is not None:
                await _exec_raw(
                    session,
                    delete(RadCheck).where(
                        RadCheck.username == username,
                        RadCheck.attribute == "Usage-Time-Monthly-Limit",
                    ),
                )
                if user_in.time_quota_hours > 0:
                    session.add(
                        RadCheck(
                            username=username,
                            attribute="Usage-Time-Monthly-Limit",
                            op=":=",
                            value=str(user_in.time_quota_hours),
                            created_by=updated_by,
                        ),
                    )

            # 5. [2026-05-18] engineer@sistem.id
            # CHANGE  : Also update is_active and department in RadiusUserMetadata when provided in user_in
            # REASON  : Ensure user status (active/disabled) and department are persistent
            # IMPACT  : RadiusUserMetadata persistence
            # REF     : none
            if (
                user_in.full_name is not None
                or user_in.is_active is not None
                or user_in.department is not None
            ):
                stmt_meta = select(RadiusUserMetadata).where(
                    RadiusUserMetadata.username == username,
                )
                res_meta = await _exec_model(session, stmt_meta)
                db_meta = res_meta.first()

                if db_meta:
                    if user_in.full_name is not None:
                        db_meta.full_name = user_in.full_name
                    if user_in.is_active is not None:
                        db_meta.is_active = user_in.is_active
                    if user_in.department is not None:
                        db_meta.department = user_in.department
                    session.add(db_meta)
                else:
                    # Create if missing (for legacy users)
                    db_meta = RadiusUserMetadata(
                        username=username,
                        full_name=user_in.full_name,
                        is_active=user_in.is_active
                        if user_in.is_active is not None
                        else True,
                        department=user_in.department,
                        created_by=updated_by,
                    )
                    session.add(db_meta)

            # 6. Update Custom Attributes if provided
            if user_in.custom_attributes is not None:
                # 5a. Clear existing custom attributes (preserving password)
                await _exec_raw(
                    session,
                    delete(RadCheck).where(
                        RadCheck.username == username,
                        RadCheck.attribute != RADCHECK_PASSWORD_ATTR,
                    ),
                )
                await _exec_raw(
                    session,
                    delete(RadReply).where(RadReply.username == username),
                )

                # 5b. Insert new custom attributes
                for attr in user_in.custom_attributes:
                    # Guard: do not allow overriding Cleartext-Password from custom_attributes
                    if (
                        attr.kind == RadiusAttributeKind.CHECK
                        and attr.attribute == RADCHECK_PASSWORD_ATTR
                    ):
                        continue

                    if attr.kind == RadiusAttributeKind.CHECK:
                        db_check = RadCheck(
                            username=username,
                            attribute=attr.attribute,
                            op=attr.op,
                            value=attr.value,
                            created_by=updated_by,
                        )
                        session.add(db_check)
                    else:
                        db_reply = RadReply(
                            username=username,
                            attribute=attr.attribute,
                            op=attr.op,
                            value=attr.value,
                            created_by=updated_by,
                        )
                        session.add(db_reply)

            await session.commit()
            # Invalidate cache
            from app.core.cache import cache

            await cache.delete(f"radius:user:{username}")

            # Return updated object (re-fetch details logic might be better but basic return is fine)
            return primary

        except Exception:
            await session.rollback()
            logger.exception("radius.update_user.failed", username=username)
            raise

    # ------------------------------------------------------------------
    # UPDATE PASSWORD ONLY (Helper for Portal)
    # ------------------------------------------------------------------
    async def update_user_password(
        self,
        session: AsyncSession,
        username: str,
        new_password: str,
        encryption: str = "cleartext",
    ) -> bool:
        """Update user password specifically for Portal / Self-service.
        Supports cleartext only.
        """

        logger.info(
            "radius.update_password.start",
            username=username,
            encryption=encryption,
        )

        # 1. Normalize portal password storage to cleartext
        target_attr = "Cleartext-Password"
        target_value = new_password

        # 2. Get existing password entries
        stmt = select(RadCheck).where(
            RadCheck.username == username,
            RadCheck.attribute.in_(
                ["Cleartext-Password", "User-Password"],
            ),
        )
        res = await _exec_model(session, stmt)
        password_entries = res.all()

        try:
            if not password_entries:
                # Create new entry if none exists
                new_entry = RadCheck(
                    username=username,
                    attribute=target_attr,
                    op=":=",
                    value=target_value,
                    created_by="portal",
                    comment=f"Created via portal ({encryption})",
                )
                session.add(new_entry)
            else:
                # Update all existing password entries to the new format
                # We usually only want ONE password attribute, so we'll update the first
                # and delete the others to prevent conflicts.
                password_entries = sorted(
                    password_entries,
                    key=lambda entry: (
                        PASSWORD_ATTRIBUTE_PRIORITY.get(entry.attribute, 99),
                        -(entry.id or 0),
                    ),
                )
                primary = password_entries[0]
                primary.attribute = target_attr
                primary.value = target_value
                primary.op = ":="
                primary.comment = (
                    f"Updated via portal ({encryption}) at {datetime.now(UTC)}"
                )
                session.add(primary)

                # Delete redundant password attributes
                if len(password_entries) > 1:
                    for extra in password_entries[1:]:
                        await session.delete(extra)

            await session.commit()

            # Invalidate cache
            from app.core.cache import cache

            await cache.delete(f"radius:user:{username}")
            logger.info("radius.update_password.success", username=username)
            return True

        except Exception:
            await session.rollback()
            logger.exception("radius.update_password.failed", username=username)
            raise

    # ------------------------------------------------------------------
    # DELETE USER (bersih di semua tabel)
    # ------------------------------------------------------------------
    async def delete_user(
        self,
        session: AsyncSession,
        username: str,
    ) -> bool:
        """Delete RADIUS user from all related tables:
        - radcheck, radreply, radusergroup
        """
        logger.info("radius.delete_user.start", username=username)

        try:
            # Delete in 4 tables (RadReply, RadUserGroup, RadCheck, RadiusUserMetadata)
            await _exec_raw(
                session,
                delete(RadReply).where(RadReply.username == username),
            )
            await _exec_raw(
                session,
                delete(RadUserGroup).where(RadUserGroup.username == username),
            )
            await _exec_raw(
                session,
                delete(RadiusUserMetadata).where(
                    RadiusUserMetadata.username == username,
                ),
            )
            result = await _exec_raw(
                session,
                delete(RadCheck).where(RadCheck.username == username),
            )

            deleted_count = result.rowcount
            if deleted_count == 0:
                logger.warning("radius.delete_user.not_found", username=username)
                return False

            # Invalidate Cache
            from app.core.cache import cache

            await cache.delete(f"radius:user:{username}")

            logger.info(
                "radius.delete_user.success",
                username=username,
                deleted_radcheck=deleted_count,
            )
            return True

        except SAError as exc:
            await session.rollback()
            logger.exception("radius.delete_user.db_error", username=username)
            msg = "Failed to delete RADIUS user from database."
            raise RuntimeError(msg) from exc
        except Exception:
            await session.rollback()
            logger.exception("radius.delete_user.failed", username=username)
            raise

    # ------------------------------------------------------------------
    # USAGE ANALYTICS (radacct) - kecepatan / bandwidth per rentang waktu
    # ------------------------------------------------------------------
    async def get_user_usage_timeseries(
        self,
        session: AsyncSession,
        *,
        username: str,
        start: datetime,
        end: datetime,
        granularity: UsageGranularity = "day",
        nas_ip: str | None = None,
    ) -> RadiusUsageSummary:
        """Get user usage (download/upload) in time-series format.

        - Data fetched from radacct (acctinputoctets, acctoutputoctets)
        - Aggregated using date_trunc(granularity, acctstarttime)
        - Suitable for 'per hour/day/week/month' charts

        Notes:
        - Ensure index exists on (username, acctstarttime) in radacct table.
        - start & end expected in UTC (or consistent timezone).

        """
        if start >= end:
            msg = "Parameter start must be < end."
            raise ValueError(msg)

        logger.info(
            "radius.usage.timeseries.start",
            username=username,
            start=str(start),
            end=str(end),
            granularity=granularity,
            nas_ip=nas_ip,
        )

        # [OPTIMIZATION] Use Materialized Views ("Model is Truth")
        # Direct aggregation on RadAcct is too slow for large datasets.
        # We accept a ~30m (hourly) or ~24h (daily) lag for instant results.

        if granularity == "hour":
            # Use Hourly View
            stmt = select(
                AnalyticsHourlyUsage.bucket.label("bucket_start"),
                AnalyticsHourlyUsage.total_upload.label(
                    "bytes_in",
                ),  # Upload = Input to NAS
                AnalyticsHourlyUsage.total_download.label(
                    "bytes_out",
                ),  # Download = Output from NAS
            ).where(
                AnalyticsHourlyUsage.username == username,
                AnalyticsHourlyUsage.bucket >= start,
                AnalyticsHourlyUsage.bucket < end,
            )
            if nas_ip:
                stmt = stmt.where(AnalyticsHourlyUsage.nas_ip == nas_ip)

            stmt = stmt.order_by(AnalyticsHourlyUsage.bucket)

        elif granularity == "day":
            # Use Daily View
            stmt = select(
                AnalyticsDailyUsage.day_bucket.label("bucket_start"),
                AnalyticsDailyUsage.total_upload.label("bytes_in"),
                AnalyticsDailyUsage.total_download.label("bytes_out"),
            ).where(
                AnalyticsDailyUsage.username == username,
                AnalyticsDailyUsage.day_bucket >= start,
                AnalyticsDailyUsage.day_bucket < end,
            )
            if nas_ip:
                stmt = stmt.where(AnalyticsDailyUsage.nas_ip == nas_ip)

            stmt = stmt.order_by(AnalyticsDailyUsage.day_bucket)

        else:
            # Fallback for week/month: Aggregate Daily View (Fast!)
            # Much faster than aggregating raw RadAcct
            stmt = select(
                func.date_trunc(granularity, AnalyticsDailyUsage.day_bucket).label(
                    "bucket_start",
                ),
                func.sum(AnalyticsDailyUsage.total_upload).label("bytes_in"),
                func.sum(AnalyticsDailyUsage.total_download).label("bytes_out"),
            ).where(
                AnalyticsDailyUsage.username == username,
                AnalyticsDailyUsage.day_bucket >= start,
                AnalyticsDailyUsage.day_bucket < end,
            )
            if nas_ip:
                stmt = stmt.where(AnalyticsDailyUsage.nas_ip == nas_ip)

            stmt = stmt.group_by(text("bucket_start")).order_by(text("bucket_start"))

        try:
            res = await _exec_raw(session, stmt)
            rows = res.all()
        except SAError as exc:
            logger.exception("radius.usage.timeseries.db_error", username=username)
            msg = "Failed to read accounting data from database."
            raise RuntimeError(msg) from exc

        buckets: list[RadiusUsageBucket] = []
        for bucket_start, bytes_in, bytes_out in rows:
            buckets.append(
                RadiusUsageBucket(
                    bucket_start=bucket_start,
                    bytes_in=int(bytes_in or 0),
                    bytes_out=int(bytes_out or 0),
                ),
            )

        summary = RadiusUsageSummary(
            username=username,
            granularity=granularity,
            start=start,
            end=end,
            buckets=buckets,
        )

        logger.info(
            "radius.usage.timeseries.success",
            username=username,
            bucket_count=len(buckets),
            total_mib=summary.total_mib,
        )
        return summary

    async def get_user_usage_total(
        self,
        session: AsyncSession,
        *,
        username: str,
        start: datetime,
        end: datetime,
        nas_ip: str | None = None,
    ) -> dict[str, Any]:
        """User usage summary for a specific time range.

        Output suitable for dashboard card:
        - total_bytes_in / total_bytes_out / total_mib
        """
        if start >= end:
            msg = "Parameter start must be < end."
            raise ValueError(msg)

        logger.info(
            "radius.usage.total.start",
            username=username,
            start=str(start),
            end=str(end),
            nas_ip=nas_ip,
        )

        stmt = select(
            func.coalesce(func.sum(AnalyticsDailyUsage.total_upload), 0),
            func.coalesce(func.sum(AnalyticsDailyUsage.total_download), 0),
            func.coalesce(func.sum(AnalyticsDailyUsage.total_sessions), 0),
            # Calculate total duration: sum(sessions * avg_duration)
            func.coalesce(
                func.sum(
                    AnalyticsDailyUsage.total_sessions
                    * AnalyticsDailyUsage.avg_duration,
                ),
                0,
            ),
        ).where(
            AnalyticsDailyUsage.username == username,
            AnalyticsDailyUsage.day_bucket >= start,
            AnalyticsDailyUsage.day_bucket < end,
        )

        if nas_ip:
            stmt = stmt.where(AnalyticsDailyUsage.nas_ip == nas_ip)

        try:
            res = await _exec_raw(session, stmt)
            bytes_in, bytes_out, total_sessions, total_duration = res.one()
        except SAError as exc:
            logger.exception("radius.usage.total.db_error", username=username)
            msg = "Failed to read accounting summary from database."
            raise RuntimeError(
                msg,
            ) from exc

        bytes_in = int(bytes_in or 0)
        bytes_out = int(bytes_out or 0)
        total_sessions = int(total_sessions or 0)
        total_duration = int(total_duration or 0)

        total_bytes = bytes_in + bytes_out
        total_mib = round(total_bytes / (1024 * 1024), 2)

        logger.info(
            "radius.usage.total.success",
            username=username,
            total_mib=total_mib,
            total_sessions=total_sessions,
        )

        return {
            "username": username,
            "start": start,
            "end": end,
            "bytes_in": bytes_in,
            "bytes_out": bytes_out,
            "total_bytes": total_bytes,
            "total_mib": total_mib,
            "total_sessions": total_sessions,
            "total_duration_seconds": total_duration,
        }

    # ============================================================
    # CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    # ============================================================
    # [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE      : Prefer a per-NAS Rust flow continuous aggregate for selected-NAS
    #               trend reads and preserve the existing accounting fallback.
    # REASON      : The NAS detail chart passed a NAS IP but the endpoint only read
    #               RADIUS accounting aggregates, so active Rust flow telemetry was
    #               invisible when a NAS had no matching radacct projection.
    # RISK        : Flow records do not carry RADIUS session counts; the new
    #               projection must retain Rust ingress/egress semantics while
    #               generic network/user/group charts retain accounting behavior.
    # MITIGATION  : Activate the flow path only for a known NAS IP without a group
    #               filter, keep the response shape stable, read only the indexed
    #               projection, and fall back on unavailable/empty/error states.
    # TESTING     : NAS flow-source selection, accounting CIDR filtering, focused
    #               pytest, Ruff, and type checks.
    # APPROVAL    : Pending repository review.
    # REF         : NAS-FLOW-TREND-SOURCE-2026-08-29
    # ============================================================
    async def _query_nas_flow_usage(
        self,
        session: AsyncSession,
        *,
        nas_ip: str,
        granularity: UsageGranularity,
        limit: int,
        start_date: datetime | None,
        end_date: datetime | None,
    ) -> list[dict[str, Any]] | None:
        """Read selected-NAS flow aggregates without changing generic charts.

        ``None`` means the flow projection is not applicable, unavailable, or
        empty; callers may then use the existing accounting read path.
        """
        nas_result = await session.execute(
            select(Nas.id).where(Nas.nasname == nas_ip),
        )
        nas_row = nas_result.first()
        if not nas_row or nas_row[0] is None:
            return None

        now = datetime.now(UTC)
        effective_end = end_date or now
        if effective_end > now:
            effective_end = now
        lookback = {
            "hour": timedelta(hours=limit),
            "day": timedelta(days=limit),
            "week": timedelta(days=limit * 7),
            "month": timedelta(days=limit * 31),
            "year": timedelta(days=limit * 366),
        }[granularity]
        effective_start = start_date or (effective_end - lookback)
        if effective_start >= effective_end:
            return None

        bucket_unit = {
            "hour": "hour",
            "day": "day",
            "week": "week",
            "month": "month",
            "year": "year",
        }[granularity]
        projection_name = "flow_stats_nas_hourly"
        projection_exists = await _exec_raw(
            session,
            text("SELECT to_regclass('public.flow_stats_nas_hourly')"),
        )
        if projection_exists.scalar_one_or_none() is None:
            logger.info(
                "radius.usage.trends.flow_projection_unavailable",
                nas_id=int(nas_row[0]),
                nas_ip=nas_ip,
                projection=projection_name,
            )
            return None

        # Read the per-NAS continuous aggregate rather than scanning the raw
        # five-minute hypertable. The aggregate stores the Rust direction
        # contract and is indexed by device_id/time for bounded drilldowns.
        flow_statement = text(
            """
            SELECT
                date_trunc(CAST(:bucket_unit AS text), hour_bucket) AS time,
                COALESCE(SUM(upload_bytes), 0)::BIGINT AS upload,
                COALESCE(SUM(download_bytes), 0)::BIGINT AS download
            FROM flow_stats_nas_hourly
            WHERE device_id = :nas_id
              AND hour_bucket >= :start_date
              AND hour_bucket < :end_date
            GROUP BY date_trunc(CAST(:bucket_unit AS text), hour_bucket)
            ORDER BY time DESC
            LIMIT :limit
            """,
        )

        try:
            # A statement timeout aborts the current PostgreSQL transaction.
            # Keep the bounded probe in a savepoint so the accounting fallback
            # remains usable when a large hypertable is under pressure.
            async with session.begin_nested():
                await session.execute(text("SET LOCAL statement_timeout = '5000ms'"))
                result = await _exec_raw(
                    session,
                    flow_statement,
                    {
                        "bucket_unit": bucket_unit,
                        "start_date": effective_start,
                        "end_date": effective_end,
                        "nas_id": int(nas_row[0]),
                        "limit": limit,
                    },
                )
                rows = result.mappings().all()
        except SAError as exc:
            logger.warning(
                "radius.usage.trends.flow_query_failed",
                nas_ip=nas_ip,
                error=str(exc),
            )
            return None

        if not rows:
            logger.info(
                "radius.usage.trends.flow_projection_empty",
                nas_id=int(nas_row[0]),
                nas_ip=nas_ip,
                projection=projection_name,
                start=str(effective_start),
                end=str(effective_end),
            )
            return None

        logger.info(
            "radius.usage.trends.flow_source",
            nas_id=int(nas_row[0]),
            nas_ip=nas_ip,
            granularity=granularity,
            points=len(rows),
        )
        return [
            {
                "time": row["time"],
                "upload": int(row["upload"] or 0),
                "download": int(row["download"] or 0),
                "total": int((row["upload"] or 0) + (row["download"] or 0)),
                "sessions": 0,
            }
            for row in rows
        ]

    async def get_network_usage_stats(
        self,
        session: AsyncSession,
        granularity: UsageGranularity = "day",
        limit: int = 30,
        nas_ip: str | None = None,
        groupname: str | None = None,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
    ) -> list[dict[str, Any]]:
        """Get network-wide or filtered usage trends for dashboard charts.
        Aggregates data from AnalyticsDailyUsage or AnalyticsHourlyUsage.
        """
        limit = max(1, min(limit, 2000))

        if nas_ip and not groupname:
            flow_rows = await self._query_nas_flow_usage(
                session,
                nas_ip=nas_ip,
                granularity=granularity,
                limit=limit,
                start_date=start_date,
                end_date=end_date,
            )
            if flow_rows:
                return flow_rows

        async def _query_usage(
            model: type[AnalyticsDailyUsage] | type[AnalyticsHourlyUsage],
            bucket_col: Any,
        ) -> list[Any]:
            if granularity == "week":
                bucket_expr = func.date_trunc("week", bucket_col)
            elif granularity == "month":
                bucket_expr = func.date_trunc("month", bucket_col)
            elif granularity == "year":
                bucket_expr = func.date_trunc("year", bucket_col)
            else:
                bucket_expr = bucket_col

            stmt = select(
                bucket_expr.label("time"),
                func.sum(model.total_upload).label("upload"),
                func.sum(model.total_download).label("download"),
                func.sum(
                    model.session_count
                    if model is AnalyticsHourlyUsage
                    else model.total_sessions,
                ).label("sessions"),
            )

            if start_date:
                stmt = stmt.where(bucket_col >= start_date)
            if end_date:
                stmt = stmt.where(bucket_col < end_date)
            if nas_ip:
                stmt = stmt.where(func.host(model.nas_ip) == nas_ip)
            if groupname and hasattr(model, "groupname"):
                stmt = stmt.where(model.groupname == groupname)

            stmt = stmt.group_by(bucket_expr).order_by(bucket_expr.desc()).limit(limit)

            res = await _exec_raw(session, stmt)
            return res.all()

        async def _query_from_radacct() -> list[Any]:
            bucket_expr = func.date_trunc(
                "hour" if granularity == "hour" else granularity,
                RadAcct.acctstarttime,
            )
            stmt = select(
                bucket_expr.label("time"),
                func.coalesce(func.sum(RadAcct.acctoutputoctets), 0).label("upload"),
                func.coalesce(func.sum(RadAcct.acctinputoctets), 0).label("download"),
                func.count(RadAcct.acctsessionid).label("sessions"),
            )

            if groupname:
                stmt = stmt.join(
                    RadUserGroup,
                    RadUserGroup.username == RadAcct.username,
                )
                stmt = stmt.where(RadUserGroup.groupname == groupname)
            if start_date:
                stmt = stmt.where(RadAcct.acctstarttime >= start_date)

            # [SAFETY] Apply 30s buffer to real-time queries to ensure accounting data stability
            effective_end = end_date
            if not effective_end:
                effective_end = datetime.now(UTC) - timedelta(seconds=30)

            stmt = stmt.where(RadAcct.acctstarttime < effective_end)
            if nas_ip:
                stmt = stmt.where(func.host(RadAcct.nasipaddress) == nas_ip)

            stmt = stmt.group_by(bucket_expr).order_by(bucket_expr.desc()).limit(limit)

            res = await _exec_raw(session, stmt)
            return res.all()

        # [2026-08-18]
        # CHANGE  : For hourly granularity, execute the continuous 24-hour CTE directly and return immediately.
        # REASON  : Prevents mapper initialization exceptions and guarantees continuous 24-hour data fidelity directly from PostgreSQL.
        # IMPACT  : /stats/network/trends?granularity=hour — accurate traffic, sessions, and throughput trends.
        # REF     : NAS-TREND-FIDELITY-2026-08-18
        if granularity == "hour":
            window_start: datetime = (
                start_date
                if start_date is not None
                else datetime.now(UTC) - timedelta(hours=limit - 1)
            )
            window_end: datetime = (
                end_date if end_date is not None else datetime.now(UTC)
            )

            params: dict[str, Any] = {
                "window_start": window_start,
                "window_end": window_end,
                "nas_ip": nas_ip,
                "limit": limit,
            }

            continuous_sql = text("""
                WITH slots AS (
                    SELECT generate_series(
                        date_trunc('hour', cast(:window_start AS timestamptz)),
                        date_trunc('hour', cast(:window_end AS timestamptz)),
                        '1 hour'::interval
                    ) AS slot
                ),
                traffic AS (
                    SELECT
                        date_trunc('hour', bucket) AS slot,
                        COALESCE(SUM(total_upload), 0) AS upload,
                        COALESCE(SUM(total_download), 0) AS download
                    FROM analytics_hourly_usage
                    WHERE (cast(:nas_ip AS text) IS NULL OR host(nas_ip) = cast(:nas_ip AS text))
                    GROUP BY date_trunc('hour', bucket)
                ),
                active_sess AS (
                    SELECT
                        s.slot,
                        COUNT(r.radacctid) AS sessions
                    FROM slots s
                    LEFT JOIN radacct r ON (
                        r.acctstarttime < s.slot + '1 hour'::interval
                        AND (r.acctstoptime IS NULL OR r.acctstoptime > s.slot)
                        AND (cast(:nas_ip AS text) IS NULL OR host(r.nasipaddress) = cast(:nas_ip AS text))
                    )
                    GROUP BY s.slot
                )
                SELECT
                    s.slot AS time,
                    COALESCE(t.upload, 0) AS upload,
                    COALESCE(t.download, 0) AS download,
                    COALESCE(t.upload, 0) + COALESCE(t.download, 0) AS total,
                    COALESCE(a.sessions, 0) AS sessions
                FROM slots s
                LEFT JOIN traffic t ON t.slot = s.slot
                LEFT JOIN active_sess a ON a.slot = s.slot
                ORDER BY s.slot DESC
                LIMIT :limit
            """)

            try:
                continuous_result = await _exec_raw(session, continuous_sql, params)
                continuous_rows = continuous_result.mappings().all()

                return [
                    {
                        "time": crow["time"],
                        "upload": int(crow["upload"] or 0),
                        "download": int(crow["download"] or 0),
                        "total": int(crow["total"] or 0),
                        "sessions": int(crow["sessions"] or 0),
                        "upload_mbps": round(
                            (float(crow["upload"] or 0) * 8) / 3_600_000_000,
                            3,
                        ),
                        "download_mbps": round(
                            (float(crow["download"] or 0) * 8) / 3_600_000_000,
                            3,
                        ),
                    }
                    for crow in continuous_rows
                ]
            except Exception as e:
                logger.warning(
                    "radius.usage.trends.continuous_query_failed",
                    error=str(e),
                )

        # Non-hourly granularities (day, week, month):
        rows = await _query_usage(
            AnalyticsDailyUsage,
            AnalyticsDailyUsage.day_bucket,
        )
        if not rows:
            logger.info(
                "radius.usage.trends.fallback_hourly",
                granularity=granularity,
                nas_ip=nas_ip,
                groupname=groupname,
            )
            rows = await _query_usage(
                AnalyticsHourlyUsage,
                AnalyticsHourlyUsage.bucket,
            )
        if not rows:
            logger.info(
                "radius.usage.trends.fallback_radacct",
                granularity=granularity,
                reason="daily_and_hourly_empty",
                nas_ip=nas_ip,
                groupname=groupname,
            )
            rows = await _query_from_radacct()

        return [
            {
                "time": row.time,
                "upload": int(row.upload or 0),
                "download": int(row.download or 0),
                "total": int((row.upload or 0) + (row.download or 0)),
                "sessions": int(row.sessions or 0),
            }
            for row in rows
        ]

    async def get_radius_stats(self, session: AsyncSession) -> dict[str, Any]:
        """Aggregate stats for dashboard cards.
        Delegates to AnalyticsService for unified metric aggregation.
        """
        from app.domains.analytics.services.analytics_service import AnalyticsService

        analytics = AnalyticsService()

        summary = await analytics.get_dashboard_summary(session)

        return {
            "total_users": summary.get("total_users", 0),
            "active_sessions": summary.get("active_sessions", 0),
            "today_bandwidth_bytes": summary.get("today_bandwidth_bytes", 0),
            "today_bandwidth_mib": summary.get("today_bandwidth_mib", 0),
        }

    async def get_failed_logins(
        self,
        session: AsyncSession,
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        """Get recent failed login attempts from radpostauth."""
        stmt = (
            select(RadPostAuth)
            .where(RadPostAuth.reply == "Access-Reject")
            .order_by(RadPostAuth.authdate.desc())
            .limit(limit)
        )
        res = await _exec_model(session, stmt)
        rows = res.all()

        return [
            {
                "username": r.username,
                "date": r.authdate,
                "reason": "Access-Reject",
            }
            for r in rows
        ]

    async def get_top_consumers(
        self,
        session: AsyncSession,
        category: Literal["user", "nas", "group"] = "user",
        limit: int = 10,
        days: int = 7,
    ) -> list[dict[str, Any]]:
        """Identify top bandwidth consumers in the network."""
        since = datetime.now(UTC) - timedelta(days=days)

        if category == "user":
            stmt = (
                select(
                    AnalyticsDailyUsage.username.label("identity"),
                    func.sum(
                        AnalyticsDailyUsage.total_upload
                        + AnalyticsDailyUsage.total_download,
                    ).label("total_bytes"),
                    func.sum(AnalyticsDailyUsage.total_sessions).label("sessions"),
                )
                .where(AnalyticsDailyUsage.day_bucket >= since)
                .group_by(AnalyticsDailyUsage.username)
            )
        elif category == "nas":
            stmt = (
                select(
                    AnalyticsDailyUsage.nas_ip.label("identity"),
                    func.sum(
                        AnalyticsDailyUsage.total_upload
                        + AnalyticsDailyUsage.total_download,
                    ).label("total_bytes"),
                    func.sum(AnalyticsDailyUsage.total_sessions).label("sessions"),
                )
                .where(AnalyticsDailyUsage.day_bucket >= since)
                .group_by(AnalyticsDailyUsage.nas_ip)
            )
        else:  # group
            # Assuming AnalyticsDailyUsage has groupname, if not we join
            stmt = (
                select(
                    AnalyticsDailyUsage.groupname.label("identity"),
                    func.sum(
                        AnalyticsDailyUsage.total_upload
                        + AnalyticsDailyUsage.total_download,
                    ).label("total_bytes"),
                    func.sum(AnalyticsDailyUsage.total_sessions).label("sessions"),
                )
                .where(AnalyticsDailyUsage.day_bucket >= since)
                .group_by(AnalyticsDailyUsage.groupname)
            )

        stmt = stmt.order_by(text("total_bytes DESC")).limit(limit)

        res = await _exec_raw(session, stmt)
        rows = res.all()

        return [
            {
                "identity": r.identity,
                "total_bytes": int(r.total_bytes or 0),
                "total_mib": round(int(r.total_bytes or 0) / (1024 * 1024), 2),
                "sessions": int(r.sessions or 0),
            }
            for r in rows
        ]

    async def get_nas_analytics(
        self,
        session: AsyncSession,
        nas_id: int,
    ) -> dict[str, Any]:
        """Get detailed analytics for a specific NAS device."""
        # 1. Get NAS details
        from app.domains.radius.services.nas_service import nas_service

        nas = await nas_service.get(session, id=nas_id)
        if not nas:
            return {}

        # 2. Get stats (including aliases)
        from sqlalchemy import or_

        stats_stmt = select(
            func.count(distinct(RadAcct.username)).label("unique_users"),
            func.count(RadAcct.acctsessionid).label("total_sessions"),
            func.sum(RadAcct.acctinputoctets).label("upload"),
            func.sum(RadAcct.acctoutputoctets).label("download"),
        ).where(
            or_(
                cast(RadAcct.nasipaddress, String) == nas.nasname,
                RadAcct.nasipaddress.in_(nas.aliases or []),
            ),
        )

        res = await _exec_raw(session, stats_stmt)
        row = res.one()

        from app.domains.radius.services.nas_health_service import nas_health_service

        health_status = await nas_health_service.check_nas(nas)

        return {
            "nas_id": nas_id,
            "nasname": nas.nasname,
            "shortname": nas.shortname,
            "unique_users": int(row.unique_users or 0),
            "total_sessions": int(row.total_sessions or 0),
            "total_bytes": int((row.upload or 0) + (row.download or 0)),
            "health": health_status,
        }

    # ------------------------------------------------------------------
    # ACCOUNTING & AUTH LOGS (NOC DASHBOARD)
    # ------------------------------------------------------------------
    async def get_accounting_records(
        self,
        session: AsyncSession,
        nas_ip: str | None = None,
        username: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[RadAcct], int]:
        """Get paginated accounting records with optional filters."""
        stmt = select(RadAcct).order_by(RadAcct.acctstarttime.desc())

        if nas_ip:
            stmt = stmt.where(RadAcct.nasipaddress == nas_ip)
        if username:
            stmt = stmt.where(RadAcct.username == username)

        # Count total for pagination
        count_stmt = select(func.count()).select_from(stmt.subquery())
        total_res = await _exec_raw(session, count_stmt)
        total = total_res.scalar() or 0

        # Fetch items
        stmt = stmt.limit(limit).offset(offset)
        res = await _exec_model(session, stmt)
        items = list(res.all())

        return items, total

    async def get_auth_logs(
        self,
        session: AsyncSession,
        username: str | None = None,
        reply: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[RadPostAuth], int]:
        """Get paginated authentication logs with optional filters."""
        stmt = select(RadPostAuth).order_by(RadPostAuth.authdate.desc())

        if username:
            stmt = stmt.where(RadPostAuth.username == username)
        if reply:
            stmt = stmt.where(RadPostAuth.reply == reply)

        # Count total
        count_stmt = select(func.count()).select_from(stmt.subquery())
        total_res = await _exec_raw(session, count_stmt)
        total = total_res.scalar() or 0

        # Fetch items
        stmt = stmt.limit(limit).offset(offset)
        res = await _exec_model(session, stmt)
        items = list(res.all())

        return items, total


# Singleton Instance
radius_service = RadiusService()
