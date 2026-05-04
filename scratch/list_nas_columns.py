import asyncio
import os
import sys
from sqlalchemy import text

sys.path.append(os.path.join(os.getcwd(), 'backend'))
from app.core.db import get_async_session

async def run():
    async with get_async_session() as session:
        res = await session.execute(text("SELECT column_name FROM information_schema.columns WHERE table_name = 'nas_secure'"))
        cols = [r[0] for r in res.fetchall()]
        print(f"Columns in nas_secure: {cols}")

if __name__ == "__main__":
    asyncio.run(run())
