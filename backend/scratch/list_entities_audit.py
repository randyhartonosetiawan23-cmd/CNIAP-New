import asyncio
import sys
import os

# Add parent directory to path to find app module
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.db.session import engine
from sqlalchemy import text

async def list_entities():
    try:
        async with engine.begin() as conn:
            # List tables
            res = await conn.execute(
                text("SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = 'public'"),
            )
            tables = [r[0] for r in res.fetchall()]
            print("Tables found:")
            for t in sorted(tables):
                print(f"- {t}")
            
            # List materialized views
            res = await conn.execute(
                text("SELECT matviewname FROM pg_catalog.pg_matviews WHERE schemaname = 'public'"),
            )
            matviews = [r[0] for r in res.fetchall()]
            print("\nMaterialized Views found:")
            for m in sorted(matviews):
                print(f"- {m}")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    asyncio.run(list_entities())
