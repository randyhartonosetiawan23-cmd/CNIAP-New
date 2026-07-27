# [DATE: 2026-07-27] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Centralize global and per-NAS guest RadiusProfile resolution.
# REASON  : Guest registration must inherit one authoritative active profile and fail closed otherwise.
# IMPACT  : Guest onboarding, NAS policy resolution, and hotspot configuration APIs.
# REF     : GUEST-POLICY-PER-NAS-2026-07-27

from dataclasses import dataclass
from typing import Any

import structlog
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.domains.radius.models.radius_models import Nas, RadiusProfile

logger = structlog.get_logger(__name__)


@dataclass
class GuestAccessPolicy:
    """Resolved guest access policy for a NAS or global context."""

    profile: RadiusProfile | None
    profile_id: int | None
    profile_name: str | None
    source: str  # "per_nas" | "global" | "none"
    is_active: bool
    warning: str | None = None

    @property
    def effective_group(self) -> str | None:
        """Return the RADIUS group name from the profile."""
        return self.profile.name if self.profile else None

    @property
    def is_configured(self) -> bool:
        """True if a valid profile is assigned."""
        return self.profile is not None and self.is_active

    def to_dict(self) -> dict[str, Any]:
        """Serialize for API responses."""
        return {
            "profile_id": self.profile_id,
            "profile_name": self.profile_name,
            "source": self.source,
            "is_active": self.is_active,
            "warning": self.warning,
            "effective_group": self.effective_group,
            "is_configured": self.is_configured,
        }


class GuestAccessService:
    """Resolve guest profile from global default or per-NAS assignment.

    Precedence:
        1. Per-NAS (nas.guest_radius_profile_id) if mode=per_nas
        2. Global default (PortalConfig.guest_radius_profile_id)
        3. Fallback: None (guest registration denied if fail-closed)

    Profile must be active (is_active=True) to be used.
    """

    async def resolve_guest_profile(
        self,
        session: AsyncSession,
        *,
        guest_policy_mode: str,
        global_profile_id: int | None,
        nas_id: int | None = None,
    ) -> GuestAccessPolicy:
        """Resolve the effective guest profile for a given NAS.

        Args:
            session: Database session.
            guest_policy_mode: "global" or "per_nas".
            global_profile_id: Profile ID from PortalConfig (global default).
            nas_id: Optional NAS database ID for per-NAS lookup.

        Returns:
            GuestAccessPolicy with resolved profile and metadata.
        """
        if guest_policy_mode == "per_nas" and nas_id is not None:
            return await self._resolve_per_nas(session, nas_id, global_profile_id)

        return await self._resolve_global(session, global_profile_id)

    async def _resolve_per_nas(
        self,
        session: AsyncSession,
        nas_id: int,
        fallback_profile_id: int | None,
    ) -> GuestAccessPolicy:
        """Resolve from per-NAS assignment, falling back to global default."""
        nas = await session.get(Nas, nas_id)
        if nas is None or nas.is_deleted:
            logger.warning("guest_access.nas_not_found", nas_id=nas_id)
            return await self._resolve_global(
                session,
                fallback_profile_id,
                warning=f"NAS {nas_id} not found; using global default",
            )

        if nas.guest_radius_profile_id is None:
            logger.info(
                "guest_access.no_per_nas_profile",
                nas_id=nas_id,
                nasname=nas.nasname,
            )
            return await self._resolve_global(
                session,
                fallback_profile_id,
                warning=f"NAS '{nas.nasname}' has no guest profile; using global default",
            )

        # Load the per-NAS profile
        profile = await session.get(RadiusProfile, nas.guest_radius_profile_id)
        if profile is None:
            logger.warning(
                "guest_access.profile_not_found",
                nas_id=nas_id,
                profile_id=nas.guest_radius_profile_id,
            )
            return await self._resolve_global(
                session,
                fallback_profile_id,
                warning=(
                    f"NAS '{nas.nasname}' profile (id={nas.guest_radius_profile_id}) "
                    "not found; using global default"
                ),
            )

        if not profile.is_active:
            logger.warning(
                "guest_access.profile_inactive",
                nas_id=nas_id,
                profile_id=profile.id,
                profile_name=profile.name,
            )
            return await self._resolve_global(
                session,
                fallback_profile_id,
                warning=(
                    f"NAS '{nas.nasname}' profile '{profile.name}' is inactive; "
                    "using global default"
                ),
            )

        logger.info(
            "guest_access.resolved_per_nas",
            nas_id=nas_id,
            nasname=nas.nasname,
            profile_id=profile.id,
            profile_name=profile.name,
        )
        return GuestAccessPolicy(
            profile=profile,
            profile_id=profile.id,
            profile_name=profile.name,
            source="per_nas",
            is_active=profile.is_active,
        )

    async def _resolve_global(
        self,
        session: AsyncSession,
        profile_id: int | None,
        warning: str | None = None,
    ) -> GuestAccessPolicy:
        """Resolve from global default profile."""
        if profile_id is None:
            return GuestAccessPolicy(
                profile=None,
                profile_id=None,
                profile_name=None,
                source="none",
                is_active=False,
                warning=warning or "No global guest profile configured",
            )

        profile = await session.get(RadiusProfile, profile_id)
        if profile is None:
            logger.warning(
                "guest_access.global_profile_not_found",
                profile_id=profile_id,
            )
            return GuestAccessPolicy(
                profile=None,
                profile_id=profile_id,
                profile_name=None,
                source="global",
                is_active=False,
                warning=warning or f"Global profile (id={profile_id}) not found",
            )

        if not profile.is_active:
            logger.warning(
                "guest_access.global_profile_inactive",
                profile_id=profile.id,
                profile_name=profile.name,
            )
            return GuestAccessPolicy(
                profile=profile,
                profile_id=profile.id,
                profile_name=profile.name,
                source="global",
                is_active=False,
                warning=warning or f"Global profile '{profile.name}' is inactive",
            )

        logger.info(
            "guest_access.resolved_global",
            profile_id=profile.id,
            profile_name=profile.name,
        )
        return GuestAccessPolicy(
            profile=profile,
            profile_id=profile.id,
            profile_name=profile.name,
            source="global",
            is_active=profile.is_active,
            warning=warning,
        )

    async def get_effective_policy_for_nas(
        self,
        session: AsyncSession,
        nas: Nas,
        *,
        guest_policy_mode: str,
        global_profile_id: int | None,
    ) -> GuestAccessPolicy:
        """Get effective guest policy for a specific NAS (used by NAS detail UI).

        Returns the resolved policy with source information for display.
        """
        return await self.resolve_guest_profile(
            session,
            guest_policy_mode=guest_policy_mode,
            global_profile_id=global_profile_id,
            nas_id=nas.id,
        )

    async def get_all_nas_guest_policies(
        self,
        session: AsyncSession,
        *,
        guest_policy_mode: str,
        global_profile_id: int | None,
    ) -> list[dict[str, Any]]:
        """Get guest policies for all active NAS devices (used by Guest Settings UI).

        Returns a list of dicts with NAS info and resolved guest policy.
        """
        stmt = (
            select(Nas)
            .where(
                Nas.is_deleted.is_(False),
                Nas.is_enabled.is_(True),
            )
            .order_by(Nas.nasname)
        )
        result = await session.execute(stmt)
        nas_list = result.scalars().all()

        policies = []
        for nas in nas_list:
            policy = await self.get_effective_policy_for_nas(
                session,
                nas,
                guest_policy_mode=guest_policy_mode,
                global_profile_id=global_profile_id,
            )
            policies.append(
                {
                    "nas_id": nas.id,
                    "nasname": nas.nasname,
                    "shortname": nas.shortname,
                    "description": nas.description,
                    "assigned_profile_id": nas.guest_radius_profile_id,
                    "effective_policy": policy.to_dict(),
                },
            )

        return policies


# Singleton instance
guest_access_service = GuestAccessService()
