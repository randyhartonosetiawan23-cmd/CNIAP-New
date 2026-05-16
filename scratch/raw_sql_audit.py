import asyncio
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy import text
from app.core.config import settings

async def f():
    engine = create_async_engine(settings.sqlalchemy_database_uri)
    async with engine.connect() as c:
        res = await c.execute(text("SELECT id, nasname, snmp_version FROM nas WHERE is_deleted=False"))
        rows = res.all()
        for row in rows:
            print(dict(row._mapping))

if __name__ == "__main__":
    asyncio.run(f())
