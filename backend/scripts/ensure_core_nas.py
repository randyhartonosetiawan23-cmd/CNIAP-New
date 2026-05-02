import asyncio
from app.db.session import AsyncSessionLocal
from app.domains.radius.models.radius_models import Nas
from sqlalchemy import select
from app.domains.topology.models.topology import Site # Required for NAS mapper initialization

async def run():
    async with AsyncSessionLocal() as session:
        res = await session.execute(select(Nas).where(Nas.is_deleted == False))
        nas = res.scalars().all()
        if not nas:
            print("No NAS found.")
            return
        for n in nas:
            print(f"ID: {n.id} | IP: {n.nasname} | Name: {n.shortname}")
            if n.shortname != 'CORE':
                print(f"Updating name to CORE for NAS {n.id}")
                n.shortname = 'CORE'
        await session.commit()
        print("Done.")

if __name__ == "__main__":
    asyncio.run(run())
