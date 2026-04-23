
import asyncio
from sqlalchemy import text
from app.db.session import engine

async def check_columns():
    async with engine.begin() as conn:
        res = await conn.execute(text("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'coa_audit'"))
        for r in res.fetchall():
            print(f"{r[0]}: {r[1]}")

if __name__ == "__main__":
    asyncio.run(check_columns())
