import asyncio
import sys
import os

sys.path.append('/app')

from app.db.session import AsyncSessionLocal
from sqlalchemy import text

async def check_nas():
    async with AsyncSessionLocal() as session:
        result = await session.execute(text("SELECT id, nasname, shortname, is_deleted FROM nas"))
        nas_list = result.fetchall()
        print(f"Total NAS in DB: {len(nas_list)}")
        for n in nas_list:
            print(f"ID: {n[0]} | Name: {n[1]} | Short: {n[2]} | Deleted: {n[3]}")

if __name__ == "__main__":
    asyncio.run(check_nas())
