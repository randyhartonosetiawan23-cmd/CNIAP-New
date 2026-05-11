import asyncio

from app.db.session import engine
from sqlalchemy import text


async def check_nas():
    async with engine.connect() as conn:
        print("--- NAS Devices ---")
        res = await conn.execute(text("SELECT nasname, shortname, type FROM nas"))
        for row in res:
            print(row)

if __name__ == "__main__":
    asyncio.run(check_nas())
