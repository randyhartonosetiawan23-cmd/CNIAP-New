
import asyncio
from datetime import UTC, datetime

from app.db.session import async_session_factory
from sqlalchemy import text


async def check_range():
    async with async_session_factory() as session:
        r = await session.execute(text("SELECT min(timestamp), max(timestamp) FROM traffic_dns_logs"))
        row = r.first()
        print(f"Min: {row[0]}")
        print(f"Max: {row[1]}")
        print(f"Now (UTC): {datetime.now(UTC)}")

if __name__ == "__main__":
    asyncio.run(check_range())
