
import asyncio

from app.core.database import SessionLocal
from sqlalchemy import text


async def main():
    async with SessionLocal() as s:
        res = await s.execute(text("SELECT username FROM radcheck WHERE length(username) < 3 OR username IS NULL"))
        rows = res.fetchall()
        print(f"Found {len(rows)} problematic usernames:")
        for r in rows:
            print(f" - '{r[0]}'")

if __name__ == "__main__":
    asyncio.run(main())
