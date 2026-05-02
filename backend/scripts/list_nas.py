import asyncio
from app.db.session import engine
from sqlalchemy import text

async def list_nas():
    async with engine.connect() as conn:
        res = await conn.execute(text("SELECT id, nasname, shortname FROM nas"))
        for r in res:
            print(f"ID: {r[0]} | IP: {r[1]} | Name: {r[2]}")

if __name__ == "__main__":
    asyncio.run(list_nas())
