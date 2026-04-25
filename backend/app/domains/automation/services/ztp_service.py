from datetime import UTC, datetime
from typing import TYPE_CHECKING

from sqlmodel import select

from app.core.cache import cache
from app.domains.automation.models.ztp_model import (
    ZtpProfile,
    ZtpProfileCreate,
    ZtpProfileUpdate,
    ZtpStatus,
)

if TYPE_CHECKING:
    from uuid import UUID

    from sqlalchemy.ext.asyncio import AsyncSession


class ZtpService:
    async def _sync_to_redis(self, profile: ZtpProfile) -> None:
        """Sync ZTP profile to Redis for Go Engine."""
        key = f"ztp:profile:{profile.mac_address}"
        data = {
            "mac": profile.mac_address,
            "ip": profile.target_ip,
            "vendor": profile.vendor,
            "template_id": str(profile.template_id),
            "status": profile.status,
        }
        # TTL 7 days (or until deleted)
        await cache.set(key, data, ttl=604800)

    async def _delete_from_redis(self, mac_address: str) -> None:
        key = f"ztp:profile:{mac_address}"
        await cache.delete(key)

    async def get_all(
        self,
        session: AsyncSession,
        skip: int = 0,
        limit: int = 100,
    ) -> list[ZtpProfile]:
        statement = select(ZtpProfile).offset(skip).limit(limit)
        result = await session.execute(statement)
        return result.scalars().all()

    async def get_by_mac(
        self,
        session: AsyncSession,
        mac_address: str,
    ) -> ZtpProfile | None:
        # Normalize MAC: remove colons/dashes/dots and lowercase
        clean_mac = (
            mac_address.replace(":", "").replace("-", "").replace(".", "").lower()
        )
        statement = select(ZtpProfile).where(ZtpProfile.mac_address == clean_mac)
        result = await session.execute(statement)
        return result.scalars().first()

    async def get_by_id(
        self,
        session: AsyncSession,
        profile_id: UUID,
    ) -> ZtpProfile | None:
        return await session.get(ZtpProfile, profile_id)

    async def create(
        self,
        session: AsyncSession,
        profile_in: ZtpProfileCreate,
    ) -> ZtpProfile:
        # Normalize MAC
        profile_in.mac_address = (
            profile_in.mac_address.replace(":", "")
            .replace("-", "")
            .replace(".", "")
            .lower()
        )

        db_profile = ZtpProfile.from_orm(profile_in)
        session.add(db_profile)
        await session.commit()
        await session.refresh(db_profile)

        # Sync to Redis
        await self._sync_to_redis(db_profile)

        return db_profile

    async def update(
        self,
        session: AsyncSession,
        profile_id: UUID,
        profile_in: ZtpProfileUpdate,
    ) -> ZtpProfile | None:
        db_profile = await self.get_by_id(session, profile_id)
        if not db_profile:
            return None

        # Check if MAC changing (need to delete old Redis key)
        old_mac = db_profile.mac_address

        profile_data = profile_in.dict(exclude_unset=True)

        # Normalize MAC if updated
        if profile_data.get("mac_address"):
            profile_data["mac_address"] = (
                profile_data["mac_address"]
                .replace(":", "")
                .replace("-", "")
                .replace(".", "")
                .lower()
            )

        for key, value in profile_data.items():
            setattr(db_profile, key, value)

        db_profile.updated_at = datetime.now(UTC)
        session.add(db_profile)
        await session.commit()
        await session.refresh(db_profile)

        # Sync to Redis (Handle MAC change)
        if old_mac != db_profile.mac_address:
            await self._delete_from_redis(old_mac)

        await self._sync_to_redis(db_profile)

        return db_profile

    async def delete(self, session: AsyncSession, profile_id: UUID) -> bool:
        db_profile = await self.get_by_id(session, profile_id)
        if not db_profile:
            return False

        # Delete from Redis
        await self._delete_from_redis(db_profile.mac_address)

        await session.delete(db_profile)
        await session.commit()
        return True

    async def update_status(
        self,
        session: AsyncSession,
        mac_address: str,
        status: ZtpStatus,
        log: str | None = None,
    ) -> ZtpProfile | None:
        db_profile = await self.get_by_mac(session, mac_address)
        if not db_profile:
            return None

        db_profile.status = status
        db_profile.last_seen = datetime.now(UTC)
        if log:
            timeStamp = datetime.now(UTC).isoformat()
            db_profile.provisioning_log = f"[{timeStamp}] {log}\n" + (
                db_profile.provisioning_log or ""
            )
            # Truncate log if too long
            if len(db_profile.provisioning_log) > 4000:
                db_profile.provisioning_log = db_profile.provisioning_log[:4000] + "..."

        session.add(db_profile)
        await session.commit()
        await session.refresh(db_profile)
        return db_profile


ztp_service = ZtpService()
