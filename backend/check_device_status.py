import asyncio

from app.core.db import get_async_session
from sqlalchemy import text


async def check():
    async with get_async_session() as session:
        try:
            res = await session.execute(text('SELECT count(*) FROM device_status'))
            print(f"DeviceStatus rows: {res.scalar()}")
        except Exception as e:
            print(f"Error checking DeviceStatus: {e}")

if __name__ == "__main__":
    asyncio.run(check())
