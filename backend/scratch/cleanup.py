import asyncio
from sqlalchemy import text
from app.db.session import AsyncSessionLocal

async def clean():
    async with AsyncSessionLocal() as session:
        await session.execute(text("DELETE FROM radcheck WHERE username = 'TestUser'"))
        await session.execute(text("DELETE FROM radusergroup WHERE username = 'TestUser'"))
        await session.commit()
        print("Cleaned up TestUser.")

if __name__ == "__main__":
    asyncio.run(clean())
