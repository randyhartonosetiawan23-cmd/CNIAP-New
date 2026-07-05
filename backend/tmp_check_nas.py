"""Check NAS IPs."""

import asyncio
from app.db.session import AsyncSessionLocal
from sqlalchemy import text


async def check():
    async with AsyncSessionLocal() as s:
        r = await s.execute(
            text(
                "SELECT id, nasname, shortname FROM nas WHERE nasname IS NOT NULL ORDER BY id"
            )
        )
        for row in r.all():
            print(f"NAS {row[0]}: IP={row[1]} name={row[2]}")


asyncio.run(check())
