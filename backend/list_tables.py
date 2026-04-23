
import asyncio
from sqlalchemy import text
from app.db.session import engine

async def list_tables():
    async with engine.begin() as conn:
        res = await conn.execute(text("SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = 'public'"))
        tables = [r[0] for r in res.fetchall()]
        print("Tables in DB:")
        for t in sorted(tables):
            print(f"- {t}")

if __name__ == "__main__":
    asyncio.run(list_tables())
