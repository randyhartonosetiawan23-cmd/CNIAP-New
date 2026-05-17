import asyncio
import sys

sys.path.append("/app")

from app.core.cache import cache
from app.core.config import settings

async def main():
    print("Connecting to Redis securely...")
    await cache.init_cache()
    
# [2026-05-17] engineer@sistem.id
# CHANGE  : Replaced cache.client with cache.redis to match Cache class definition
# REASON  : Cache class encapsulates the redis connection in the .redis attribute
# IMPACT  : debug_keys.py scratch script
# REF     : none

    client = cache.redis
    
    # List all keys in REDIS_DB_GO (which is 0 or 1 depending on config)
    db_idx = settings.REDIS_DB_GO
    print(f"Inspecting keys in DB index {db_idx}...")
    
    # Get keys using the raw client
    keys = await client.keys("*")
    print(f"Found {len(keys)} keys in Redis.")
    for key in sorted(keys):
        key_str = key if isinstance(key, str) else key.decode("utf-8")
        k_type = await client.type(key_str)
        print(f"  Key: {key_str} | Type: {k_type}")
        if k_type == "string":
            val = await client.get(key_str)
            print(f"    Value: {val}")
        elif k_type == "hash":
            val = await client.hgetall(key_str)
            print(f"    Value: {val}")
            
    await cache.close()

if __name__ == "__main__":
    asyncio.run(main())
