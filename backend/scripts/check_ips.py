import asyncio
from sqlalchemy import text
from app.db.session import engine

async def run():
    async with engine.connect() as conn:
        res = await conn.execute(text('SELECT DISTINCT nas_ip FROM analytics_hourly_usage'))
        for r in res: print(f'IP: {r[0]}')

if __name__ == "__main__":
    asyncio.run(run())
