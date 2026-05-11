import asyncio

from app.db.session import AsyncSessionLocal
from sqlalchemy import text


async def check():
    async with AsyncSessionLocal() as session:
        print("--- radgroupreply ---")
        res = await session.execute(text("SELECT * FROM radgroupreply"))
        for row in res.all():
            print(row)

        print("\n--- radusergroup ---")
        res = await session.execute(text("SELECT * FROM radusergroup"))
        for row in res.all():
            print(row)

if __name__ == "__main__":
    asyncio.run(check())
