# [2026-05-17] engineer@sistem.id
# CHANGE  : Dump all Redis keys
# REASON  : Locate any active telemetry, discovery, or schema keys
# IMPACT  : Diagnostic only
# REF     : none

import asyncio
from app.core.cache import cache
from app.core.config import settings

async def dump_db(db_index, name):
    print(f"--- Redis DB {db_index} ({name}) ---")
    r = await cache._get_target_redis(db_index=db_index)
    if r:
        # Use connection without decoding for safety
        keys = await r.keys("*")
        print(f"Total keys: {len(keys)}")
        for k in sorted(keys):
            k_str = k if isinstance(k, str) else k.decode('utf-8')
            t = await r.type(k)
            t_str = t.decode('utf-8') if isinstance(t, bytes) else str(t)
            print(f"  Key: {k_str} ({t_str})")
        if r is not cache.redis:
            await r.aclose()

async def main():
    await cache.init_cache()
    await dump_db(0, "DB 0 - Main/Rust/Go")
    await cache.close()

if __name__ == "__main__":
    asyncio.run(main())
