import asyncio
from sqlalchemy import select
from app.db.session import engine
from app.domains.radius.models.radius_qos import RadiusBandwidthProfile
from app.domains.radius.models.radius_models import RadiusProfile, Nas, NetworkEndpoint, RadCheck, RadUserGroup
from app.domains.topology.models.topology import Site, Room, Rack, TopologyLink
from app.domains.radius.services.radius_profile_service import profile_service
from app.core.db import get_async_session

async def fix_limits():
    async with get_async_session() as session:
        # 1. Create Bandwidth Profiles
        profiles_data = [
            {"name": "5Mbps", "upload_limit": 5000000, "download_limit": 5000000},
            {"name": "10Mbps", "upload_limit": 10000000, "download_limit": 10000000},
            {"name": "20Mbps", "upload_limit": 20000000, "download_limit": 20000000},
            {"name": "50Mbps", "upload_limit": 50000000, "download_limit": 50000000},
        ]
        
        bw_profiles = {}
        for p in profiles_data:
            stmt = select(RadiusBandwidthProfile).where(RadiusBandwidthProfile.name == p["name"])
            existing = (await session.execute(stmt)).scalar_one_or_none()
            if not existing:
                print(f"Creating bandwidth profile: {p['name']}")
                new_p = RadiusBandwidthProfile(**p, created_by="system_fix")
                session.add(new_p)
                bw_profiles[p["name"]] = new_p
            else:
                print(f"Bandwidth profile exists: {p['name']}")
                bw_profiles[p["name"]] = existing
        
        await session.commit()
        for p in bw_profiles.values():
            await session.refresh(p)

        # 2. Link 'Mahasiswa' to 10Mbps
        stmt = select(RadiusProfile).where(RadiusProfile.name == "Mahasiswa")
        mhs = (await session.execute(stmt)).scalar_one_or_none()
        if mhs:
            print("Linking 'Mahasiswa' to 10Mbps")
            mhs.bandwidth_profile_id = bw_profiles["10Mbps"].id
            session.add(mhs)
            await session.commit()
            await session.refresh(mhs)
        else:
            print("Profile 'Mahasiswa' not found!")

        # 3. Sync all profiles to RADIUS tables
        stmt = select(RadiusProfile)
        all_profiles = (await session.execute(stmt)).scalars().all()
        for p in all_profiles:
            print(f"Syncing profile to RADIUS: {p.name}")
            await profile_service._sync_profile_to_radius(session, p)
        
        await session.commit()
        print("Done!")

if __name__ == "__main__":
    asyncio.run(fix_limits())
