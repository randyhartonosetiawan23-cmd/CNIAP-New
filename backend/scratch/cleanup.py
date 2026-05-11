import asyncio

from app.db.session import AsyncSessionLocal
from sqlalchemy import text


async def clean():
    async with AsyncSessionLocal() as session:
        await session.execute(text("DELETE FROM radcheck WHERE username = 'TestUser'"))
        await session.execute(text("DELETE FROM radusergroup WHERE username = 'TestUser'"))
        await session.commit()
        print("Cleaned up TestUser.")

if __name__ == "__main__":
    asyncio.run(clean())
