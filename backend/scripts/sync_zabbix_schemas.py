# [2026-05-18] engineer@sistem.id
# CHANGE  : Script to manually trigger Zabbix template schema sync to Redis
# REASON  : Seed Redis schema keys for SNMP poller to populate active telemetry schema definitions.
# IMPACT  : Redis cache schema keys
# REF     : none

import asyncio
from app.db.session import AsyncSessionLocal
from app.domains.radius.services.nas_service import nas_service
from app.domains.radius.models.radius_models import Nas
from sqlalchemy import select
from app.core.cache import cache

async def main():
    await cache.init_cache()
    async with AsyncSessionLocal() as session:
        res = await session.execute(select(Nas).filter(Nas.is_deleted == False))
        devices = res.scalars().all()
        print(f"Syncing {len(devices)} active devices...")
        for nas in devices:
            print(f"Syncing schemas for NAS {nas.nasname} (ID: {nas.id})...")
            ok = await nas_service.sync_zabbix_template_to_redis(nas)
            if ok:
                print(f"  Successfully synced schema for {nas.nasname}")
            else:
                print(f"  Failed/No items to sync for {nas.nasname}")
    await cache.close()

if __name__ == "__main__":
    asyncio.run(main())
