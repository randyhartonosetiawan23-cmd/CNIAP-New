# [2026-05-18] engineer@sistem.id
# CHANGE  : Create check_redis_keys.py diagnostic script
# REASON  : Match the exact database indexes and keys for telemetry
# IMPACT  : Diagnostic visibility
# REF     : none

import asyncio
from app.core.cache import cache

async def main():
    await cache.init_cache()
    if not cache.redis:
        print("Redis not available.")
        return
        
    for db in [0, 1, 2]:
        print(f"\n--- Checking Redis DB {db} ---")
        # Direct connection to check database keys
        r = await cache._get_target_redis(db)
        if r:
            keys = await r.keys("telemetry:nas:*")
            print(f"Total keys matching telemetry:nas:*: {len(keys)}")
            for key in keys:
                # Get type
                t = await r.type(key)
                print(f"  {key} ({t})")
        else:
            print(f"Failed to connect to DB {db}")
            
    await cache.close()

if __name__ == "__main__":
    asyncio.run(main())
