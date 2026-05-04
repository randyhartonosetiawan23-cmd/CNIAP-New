import asyncio
import os
import sys
from sqlalchemy import text

sys.path.append(os.path.join(os.getcwd(), 'backend'))
from app.core.db import get_async_session

async def run():
    async with get_async_session() as session:
        res = await session.execute(text("SELECT prosrc FROM pg_proc WHERE proname = 'nas_view_sync_func'"))
        print(res.scalar())

if __name__ == "__main__":
    asyncio.run(run())
