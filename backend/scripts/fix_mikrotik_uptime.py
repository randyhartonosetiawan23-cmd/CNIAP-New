# [2026-05-17] engineer@sistem.id
# CHANGE  : Updated MikroTik uptime OID to sysUpTimeInstance and cleared Redis telemetry schema cache
# REASON  : hrSystemUptime.0 (1.3.6.1.2.1.25.1.1.0) is unreliable on some MikroTik versions and returned incorrect or zero uptime, causing 1-hour fallbacks.
# IMPACT  : Database nas_oid_catalog, Redis DB 2 schema keys, real-time telemetry poller
# REF     : none

import asyncio
from sqlalchemy import text
from app.db.session import AsyncSessionLocal
from app.core.config import settings
import redis.asyncio as redis

async def main():
    async with AsyncSessionLocal() as session:
        # [2026-05-18] engineer@sistem.id
        # CHANGE  : Updated fix_mikrotik_uptime.py to also change the 'cpu_load' table walk OID to leaf GET OID.
        # REASON  : Since the native SNMP poller only performs GET, it failed to fetch cpu_load. Changing it to get[1.3.6.1.2.1.25.3.3.1.2.1] fixes this.
        # IMPACT  : Database nas_oid_catalog, telemetry cache schema refresh.
        # REF     : none

        # 1. Update nas_oid_catalog uptime OID for MikroTik and Mikrotik vendors
        update_uptime = text("""
            UPDATE nas_oid_catalog 
            SET oid = 'get[1.3.6.1.2.1.1.3.0]', 
                zabbix_key = 'system.net.uptime[sysUpTime.0]' 
            WHERE (vendor ILIKE 'MikroTik' OR vendor ILIKE 'Mikrotik') 
              AND metric_name = 'uptime'
        """)
        result_uptime = await session.execute(update_uptime)

        # 2. Update nas_oid_catalog cpu_load OID for MikroTik and Mikrotik vendors to standard leaf GET
        update_cpu = text("""
            UPDATE nas_oid_catalog 
            SET oid = 'get[1.3.6.1.2.1.25.3.3.1.2.1]', 
                zabbix_key = 'system.cpu.load[hrProcessorLoad.1]' 
            WHERE (vendor ILIKE 'MikroTik' OR vendor ILIKE 'Mikrotik') 
              AND metric_name = 'cpu_load'
        """)
        result_cpu = await session.execute(update_cpu)

        await session.commit()
        print(f"Updated {result_uptime.rowcount} uptime rows and {result_cpu.rowcount} cpu_load rows in nas_oid_catalog.")

        # 3. Verify update
        select_query = text("""
            SELECT id, oid, metric_name, zabbix_key, vendor 
            FROM nas_oid_catalog 
            WHERE (vendor ILIKE 'MikroTik' OR vendor ILIKE 'Mikrotik') 
              AND metric_name IN ('uptime', 'cpu_load')
        """)
        verify = await session.execute(select_query)
        rows = verify.all()
        print("--- Verified MikroTik OID Catalog ---")
        for row in rows:
            print(f"ID: {row[0]}, OID: {row[1]}, Metric: {row[2]}, Key: {row[3]}, Vendor: {row[4]}")

    # 3. Clear Redis schema cache so the SNMP poller re-reads the schema immediately
    #settings.REDIS_URL is like redis://redis-service:6379/0 or similar.
    #Let's construct redis client for DB 2 (REDIS_DB_RUST)
    redis_url = settings.redis_uri
    # Parse DB from URL or use db=2
    # Typically we can connect via from_url
    print(f"Connecting to Redis at {redis_url}")
    db_idx = settings.REDIS_DB_RUST
    base_url = redis_url.rstrip('/')
    if '/' in base_url.split('://')[1]:
        parts = base_url.rsplit('/', 1)
        redis_url_db = f"{parts[0]}/{db_idx}"
    else:
        redis_url_db = f"{base_url}/{db_idx}"

    try:
        r = redis.from_url(redis_url_db, ssl_cert_reqs=None)
        # Find all telemetry schema keys
        keys = await r.keys("telemetry:nas:*:schema")
        if keys:
            print(f"Found {len(keys)} cached schema keys in Redis DB 2. Deleting to force refresh...")
            for key in keys:
                await r.delete(key)
                print(f"Deleted Redis key: {key.decode('utf-8')}")
        else:
            print("No cached schema keys found in Redis DB 2.")
        await r.close()
    except Exception as e:
        print(f"Failed to clear Redis cache: {e}")

if __name__ == "__main__":
    asyncio.run(main())
