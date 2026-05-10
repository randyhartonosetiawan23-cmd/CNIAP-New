import asyncio
from app.core.db import get_async_session
from app.domains.radius.models import Nas
from sqlmodel import select, func

async def check_nas():
    async with get_async_session() as session:
        count = (await session.execute(select(func.count(Nas.id)))).scalar_one()
        print(f"Total NAS records: {count}")
        
        nas_list = (await session.execute(select(Nas).limit(5))).scalars().all()
        for nas in nas_list:
            print(f"ID: {nas.id}, Name: {nas.nasname}, ZabbixID: {nas.zabbix_host_id}")

if __name__ == "__main__":
    asyncio.run(check_nas())
