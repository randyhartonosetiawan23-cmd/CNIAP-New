import asyncio

from app.db.session import AsyncSessionLocal
from sqlalchemy import text


async def check():
    async with AsyncSessionLocal() as session:
        for table in ['nas', 'radacct', 'nasreload', 'radpostauth']:
            print(f"--- {table} ---")
            res = await session.execute(text(f"SELECT column_name, data_type FROM information_schema.columns WHERE table_name = '{table}'"))
            for row in res.all():
                print(row)
            print("-" * 20)

if __name__ == "__main__":
    asyncio.run(check())
