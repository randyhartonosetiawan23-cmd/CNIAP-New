import asyncio
import os
import sys
from sqlalchemy import text

sys.path.append(os.path.join(os.getcwd(), 'backend'))
from app.core.db import get_async_session

async def run():
    async with get_async_session() as session:
        # Check nas_secure (storage)
        print("--- NAS_SECURE (Encrypted Storage) ---")
        res = await session.execute(text("SELECT id, nasname, secret FROM nas_secure"))
        for row in res.mappings().all():
            sec = row['secret']
            print(f"ID: {row['id']}, Name: {row['nasname']}, Secret Length: {len(sec) if sec else 0}")
            
        # Check nas (View)
        print("\n--- NAS (Decrypted View) ---")
        res = await session.execute(text("SELECT id, nasname, secret FROM nas"))
        for row in res.mappings().all():
            sec = row['secret']
            print(f"ID: {row['id']}, Name: {row['nasname']}, Secret Length: {len(sec) if sec else 0}")

if __name__ == "__main__":
    asyncio.run(run())
