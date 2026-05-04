import asyncio
import os
import sys
from sqlalchemy import text

sys.path.append(os.path.join(os.getcwd(), 'backend'))
from app.core.db import get_async_session

async def run():
    async with get_async_session() as session:
        print("=== GKT NAS TELEMETRY STABILITY CHECK ===\n")
        
        # Check current NAS health/stats for GKT
        res = await session.execute(text("""
            SELECT nasname, extra_data->'snmp'->'cpu_usage' as cpu, 
                   extra_data->'snmp'->'uptime_seconds' as uptime,
                   updated_at
            FROM nas 
            WHERE nasname = '127.0.0.1'
        """))
        row = res.fetchone()
        if row:
            print(f"NAS GKT (127.0.0.1):")
            print(f"  CPU Usage: {row[0]}%")
            print(f"  Uptime: {row[1]} seconds")
            print(f"  Last Sync: {row[2]}")
            
            import datetime
            now = datetime.datetime.now(datetime.timezone.utc)
            diff = (now - row[2]).total_seconds()
            if diff < 120:
                print(f"\n[STATUS] STABLE. Data is fresh (Synced {diff:.1f}s ago).")
            else:
                print(f"\n[STATUS] WARNING. Data is stale (Synced {diff:.1f}s ago).")
        else:
            print("GKT NAS not found in database.")

if __name__ == "__main__":
    asyncio.run(run())
