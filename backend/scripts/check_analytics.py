import asyncio
from sqlalchemy import text
from app.db.session import engine

async def run():
    async with engine.connect() as conn:
        res = await conn.execute(text('SELECT count(*) FROM analytics_hourly_usage'))
        print(f'Hourly count: {res.scalar()}')
        res = await conn.execute(text('SELECT count(*) FROM analytics_daily_usage'))
        print(f'Daily count: {res.scalar()}')

if __name__ == "__main__":
    asyncio.run(run())
