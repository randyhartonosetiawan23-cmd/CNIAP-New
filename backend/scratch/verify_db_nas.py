import asyncio
import sys
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

# Setup paths to import app modules
sys.path.append("/app")

from app.core.config import settings

async def verify_db_nas():
    print("Verifying NAS data in Database...")
    engine = create_async_engine(settings.sqlalchemy_database_uri)
    
    async with engine.connect() as conn:
        result = await conn.execute(text("SELECT nasname, model, management_mac, vendor, firmware_version, zabbix_host_id FROM nas WHERE nasname = '20.10.10.26'"))
        row = result.fetchone()
        
        if row:
            nasname, model, mac, vendor, fw, z_id = row
            print(f"NAS: {nasname}")
            print(f"  Zabbix ID : {z_id}")
            print(f"  Model     : {model}")
            print(f"  MAC       : {mac}")
            print(f"  Vendor    : {vendor}")
            print(f"  Firmware  : {fw}")
        else:
            print("NAS 20.10.10.26 not found in DB.")

    await engine.dispose()

if __name__ == "__main__":
    asyncio.run(verify_db_nas())
