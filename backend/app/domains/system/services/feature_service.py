# Feature Flag Service
"""
Service layer for Feature Toggle System.
Provides caching for fast feature checks in middleware.
"""

from datetime import UTC, datetime
from typing import TYPE_CHECKING, ClassVar

from sqlmodel import select
from structlog import get_logger

from app.domains.system.models.feature_flag import FEATURE_REGISTRY, FeatureFlag

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("feature_service")


class FeatureService:
    """
    Feature Flag Service.

    [PERFORMANCE] Uses in-memory cache for fast is_enabled() checks.
    [SECURITY] Only SuperAdmin can toggle features via API.
    """

    # Class-level cache (shared across instances)
    _feature_cache: ClassVar[dict[str, bool]] = {}
    _cache_loaded: ClassVar[bool] = False

    async def seed_features(self, session: AsyncSession) -> dict[str, int]:
        """
        Seed initial features from registry.

        Idempotent: only creates if not exists.

        Returns:
            Summary with created/skipped counts.
        """
        created = 0
        skipped = 0

        for feature_data in FEATURE_REGISTRY:
            stmt = select(FeatureFlag).where(FeatureFlag.name == feature_data["name"])
            result = await session.execute(stmt)
            existing = result.scalars().first()

            if existing:
                skipped += 1
                continue

            feature = FeatureFlag(**feature_data)
            # [FIX] Ensure naive datetimes for AsyncPG
            if feature.created_at and feature.created_at.tzinfo:
                feature.created_at = feature.created_at.replace(tzinfo=None)
            if feature.updated_at and feature.updated_at.tzinfo:
                feature.updated_at = feature.updated_at.replace(tzinfo=None)

            session.add(feature)
            created += 1
            logger.info("feature.seed.created", name=feature_data["name"])

        await session.commit()

        # Reload cache after seeding
        await self._load_cache(session)

        logger.info("feature.seed.complete", created=created, skipped=skipped)
        return {"created": created, "skipped": skipped}

    async def get_all(self, session: AsyncSession) -> list[FeatureFlag]:
        """Get all feature flags."""
        stmt = select(FeatureFlag).order_by(FeatureFlag.category, FeatureFlag.name)
        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def get_by_name(self, session: AsyncSession, name: str) -> FeatureFlag | None:
        """Get single feature by name."""
        stmt = select(FeatureFlag).where(FeatureFlag.name == name)
        result = await session.execute(stmt)
        return result.scalars().first()

    async def get_by_category(
        self,
        session: AsyncSession,
        category: str,
    ) -> list[FeatureFlag]:
        """Get features by category."""
        stmt = select(FeatureFlag).where(FeatureFlag.category == category)
        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def toggle(
        self,
        session: AsyncSession,
        name: str,
        enabled: bool,
        by_user: str,
    ) -> tuple[bool, str]:
        """
        Toggle feature state.

        Args:
            session: DB session
            name: Feature name
            enabled: New state
            by_user: Username performing the action

        Returns:
            (success, message)
        """
        feature = await self.get_by_name(session, name)

        if not feature:
            return False, f"Feature '{name}' not found"

        if feature.is_core and not enabled:
            logger.warning(
                "feature.toggle.denied",
                name=name,
                reason="Core feature cannot be disabled",
                attempted_by=by_user,
            )
            return False, f"Core feature '{name}' cannot be disabled"

        old_state = feature.is_enabled
        feature.is_enabled = enabled
        feature.updated_by = by_user
        feature.updated_at = datetime.now(UTC).replace(tzinfo=None)

        session.add(feature)
        await session.commit()

        # Update cache
        FeatureService._feature_cache[name] = enabled

        logger.info(
            "feature.toggle.success",
            name=name,
            old_state=old_state,
            new_state=enabled,
            by_user=by_user,
        )

        return True, f"Feature '{name}' {'enabled' if enabled else 'disabled'}"

    async def is_enabled(self, session: AsyncSession, name: str) -> bool:
        """
        Check if feature is enabled.

        [PERFORMANCE] Uses in-memory cache when available.
        """
        if not FeatureService._cache_loaded:
            await self._load_cache(session)

        # Default to True if not in cache (fail-open for unknown features)
        return FeatureService._feature_cache.get(name, True)

    async def _load_cache(self, session: AsyncSession) -> None:
        """Load all feature states into cache."""
        features = await self.get_all(session)
        FeatureService._feature_cache = {f.name: f.is_enabled for f in features}
        FeatureService._cache_loaded = True

        logger.info("feature.cache.loaded", count=len(FeatureService._feature_cache))

    def invalidate_cache(self) -> None:
        """Invalidate the cache (force reload on next check)."""
        FeatureService._cache_loaded = False
        logger.info("feature.cache.invalidated")


# Singleton instance
feature_service = FeatureService()
