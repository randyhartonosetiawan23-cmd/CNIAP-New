
import asyncio

from app.db.session import async_session_factory
from app.domains.radius.models.radius_models import Nas
from sqlalchemy import select


async def run():
    async with async_session_factory() as db:
        res = await db.execute(select(Nas))
        nas_list = res.scalars().all()
        print(f"Total NAS in DB: {len(nas_list)}")
        for n in nas_list:
            print(f"IP: {n.nasname}, Name: {n.shortname}, ZabbixID: {getattr(n, 'zabbix_host_id', 'N/A')}")

if __name__ == "__main__":
    asyncio.run(run())
