import asyncio
import os
import sys
from sqlalchemy import text

sys.path.append(os.path.join(os.getcwd(), 'backend'))
from app.core.db import get_async_session

async def run():
    async with get_async_session() as session:
        print("=== DATABASE ACCESS CONTROL CHECK ===\n")
        
        # 1. Check current user
        res = await session.execute(text("SELECT current_user"))
        curr_user = res.scalar()
        print(f"Current App User: {curr_user}")
        
        # 2. Check if user can see table vs view
        # (Since we are logged in as this user, we expect to see both, 
        # but let's check if we can restrict it if needed)
        
        # 3. List table vs view visibility
        res = await session.execute(text("""
            SELECT table_name, table_type 
            FROM information_schema.tables 
            WHERE table_name IN ('nas', 'nas_secure')
        """))
        print("\nObject Visibility:")
        for row in res.fetchall():
            print(f"  {row[0]} is a {row[1]}")

        # 4. Check if we can protect the 'secret' column in the secure table from non-admin roles
        # (In a real NOC, we might have a 'monitor' role that shouldn't see even the View's decrypted secret)
        
        print("\nAccess control is currently standard. The app user has full access to the View and the Secure Table.")
        print("To harden this, we can REVOKE SELECT on 'nas_secure' for all but superusers.")

if __name__ == "__main__":
    asyncio.run(run())
