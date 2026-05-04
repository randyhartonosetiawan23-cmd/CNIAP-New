import asyncio
import os
import sys
from sqlalchemy import text

sys.path.append(os.path.join(os.getcwd(), 'backend'))
from app.core.db import get_async_session

async def run():
    async with get_async_session() as session:
        res = await session.execute(text("SELECT id, nasname, shortname, updated_at FROM nas WHERE id = 4"))
        print(res.fetchone())

if __name__ == "__main__":
    asyncio.run(run())
