# [2026-05-17] engineer@sistem.id
# CHANGE  : Query nas_oid_catalog for MikroTik entries
# REASON  : Find exact OIDs mapped to MikroTik devices
# IMPACT  : Diagnostic only
# REF     : none

import asyncio
from sqlalchemy import text
from app.db.session import AsyncSessionLocal

async def main():
    async with AsyncSessionLocal() as session:
        result = await session.execute(text("SELECT id, oid, metric_name, zabbix_key, vendor FROM nas_oid_catalog WHERE vendor ILIKE '%mikrotik%'"))
        rows = result.all()
        print("--- MikroTik OID Catalog Entries ---")
        for row in rows:
            print(f"ID: {row[0]}, OID: {row[1]}, Metric: {row[2]}, Key: {row[3]}, Vendor: {row[4]}")

if __name__ == "__main__":
    asyncio.run(main())
