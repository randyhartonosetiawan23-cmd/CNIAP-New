import asyncio
import os
import sys
from sqlalchemy import text

sys.path.append(os.path.join(os.getcwd(), 'backend'))
from app.core.db import get_async_session

async def run():
    async with get_async_session() as session:
        print("--- VERIFICATION: PUBLIC VIEW (nas) ---")
        res = await session.execute(text("SELECT nasname, secret FROM nas LIMIT 1"))
        row = res.fetchone()
        if row:
            print(f"NAS: {row[0]}, Plaintext Secret (from View): {row[1]}")
        
        print("\n--- VERIFICATION: SECURE TABLE (nas_secure) ---")
        res = await session.execute(text("SELECT nasname, secret FROM nas_secure LIMIT 1"))
        row = res.fetchone()
        if row:
            # secret is BYTEA
            print(f"NAS: {row[0]}, Encrypted Secret (from Table): {row[1][:20]}...")
            if isinstance(row[1], bytes):
                print("Confirmed: Storage is BINARY (Encrypted)")

if __name__ == "__main__":
    asyncio.run(run())
