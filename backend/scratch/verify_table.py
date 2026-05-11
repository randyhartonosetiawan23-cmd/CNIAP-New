import asyncio

from app.core.db import get_async_session
from sqlalchemy import text


async def check_table():
    async with get_async_session() as session:
        result = await session.execute(text("SELECT column_name FROM information_schema.columns WHERE table_name = 'radius_user_metadata'"))
        columns = [row[0] for row in result.fetchall()]
        print(f"Columns in radius_user_metadata: {columns}")

if __name__ == "__main__":
    asyncio.run(check_table())
