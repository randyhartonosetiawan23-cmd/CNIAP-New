import asyncio
import os
import sys
import asyncpg

# Add backend to path
sys.path.append("/home/ict-sysadmin/cniap-project/backend")

from app.core.config import settings

async def check_nas():
    uri = settings.sqlalchemy_database_uri
    # Fix scheme for asyncpg
    uri = uri.replace("postgresql+asyncpg://", "postgresql://")
    
    conn = await asyncpg.connect(uri)
    try:
        rows = await conn.fetch("SELECT id, nasname, snmp_version, is_online FROM nas WHERE is_deleted = false OR is_deleted IS NULL")
        print(f"Total NAS in DB: {len(rows)}")
        for row in rows:
            print(f"ID: {row['id']} | IP: {row['nasname']} | Version: {row['snmp_version']} | Online: {row['is_online']}")
    finally:
        await conn.close()

if __name__ == "__main__":
    asyncio.run(check_nas())
