import asyncio

from app.db.session import engine
from app.domains.hotspot.models.hotspot_models import AccessDevice, UserOAuthIdentity
from app.domains.hotspot.services.hotspot_service import hotspot_service
from sqlalchemy import select


async def force_sync_all():
    async with engine.begin() as conn:
        # We need an AsyncSession for hotspot_service
        pass

    from app.db.session import AsyncSessionLocal
    async with AsyncSessionLocal() as session:
        print("--- Force Syncing All Devices ---")
        stmt = select(AccessDevice)
        res = await session.execute(stmt)
        devices = res.scalars().all()

        for dev in devices:
            print(f"Syncing {dev.mac_address} (ID: {dev.id}, Owner: {dev.oauth_identity_id})")
            identity = await session.get(UserOAuthIdentity, dev.oauth_identity_id)
            await hotspot_service._sync_device_to_radius(session, dev, identity)

        await session.commit()
        print("Done.")

if __name__ == "__main__":
    asyncio.run(force_sync_all())
