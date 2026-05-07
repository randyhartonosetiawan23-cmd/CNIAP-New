# [2026-05-07] Antigravity
import asyncio
from app.core.db import get_async_session
from app.domains.radius.models import Nas
from app.domains.topology.models import Site
from app.domains.radius.models.radius_qos import RadiusBandwidthProfile
from sqlalchemy import select

async def verify():
    async with get_async_session() as session:
        res = await session.execute(select(Nas))
        nas_list = res.scalars().all()
        print("| ID | Name | IP | Aliases | Deleted |")
        print("|---|---|---|---|---|")
        for nas in nas_list:
            print(f"| {nas.id} | {nas.shortname} | {nas.nasname} | {nas.aliases} | {nas.is_deleted} |")

if __name__ == "__main__":
    asyncio.run(verify())
