import asyncio
from sqlalchemy import text
from app.db.session import async_session_factory

async def check_schema():
    async with async_session_factory() as session:
        res = await session.execute(text("SELECT column_name FROM information_schema.columns WHERE table_name = 'radius_profiles'"))
        columns = [r[0] for r in res.fetchall()]
        print(f"Columns in 'radius_profiles': {columns}")

if __name__ == "__main__":
    asyncio.run(check_schema())
