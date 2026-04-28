import asyncio
from sqlalchemy import text
from app.db.session import engine

async def check_radius_sync():
    async with engine.connect() as conn:
        print("--- RADIUS Sync Verification ---")
        
        # Check Access Devices
        res = await conn.execute(text("SELECT count(*) FROM access_devices"))
        device_count = res.scalar()
        print(f"Access Devices: {device_count}")
        
        # Check RadCheck
        res = await conn.execute(text("SELECT count(*) FROM radcheck"))
        radcheck_count = res.scalar()
        print(f"RadCheck Entries: {radcheck_count}")
        
        # Check RadUserGroup
        res = await conn.execute(text("SELECT count(*) FROM radusergroup"))
        radgroup_count = res.scalar()
        print(f"RadUserGroup Entries: {radgroup_count}")
        
        # Check if they match (roughly)
        # Each device should have at least one radcheck entry (Cleartext-Password or Auth-Type)
        # and one radusergroup entry.
        
        if device_count > 0:
            res = await conn.execute(text("""
                SELECT ad.mac_address, rc.username, rug.groupname
                FROM access_devices ad
                LEFT JOIN radcheck rc ON rc.username = ad.mac_address
                LEFT JOIN radusergroup rug ON rug.username = ad.mac_address
                LIMIT 5
            """))
            print("Sample Sync Status:")
            for row in res:
                print(row)

if __name__ == "__main__":
    asyncio.run(check_radius_sync())
