import asyncio
import os
import sys
from sqlalchemy import text

sys.path.append(os.path.join(os.getcwd(), 'backend'))
from app.core.db import get_async_session

async def run():
    async with get_async_session() as session:
        res = await session.execute(text("SELECT nasname, updated_at, extra_data FROM nas WHERE nasname = '127.0.0.1'"))
        row = res.fetchone()
        print(f"Row: {row}")

if __name__ == "__main__":
    asyncio.run(run())
