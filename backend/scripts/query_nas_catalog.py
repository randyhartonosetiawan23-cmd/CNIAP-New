# [2026-05-17] engineer@sistem.id
# CHANGE  : Query nas_oid_catalog to verify uptime catalog entries
# REASON  : Find where uptime is defined in the database schema catalog
# IMPACT  : Diagnostic only
# REF     : none

import asyncio
from sqlalchemy import text
from app.db.session import AsyncSessionLocal

async def main():
    async with AsyncSessionLocal() as session:
        # Print all OID catalog entries related to uptime
        result = await session.execute(text("SELECT id, oid, metric_name, zabbix_key, vendor FROM nas_oid_catalog WHERE metric_name ILIKE '%uptime%' OR oid LIKE '%1.3.6.1.2.1.1.3%'"))
        rows = result.all()
        print("--- Uptime OID Catalog Entries ---")
        for row in rows:
            print(f"ID: {row[0]}, OID: {row[1]}, Metric: {row[2]}, Key: {row[3]}, Vendor: {row[4]}")

if __name__ == "__main__":
    asyncio.run(main())
