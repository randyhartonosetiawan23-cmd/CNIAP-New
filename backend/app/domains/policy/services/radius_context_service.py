"""RADIUS User Context Service - CNIAP Policy Engine.

Enriches policy evaluation context with RADIUS user attributes.
Provides domain, group, and session information for fine-grained access control.

Standards:
- RFC 2865 (RADIUS)
- OWASP ASVS V4.1 (Access Control)
- Zero Trust Architecture (NIST SP 800-207)
"""

import re
from typing import TYPE_CHECKING, Any

from sqlalchemy import func, select
from structlog import get_logger

from app.core.cache import cache

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.radius_context")


class RadiusContextService:
    """Service for injecting RADIUS user-related context into policy evaluation.

    This enables policies like:
    - "Block guest users after midnight"
    - "Allow only university domain users to access lab network"
    - "Limit users with more than 3 active sessions"
    """

    @staticmethod
    def extract_domain(username: str) -> str:
        """Extract domain from User-Name attribute.

        Examples:
        - "john@university.ac.id" -> "university.ac.id"
        - "student\\john" -> "student"  (NT-Domain format)
        - "john" -> "local"

        """
        if not username:
            return "unknown"

        # Email format: user@domain
        if "@" in username:
            parts = username.split("@")
            return parts[1].lower() if len(parts) > 1 else "local"

        # NT-Domain format: DOMAIN\user
        if "\\" in username:
            parts = username.split("\\")
            return parts[0].lower() if len(parts) > 1 else "local"

        # Plain username
        return "local"

    @staticmethod
    def extract_username_part(username: str) -> str:
        """Extract just the username part (without domain).
        """
        if not username:
            return "unknown"

        if "@" in username:
            return username.split("@", maxsplit=1)[0].lower()

        if "\\" in username:
            parts = username.split("\\")
            return parts[1].lower() if len(parts) > 1 else username.lower()

        return username.lower()

    @staticmethod
    def detect_user_type(username: str) -> str:
        """Heuristically detect user type based on username pattern.

        Returns: 'student', 'staff', 'guest', 'admin', 'service', 'unknown'
        """
        if not username:
            return "unknown"

        username_lower = username.lower()

        # Guest patterns
        guest_patterns = [
            r"^guest",
            r"^hotspot_",
            r"^visitor",
            r"^tamu",  # Indonesian: guest
            r"@guest\.",
            r"@hotspot\.",
        ]
        for pattern in guest_patterns:
            if re.search(pattern, username_lower):
                return "guest"

        # Student patterns (Indonesian university common patterns)
        student_patterns = [
            r"^[0-9]{8,12}@",  # NIM format: 2021001234@
            r"@mhs\.",  # @mhs.university.ac.id
            r"@student\.",
            r"^mhs",
            r"@mahasiswa\.",
        ]
        for pattern in student_patterns:
            if re.search(pattern, username_lower):
                return "student"

        # Staff patterns
        staff_patterns = [
            r"^nip[0-9]",  # NIP format: nip199301...
            r"@dosen\.",  # Indonesian: lecturer
            r"@staff\.",
            r"@pegawai\.",  # Indonesian: employee
            r"@tendik\.",  # Indonesian: education staff
        ]
        for pattern in staff_patterns:
            if re.search(pattern, username_lower):
                return "staff"

        # Admin patterns
        admin_patterns = [
            r"^admin",
            r"^root",
            r"^superuser",
            r"^noc",
            r"^helpdesk",
        ]
        for pattern in admin_patterns:
            if re.search(pattern, username_lower):
                return "admin"

        # Service account patterns
        service_patterns = [
            r"^svc_",
            r"^service_",
            r"^radius_",
            r"^api_",
            r"^system",
        ]
        for pattern in service_patterns:
            if re.search(pattern, username_lower):
                return "service"

        return "unknown"

    async def get_active_session_count(
        self,
        session: AsyncSession,
        username: str,
    ) -> int:
        """Count active RADIUS sessions for a user.

        Used to detect session sharing/abuse and for dynamic bandwidth splitting.
        [PERF] Priority: Redis DB 1 (Real-time Go Engine Cache) -> Fallback SQL
        """
        # [2026-05-06] Antigravity
        # CHANGE  : Use Redis DB 1 for session counting
        # REASON  : Go Engine updates Redis immediately, whereas SQL (FreeRADIUS) may have lag.
        # IMPACT  : Real-time accuracy for bandwidth splitting logout transitions.
        try:
            import ssl

            import redis.asyncio as redis

            from app.core.config import settings

            # Go Engine uses DB 1 for session cache
            redis_url = str(settings.redis_uri).rsplit("/", 1)[0] + "/1"

            # [SECURITY] Use same SSL params as app.core.cache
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
                redis_url,
                decode_responses=True,
                **ssl_params,
            )

            async with r:
                user_session_key = f"radius:user_sessions:{username}"

                # [RESILIENCE] Retry up to 3 times with 100ms delay to handle race condition
                # where Go Engine hasn't finished writing to Redis yet.
                import asyncio
                for _attempt in range(3):
                    count = await r.scard(user_session_key)
                    if count > 0:
                        break
                    await asyncio.sleep(0.1)

                if count > 0:
                    logger.debug(
                        "radius.session_count.redis_hit",
                        username=username,
                        count=count,
                    )
                    return count

        except Exception as e:
            logger.warning("radius.session_count.redis_failed", error=str(e))

        # Fallback to SQL if Redis is empty or fails
        try:
            from app.domains.radius.models.radius_models import RadAcct

            stmt = select(func.count(RadAcct.radacctid)).where(
                RadAcct.username == username,
                RadAcct.acctstoptime.is_(None),
            )
            result = await session.execute(stmt)
            count = result.scalar() or 0

            logger.debug(
                "radius.session_count.sql_fallback",
                username=username,
                active_sessions=count,
            )
            return count

        except Exception as e:
            logger.warning("radius.session_count.sql_failed", error=str(e))
            return 0

    async def get_user_status(
        self,
        session: AsyncSession,
        username: str,
    ) -> str:
        """Get user account status from internal database.

        Returns: 'active', 'suspended', 'expired', 'unknown'
        """
        try:
            from app.domains.radius.models.radius_models import RadCheck

            # Check for Auth-Type := Reject (suspended)
            stmt = select(RadCheck).where(
                RadCheck.username == username,
                RadCheck.attribute == "Auth-Type",
                RadCheck.value == "Reject",
            )
            result = await session.execute(stmt)
            if result.scalars().first():
                return "suspended"

            # Check for disabled account
            stmt = select(RadCheck).where(
                RadCheck.username == username,
                RadCheck.attribute == "User-Profile",
                RadCheck.value == "disabled",
            )
            result = await session.execute(stmt)
            if result.scalars().first():
                return "suspended"

            # Check for expiration
            stmt = select(RadCheck).where(
                RadCheck.username == username,
                RadCheck.attribute == "Expiration",
            )
            result = await session.execute(stmt)
            expiration_check = result.scalars().first()
            if expiration_check:
                # Parse FreeRADIUS Expiration format (e.g., "Jan 01 2026 00:00:00")
                from datetime import UTC, datetime

                try:
                    exp_date = datetime.strptime(
                        expiration_check.value,
                        "%b %d %Y %H:%M:%S",
                    ).replace(tzinfo=UTC)
                    if datetime.now(UTC) > exp_date:
                        return "expired"
                except ValueError:
                    pass  # Invalid format, assume active
                return "active"

            return "active"

        except Exception as e:
            logger.warning("radius.user_status.error", error=str(e))
            return "unknown"

    async def get_user_group(
        self,
        session: AsyncSession,
        username: str,
    ) -> str:
        """Get user's RADIUS group membership.

        Priority: Cache -> RadUserGroup table
        """
        try:
            # Try cache first
            cache_key = f"radius:user_group:{username}"
            if cache.redis:
                cached = await cache.redis.get(cache_key)
                if cached:
                    return cached.decode() if isinstance(cached, bytes) else cached

            from app.domains.radius.models.radius_models import RadUserGroup

            stmt = (
                select(RadUserGroup.groupname)
                .where(RadUserGroup.username == username)
                .limit(1)
            )
            result = await session.execute(stmt)
            group = result.scalar()

            if group:
                # Cache for 5 minutes
                if cache.redis:
                    await cache.redis.set(cache_key, group, ex=300)
                return group

            return "default"

        except Exception as e:
            logger.warning("radius.user_group.error", error=str(e))
            return "default"


# Singleton instance
radius_context_service = RadiusContextService()


async def inject_radius_user_context(
    context: dict[str, Any],
    session: AsyncSession | None = None,
) -> dict[str, Any]:
    """Inject RADIUS user context into policy evaluation context.

    Injected keys:
    - User-Domain: Extracted domain from User-Name
    - User-Part: Username without domain
    - User-Type: Detected user type (student, staff, guest, etc.)
    - User-Group: RADIUS group membership (if session provided)
    - Session-Count: Active session count (if session provided)
    - Account-Status: User account status (if session provided)
    - Is-Guest: Boolean flag for guest users
    """
    username = context.get("User-Name", "")

    if not username:
        return context

    # Static extractions (no DB needed)
    context["User-Domain"] = radius_context_service.extract_domain(username)
    context["User-Part"] = radius_context_service.extract_username_part(username)
    context["User-Type"] = radius_context_service.detect_user_type(username)
    context["Is-Guest"] = context["User-Type"] == "guest"

    # DB-dependent extractions
    if session:
        try:
            user_group = await radius_context_service.get_user_group(
                session,
                username,
            )
            context["User-Group"] = user_group
            context["Session-Count"] = str(await radius_context_service.get_active_session_count(session, username))
            context["Account-Status"] = await radius_context_service.get_user_status(
                session,
                username,
            )

            # Inject Profile settings (Safe Lookup)
            from sqlmodel import select

            from app.domains.radius.models.radius_models import RadiusProfile

            stmt = select(RadiusProfile).where(RadiusProfile.name == user_group)
            res = await session.execute(stmt)
            profile = res.scalars().first()
            if profile:
                context["Profile-Auto-Disconnect-Oldest"] = str(profile.auto_disconnect_oldest).lower()
                context["Profile-Dynamic-Bandwidth-Split"] = str(profile.dynamic_bandwidth_split).lower()
                context["Profile-Simultaneous-Use"] = str(profile.simultaneous_use or 999)
                if profile.bandwidth_profile_id:
                    context["Profile-Bandwidth-ID"] = str(profile.bandwidth_profile_id)
            else:
                # [2026-05-10] engineer@sistem.id
                # CHANGE  : Use setdefault to preserve existing context (testing/simulation)
                # REASON  : Allows external injection of profile attributes without being
                #           overwritten by defaults when profile is missing.
                context.setdefault("Profile-Auto-Disconnect-Oldest", "false")
                context.setdefault("Profile-Dynamic-Bandwidth-Split", "false")
                context.setdefault("Profile-Simultaneous-Use", "999")

        except Exception as e:
            logger.exception("radius.context.db_lookup_failed", username=username, error=str(e))
            # Safe defaults on DB failure
            context["User-Group"] = "default"
            context["Session-Count"] = "0"
            context["Account-Status"] = "unknown"
            context["Profile-Auto-Disconnect-Oldest"] = "false"
            context["Profile-Dynamic-Bandwidth-Split"] = "false"
            context["Profile-Simultaneous-Use"] = "999"

    else:
        # [2026-05-10] engineer@sistem.id
        # CHANGE  : Use setdefault to preserve existing context (testing/simulation)
        # REASON  : Prevents defaults from overwriting manually injected test attributes.
        context.setdefault("User-Group", "default")
        context.setdefault("Session-Count", "0")
        context.setdefault("Account-Status", "unknown")
        context.setdefault("Profile-Auto-Disconnect-Oldest", "false")
        context.setdefault("Profile-Dynamic-Bandwidth-Split", "false")
        context.setdefault("Profile-Simultaneous-Use", "999")

    logger.debug(
        "radius.context.injected",
        username=username,
        domain=context.get("User-Domain"),
        user_type=context.get("User-Type"),
    )

    return context
