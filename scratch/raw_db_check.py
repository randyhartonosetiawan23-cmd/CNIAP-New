import asyncio
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy import text
from app.core.config import settings

async def f():
    engine = create_async_engine(settings.sqlalchemy_database_uri)
    async with engine.connect() as c:
        res = await c.execute(text("SELECT id, nasname, snmp_version FROM nas WHERE is_deleted=false"))
        rows = res.all()
        print(f"--- DATABASE NAS DUMP ---")
        for row in rows:
            print(f"ID: {row[0]}, IP: {row[1]}, SNMP: {row[2]}")

if __name__ == "__main__":
    asyncio.run(f())
