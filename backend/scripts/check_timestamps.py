import asyncio
from sqlalchemy import text
from app.db.session import engine

async def run():
    async with engine.connect() as conn:
        res = await conn.execute(text('SELECT bucket FROM analytics_hourly_usage WHERE nas_ip = \'10.200.0.254\' ORDER BY bucket DESC LIMIT 5'))
        for r in res: print(f'Bucket: {r[0]}')

if __name__ == "__main__":
    asyncio.run(run())
