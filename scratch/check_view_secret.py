import asyncio
import os
import sys
from sqlalchemy import text

sys.path.append(os.path.join(os.getcwd(), 'backend'))
from app.core.db import get_async_session

async def run():
    async with get_async_session() as session:
        res = await session.execute(text("SELECT secret FROM nas WHERE nasname = '20.10.10.26'"))
        print(f"Secret from View: {res.scalar()}")

if __name__ == "__main__":
    asyncio.run(run())
