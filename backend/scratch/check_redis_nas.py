import asyncio
import sys

import redis.asyncio as redis

sys.path.append("/home/ict-sysadmin/cniap-project/backend")
from app.core.config import settings


async def main():
    # Use the lowercase property from Settings
    uri = settings.redis_uri
    # redis.asyncio works better with a string URI
    r = redis.from_url(uri)
    # Check RUST database (DB 2 as per config)
    keys = await r.keys("telemetry:nas:*:state")
    print(f"Total dynamic NAS states in Redis: {len(keys)}")
    for k in keys:
        val = await r.get(k)
        print(f"Key: {k.decode()} | Value: {val.decode()}")
    await r.aclose()

if __name__ == "__main__":
    asyncio.run(main())
