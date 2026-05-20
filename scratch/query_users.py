# [DATE: 2026-05-20] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Created scratch script to query radcheck user records for diagnostics
# REASON  : User requested analyzing hotspot login issues on MikroTik
# IMPACT  : none (scratch script)
# REF     : none

import asyncio
import os
import sys
from sqlalchemy import text

sys.path.append(os.path.join(os.getcwd(), 'backend'))
from app.core.db import get_async_session

async def run():
    async with get_async_session() as session:
        # 1. Print all tables
        res = await session.execute(text("SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = 'public'"))
        tabs = [r[0] for r in res.fetchall()]
        print(f"Tables in public: {tabs}")
        
        # 2. Check if radcheck exists and print columns
        if 'radcheck' in tabs:
            res_cols = await session.execute(text("SELECT column_name FROM information_schema.columns WHERE table_name = 'radcheck'"))
            cols = [r[0] for r in res_cols.fetchall()]
            print(f"radcheck columns: {cols}")
            
            # Query some users
            res_users = await session.execute(text("SELECT id, username, attribute, op, value FROM radcheck LIMIT 20"))
            users = res_users.fetchall()
            print(f"\nTop 20 users in radcheck:")
            for u in users:
                print(f"ID: {u[0]}, Username: {u[1]}, Attribute: {u[2]}, Op: {u[3]}, Value: {u[4]}")
                
            # Search specifically for muhammadzuhdipratama
            res_specific = await session.execute(text("SELECT id, username, attribute, op, value FROM radcheck WHERE username = 'muhammadzuhdipratama'"))
            specific = res_specific.fetchall()
            print(f"\nSearch for 'muhammadzuhdipratama' in radcheck:")
            for u in specific:
                print(f"ID: {u[0]}, Username: {u[1]}, Attribute: {u[2]}, Op: {u[3]}, Value: {u[4]}")
        else:
            print("radcheck table NOT found in public schema.")

if __name__ == "__main__":
    asyncio.run(run())
