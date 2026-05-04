import asyncio
import os
import sys
from sqlalchemy import text

sys.path.append(os.path.join(os.getcwd(), 'backend'))
from app.core.db import get_async_session

async def run():
    async with get_async_session() as session:
        # Check constraints for nas_secure
        res = await session.execute(text("""
            SELECT column_name, is_nullable, column_default 
            FROM information_schema.columns 
            WHERE table_name = 'nas_secure'
        """))
        print("Columns and Constraints:")
        for row in res.fetchall():
            print(f"  {row[0]}: Nullable={row[1]}, Default={row[2]}")

if __name__ == "__main__":
    asyncio.run(run())
