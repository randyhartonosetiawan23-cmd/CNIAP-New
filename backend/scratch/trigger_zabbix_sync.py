import asyncio
import os
import sys
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

# Setup paths to import app modules
sys.path.append("/app")

from app.core.config import settings
from app.core.rabbitmq import rabbitmq_publisher
from app.domains.observability.services.zabbix_rpc_service import zabbix_rpc_service
from app.security.encryption import field_encryption

async def trigger_full_zabbix_sync():
    print("Starting full Zabbix sync trigger...")
    
    # Database setup using raw engine
    engine = create_async_engine(settings.sqlalchemy_database_uri)
    
    async with engine.connect() as conn:
        result = await conn.execute(text("SELECT id, nasname, community, shortname FROM nas WHERE is_deleted = false"))
        rows = result.fetchall()
        
        print(f"Found {len(rows)} active NAS devices in DB.")
        
        hosts = []
        for row in rows:
            nas_id, nasname, community, shortname = row
            
            # Decrypt Community
            try:
                raw_community = field_encryption.decrypt(community) if community else "public"
            except Exception as e:
                print(f"  [ERROR] Failed to decrypt community for {nasname}: {e}")
                raw_community = "public"
            
            hosts.append({
                "host": nasname,
                "name": shortname or nasname,
                "ip": nasname,
                "port": 161,
                "community": raw_community,
                "groups": ["NAS Devices", "MikroTik"],
                "templates": ["MikroTik by SNMP"]
            })
            print(f"  - Prepared {nasname}")

        if hosts:
            # We need to initialize rabbitmq_publisher since it's a global async object
            # usually initialized in app startup.
            # In a script, we might need to manually connect.
            # But rabbitmq_publisher.publish might work if it handles lazy connection.
            
            success = await zabbix_rpc_service.sync_hosts(hosts)
            if success:
                print(f"Successfully triggered sync for {len(hosts)} hosts.")
            else:
                print("Failed to trigger sync.")

    print("Trigger script completed.")
    await engine.dispose()

if __name__ == "__main__":
    asyncio.run(trigger_full_zabbix_sync())
