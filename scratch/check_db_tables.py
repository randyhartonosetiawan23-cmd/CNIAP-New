import asyncio
import os
import sys
from sqlalchemy import text

sys.path.append(os.path.join(os.getcwd(), 'backend'))
from app.core.db import get_async_session

async def run():
    async with get_async_session() as session:
        res = await session.execute(text("SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = 'public'"))
        tabs = [r[0] for r in res.fetchall()]
        print(f"Tables in public: {tabs}")

if __name__ == "__main__":
    asyncio.run(run())
