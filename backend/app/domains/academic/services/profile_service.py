from datetime import datetime
from typing import TYPE_CHECKING, Any

from app.domains.academic.models.profile import AcademicProfile
from app.domains.academic.schemas.profile_schema import (
    AcademicProfileCreate,
    AcademicProfileUpdate,
)
from app.services.base import CRUDBase

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


class ProfileService(
    CRUDBase[AcademicProfile, AcademicProfileCreate, AcademicProfileUpdate],
):
    async def get_by_username(
        self,
        session: AsyncSession,
        username: str,
    ) -> AcademicProfile | None:
        return await session.get(AcademicProfile, username)

    async def create_or_update(
        self,
        session: AsyncSession,
        username: str,
        **kwargs: Any,
    ) -> AcademicProfile:
        profile = await self.get_by_username(session, username)
        if profile:
            # Update
            for key, value in kwargs.items():
                if hasattr(profile, key):
                    setattr(profile, key, value)
            session.add(profile)
        else:
            # Create
            profile = AcademicProfile(username=username, **kwargs)
            session.add(profile)

        await session.commit()
        await session.refresh(profile)
        return profile

    async def check_password_expiry(
        self,
        session: AsyncSession,
        username: str,
    ) -> dict[str, bool | datetime | None]:
        """
        Check if user needs to change password.
        Returns dict with status flags.
        """
        profile = await self.get_by_username(session, username)
        if not profile:
            return {"must_change": False, "expired": False}

        now = datetime.now().astimezone()

        is_expired = False
        if profile.password_expires_at and profile.password_expires_at < now:
            is_expired = True

        return {
            "must_change": profile.must_change_password or is_expired,
            "expired": is_expired,
            "expiry_date": profile.password_expires_at,
        }

    async def mark_password_changed(
        self,
        session: AsyncSession,
        username: str,
    ) -> AcademicProfile | None:
        profile = await self.get_by_username(session, username)
        if not profile:
            return None

        profile.password_changed_at = datetime.now().astimezone()
        profile.must_change_password = False
        # Optional: Set next expiry (e.g. +90 days) based on policy

        session.add(profile)
        await session.commit()
        await session.refresh(profile)
        return profile


profile_service = ProfileService(AcademicProfile)
