import asyncio

from app.db.session import engine
from sqlalchemy import text


async def main():
    async with engine.connect() as conn:
        res = await conn.execute(text("SELECT nasname, shortname, ports, model, vendor, management_mac, firmware_version FROM nas"))
        rows = res.fetchall()
        print(f"Total NAS Count: {len(rows)}")
        for r in rows:
            print(f"IP: {r.nasname}, Short: {r.shortname}, Ports: {r.ports}, Model: {r.model}, Vendor: {r.vendor}, MAC: {r.management_mac}, FW: {r.firmware_version}")

if __name__ == "__main__":
    asyncio.run(main())
