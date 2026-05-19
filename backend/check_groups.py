import asyncio
import sys
from pathlib import Path
sys.path.append(str(Path(__file__).resolve().parent))

from app.db.session import async_session_factory
from app.domains.topology.models.topology import Site, Room, Rack  # noqa: F401
from app.domains.radius.models.radius_models import RadUserGroup, RadiusUserMetadata, RadiusProfile
from sqlmodel import select, func

async def check():
    async with async_session_factory() as session:
        # Get distinct groups in radusergroup
        res = await session.execute(select(RadUserGroup.groupname).distinct())
        groups = res.scalars().all()
        print("Distinct Group Names in radusergroup:", groups)
        
        # Get all profiles in radius_profiles
        res_prof = await session.execute(select(RadiusProfile.name))
        profiles = res_prof.scalars().all()
        print("Existing Profiles in radius_profiles:", profiles)
        
        # Check active status of users
        res_active = await session.execute(select(func.count()).select_from(RadiusUserMetadata).where(RadiusUserMetadata.is_active == True))
        active_count = res_active.scalar() or 0
        
        res_inactive = await session.execute(select(func.count()).select_from(RadiusUserMetadata).where(RadiusUserMetadata.is_active == False))
        inactive_count = res_inactive.scalar() or 0
        
        print(f"Metadata counts: active={active_count}, inactive={inactive_count}")

asyncio.run(check())
