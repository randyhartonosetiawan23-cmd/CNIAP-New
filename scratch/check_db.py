import asyncio
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy import text
import os

async def check_db():
    database_url = "postgresql+asyncpg://postgres:postgres@localhost:5432/cniap"
    engine = create_async_engine(database_url)
    async with engine.connect() as conn:
        try:
            res = await conn.execute(text("SELECT count(*) FROM flow_stats_1min"))
            print(f"flow_stats_1min count: {res.scalar()}")
        except Exception as e:
            print(f"Error: {e}")
    await engine.dispose()

if __name__ == "__main__":
    asyncio.run(check_db())
