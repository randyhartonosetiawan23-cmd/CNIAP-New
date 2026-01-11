"""
RADIUS Session Cache Service - Campus NMS vNext
===============================================

[PERF] Redis-backed cache for RADIUS active sessions using Cache-Aside pattern.

Pattern: Cache-Aside with TTL
- Check Redis first (fast path)
- Fallback to Database on cache miss
- Warm cache after DB query
- Explicit invalidation on session end (CoA/Disconnect)

Cache Keys:
- radius:session:active:{username} -> JSON list of active session IDs
- radius:session:data:{acctuniqueid} -> Session details JSON
- radius:user:profile:{username} -> User profile + groups JSON

OWASP Considerations:
- No sensitive data in cache (passwords, secrets)
- TTL-based expiration for data freshness
- Graceful degradation when Redis unavailable
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from structlog import get_logger

from app.core.cache import cache

if TYPE_CHECKING:
    from app.domains.radius.models.radius_models import RadAcct

logger = get_logger("radius.session_cache")


class RadiusSessionCache:
    """
    [PERF] Redis cache layer for RADIUS session queries.

    Reduces database load by caching:
    - Active session lists per user
    - Session data by unique ID
    - User profiles with group membership

    All cache operations are fail-safe - on Redis errors,
    operations return None/False and fallback to DB queries.
    """

    # Cache key prefixes
    PREFIX_ACTIVE = "radius:session:active"
    PREFIX_DATA = "radius:session:data"
    PREFIX_PROFILE = "radius:user:profile"

    # TTL Settings (seconds)
    TTL_ACTIVE_SESSION = 300  # 5 minutes - balances freshness vs DB load
    TTL_SESSION_DATA = 600  # 10 minutes - session data changes less often
    TTL_USER_PROFILE = 600  # 10 minutes - profile rarely changes

    # =========================================================================
    # ACTIVE SESSION CACHE
    # =========================================================================

    async def get_active_sessions(self, username: str) -> list[dict[str, Any]] | None:
        """
        Get active sessions for user from cache.

        Args:
            username: RADIUS username

        Returns:
            List of session dicts if cached, None if cache miss
        """
        if not cache.redis:
            return None

        try:
            key = f"{self.PREFIX_ACTIVE}:{username}"
            cached = await cache.get(key)

            if cached:
                logger.debug(
                    "session_cache.hit",
                    username=username,
                    session_count=len(cached),
                )
                return cached

            logger.debug("session_cache.miss", username=username)
            return None

        except Exception as e:
            logger.warning(
                "session_cache.get_error",
                username=username,
                error=str(e),
            )
            return None

    async def set_active_sessions(
        self,
        username: str,
        sessions: list[dict[str, Any]],
    ) -> bool:
        """
        Cache active sessions for user.

        Args:
            username: RADIUS username
            sessions: List of session dicts (serializable)

        Returns:
            True if cached successfully, False otherwise
        """
        if not cache.redis:
            return False

        try:
            key = f"{self.PREFIX_ACTIVE}:{username}"
            await cache.set(key, sessions, ttl=self.TTL_ACTIVE_SESSION)

            logger.debug(
                "session_cache.set",
                username=username,
                session_count=len(sessions),
                ttl=self.TTL_ACTIVE_SESSION,
            )
            return True

        except Exception as e:
            logger.warning(
                "session_cache.set_error",
                username=username,
                error=str(e),
            )
            return False

    async def invalidate_user_sessions(self, username: str) -> bool:
        """
        Invalidate all cached sessions for user.

        Called on:
        - User logout
        - Password change
        - CoA disconnect
        - Account disable

        Args:
            username: RADIUS username

        Returns:
            True if invalidated, False on error
        """
        if not cache.redis:
            return False

        try:
            key = f"{self.PREFIX_ACTIVE}:{username}"
            await cache.delete(key)

            # Also clear profile cache
            profile_key = f"{self.PREFIX_PROFILE}:{username}"
            await cache.delete(profile_key)

            logger.info(
                "session_cache.invalidated",
                username=username,
            )
            return True

        except Exception as e:
            logger.warning(
                "session_cache.invalidate_error",
                username=username,
                error=str(e),
            )
            return False

    # =========================================================================
    # SESSION DATA CACHE
    # =========================================================================

    async def get_session_data(self, acctuniqueid: str) -> dict[str, Any] | None:
        """
        Get single session data from cache.

        Args:
            acctuniqueid: RADIUS accounting unique ID

        Returns:
            Session dict if cached, None if miss
        """
        if not cache.redis:
            return None

        try:
            key = f"{self.PREFIX_DATA}:{acctuniqueid}"
            return await cache.get(key)
        except Exception as e:
            logger.warning(
                "session_cache.get_data_error",
                acctuniqueid=acctuniqueid,
                error=str(e),
            )
            return None

    async def set_session_data(
        self,
        acctuniqueid: str,
        session_data: dict[str, Any],
    ) -> bool:
        """
        Cache single session data.

        Args:
            acctuniqueid: RADIUS accounting unique ID
            session_data: Session details dict

        Returns:
            True if cached, False on error
        """
        if not cache.redis:
            return False

        try:
            key = f"{self.PREFIX_DATA}:{acctuniqueid}"
            await cache.set(key, session_data, ttl=self.TTL_SESSION_DATA)
            return True
        except Exception as e:
            logger.warning(
                "session_cache.set_data_error",
                acctuniqueid=acctuniqueid,
                error=str(e),
            )
            return False

    async def invalidate_session(self, acctuniqueid: str) -> bool:
        """
        Invalidate single session from cache.

        Called when session ends (Stop packet or CoA).

        Args:
            acctuniqueid: RADIUS accounting unique ID

        Returns:
            True if invalidated, False on error
        """
        if not cache.redis:
            return False

        try:
            key = f"{self.PREFIX_DATA}:{acctuniqueid}"
            await cache.delete(key)

            logger.debug(
                "session_cache.session_invalidated",
                acctuniqueid=acctuniqueid,
            )
            return True
        except Exception as e:
            logger.warning(
                "session_cache.invalidate_session_error",
                acctuniqueid=acctuniqueid,
                error=str(e),
            )
            return False

    # =========================================================================
    # USER PROFILE CACHE
    # =========================================================================

    async def get_user_profile(self, username: str) -> dict[str, Any] | None:
        """
        Get user profile with groups from cache.

        Args:
            username: RADIUS username

        Returns:
            Profile dict with groups if cached, None if miss
        """
        if not cache.redis:
            return None

        try:
            key = f"{self.PREFIX_PROFILE}:{username}"
            return await cache.get(key)
        except Exception as e:
            logger.warning(
                "session_cache.get_profile_error",
                username=username,
                error=str(e),
            )
            return None

    async def set_user_profile(
        self,
        username: str,
        profile: dict[str, Any],
    ) -> bool:
        """
        Cache user profile with groups.

        Args:
            username: RADIUS username
            profile: Profile dict with groups list

        Returns:
            True if cached, False on error
        """
        if not cache.redis:
            return False

        try:
            key = f"{self.PREFIX_PROFILE}:{username}"
            await cache.set(key, profile, ttl=self.TTL_USER_PROFILE)
            return True
        except Exception as e:
            logger.warning(
                "session_cache.set_profile_error",
                username=username,
                error=str(e),
            )
            return False

    # =========================================================================
    # BULK OPERATIONS
    # =========================================================================

    async def invalidate_all_sessions(self) -> int:
        """
        Invalidate all cached sessions.

        Use sparingly - for maintenance/emergency only.

        Returns:
            Number of keys deleted
        """
        if not cache.redis:
            return 0

        try:
            count = 0
            count += await cache.clear_pattern(f"{self.PREFIX_ACTIVE}:*")
            count += await cache.clear_pattern(f"{self.PREFIX_DATA}:*")
            count += await cache.clear_pattern(f"{self.PREFIX_PROFILE}:*")

            logger.info(
                "session_cache.all_invalidated",
                keys_deleted=count,
            )
            return count
        except Exception as e:
            logger.exception(
                "session_cache.invalidate_all_error",
                error=str(e),
            )
            return 0

    # =========================================================================
    # HELPER: MODEL TO DICT CONVERSION
    # =========================================================================

    @staticmethod
    def session_to_dict(session: RadAcct) -> dict[str, Any]:
        """
        Convert RadAcct model to cache-safe dict.

        [SECURITY] Only includes non-sensitive fields.

        Args:
            session: RadAcct model instance

        Returns:
            Dict safe for caching/JSON serialization
        """
        return {
            "radacctid": session.radacctid,
            "acctsessionid": session.acctsessionid,
            "acctuniqueid": session.acctuniqueid,
            "username": session.username,
            "groupname": session.groupname,
            "nasipaddress": session.nasipaddress,
            "nasportid": session.nasportid,
            "acctstarttime": (
                session.acctstarttime.isoformat() if session.acctstarttime else None
            ),
            "acctsessiontime": session.acctsessiontime,
            "acctinputoctets": session.acctinputoctets,
            "acctoutputoctets": session.acctoutputoctets,
            "calledstationid": session.calledstationid,
            "callingstationid": session.callingstationid,
            "framedipaddress": session.framedipaddress,
        }


# Global singleton instance
radius_session_cache = RadiusSessionCache()
