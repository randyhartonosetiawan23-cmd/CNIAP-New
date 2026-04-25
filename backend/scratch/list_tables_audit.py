import asyncio
import os
import sys

# Add parent directory to path to find app module
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.db.session import engine
from sqlalchemy import text


async def list_tables():
    try:
        async with engine.begin() as conn:
            res = await conn.execute(
                text(
                    "SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = 'public'",
                ),
            )
            tables = [r[0] for r in res.fetchall()]
            print("Tables found in database:")
            for t in sorted(tables):
                print(f"- {t}")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    asyncio.run(list_tables())
