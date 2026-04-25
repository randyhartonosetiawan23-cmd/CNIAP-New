import asyncio

from app.core.config import settings
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine


async def run():
    engine = create_async_engine(settings.sqlalchemy_database_uri)
    async with engine.connect() as conn:
        res = await conn.execute(text("SELECT version_num FROM alembic_version"))
        versions = res.fetchall()
        print(f"Current versions in DB: {versions}")
    await engine.dispose()

if __name__ == "__main__":
    asyncio.run(run())
