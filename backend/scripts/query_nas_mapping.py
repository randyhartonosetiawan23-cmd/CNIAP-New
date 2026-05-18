# [2026-05-17] engineer@sistem.id
# CHANGE  : Query nas_oid_mapping table
# REASON  : Find active mappings for NAS device 1
# IMPACT  : Diagnostic only
# REF     : none

import asyncio
from sqlalchemy import text
from app.db.session import AsyncSessionLocal

async def main():
    async with AsyncSessionLocal() as session:
        result = await session.execute(text("""
            SELECT m.id, m.nas_id, m.catalog_id, m.polling_interval, m.enabled, c.oid, c.metric_name, c.vendor
            FROM nas_oid_mapping m
            JOIN nas_oid_catalog c ON m.catalog_id = c.id
            WHERE m.nas_id = 1
        """))
        rows = result.all()
        print("--- Active SNMP Catalog Mappings for NAS 1 ---")
        for row in rows:
            print(f"Mapping ID: {row[0]}, NAS ID: {row[1]}, Catalog ID: {row[2]}, Interval: {row[3]}, Enabled: {row[4]}, OID: {row[5]}, Metric: {row[6]}, Vendor: {row[7]}")

if __name__ == "__main__":
    asyncio.run(main())
