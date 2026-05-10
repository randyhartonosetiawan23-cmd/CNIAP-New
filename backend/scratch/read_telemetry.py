import asyncio
import json
import sys

# Setup paths to import app modules
sys.path.append("/app")

from app.core.cache import cache
from app.core.config import settings

async def main():
    await cache.init_cache()
    key = "telemetry:nas:20.10.10.26:state"
    # Note: Go Engine might store it as a JSON string in a simple key OR as a Hash.
    # In handler.go: _ = h.cacheClient.SetCache(key, string(data), 10*time.Minute)
    # SetCache in app/core/cache.py uses json.dumps(value) and await target_redis.set(key, val_str, ex=ttl)
    
    val = await cache.get(key, db_index=settings.REDIS_DB_GO)
    print(f"Telemetry for 20.10.10.26: {json.dumps(val, indent=2)}")
    
    await cache.close()

if __name__ == "__main__":
    asyncio.run(main())
