import asyncio
from sqlalchemy import text
from app.core.db import get_async_session

async def check():
    async with get_async_session() as session:
        res = await session.execute(text("SELECT column_name FROM information_schema.columns WHERE table_name = 'analytics_hourly_usage'"))
        columns = res.fetchall()
        print(f"Columns in analytics_hourly_usage: {[c[0] for c in columns]}")

if __name__ == "__main__":
    asyncio.run(check())
