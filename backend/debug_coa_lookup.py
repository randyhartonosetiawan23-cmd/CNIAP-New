import asyncio
import os
import sys

# Add app to path
sys.path.append("/app")

from sqlalchemy import text as sa_text
from app.core.db import AsyncSessionLocal
from app.domains.radius.models import RadAcct

async def test_lookup():
    async with AsyncSessionLocal() as session:
        username = "Ujicoba"
        result = await session.execute(
            sa_text("""
                SELECT acctsessionid, nasipaddress, framedipaddress, callingstationid
                FROM radacct
                WHERE username = :username AND acctstoptime IS NULL
                LIMIT 20
            """),
            {"username": username},
        )
        active_sessions = result.fetchall()
        print(f"Found {len(active_sessions)} sessions for {username}")
        for row in active_sessions:
            print(f"Row: {row}")
            print(f"Type of framedipaddress: {type(row[2])}")
            print(f"Stringified: {str(row[2])}")

if __name__ == "__main__":
    asyncio.run(test_lookup())
