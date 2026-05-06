import asyncio
import os
import sys

# Add app to path
sys.path.append("/app")

from sqlalchemy import select
from app.core.db import AsyncSessionLocal
from app.domains.radius.models import RadAcct

async def test_lookup():
    async with AsyncSessionLocal() as session:
        session_id = "80d00028"
        nas_ip = "20.10.10.26"
        
        # Test with select()
        stmt = select(RadAcct).where(
            RadAcct.acctsessionid == session_id,
            RadAcct.nasipaddress == nas_ip,
            RadAcct.acctstoptime.is_(None)
        )
        res = await session.execute(stmt)
        acct = res.scalars().first()
        print(f"Lookup for {session_id} on {nas_ip} found: {acct}")
        if acct:
            print(f"Username: {acct.username}")
            print(f"IP: {acct.framedipaddress}")

if __name__ == "__main__":
    asyncio.run(test_lookup())
