# [2026-05-17] engineer@sistem.id
# CHANGE  : Query nas table details
# REASON  : Find exact vendor value for NAS 1 to verify union query fallback
# IMPACT  : Diagnostic only
# REF     : none

import asyncio
from sqlalchemy import text
from app.db.session import AsyncSessionLocal

async def main():
    async with AsyncSessionLocal() as session:
        result = await session.execute(text("SELECT id, nasname, shortname, vendor, description FROM nas WHERE id = 1"))
        row = result.first()
        print("--- NAS Table Row ---")
        if row:
            print(f"ID: {row[0]}, IP/Name: {row[1]}, Shortname: {row[2]}, Vendor: {row[3]}, Desc: {row[4]}")
        else:
            print("NAS 1 not found.")

if __name__ == "__main__":
    asyncio.run(main())
