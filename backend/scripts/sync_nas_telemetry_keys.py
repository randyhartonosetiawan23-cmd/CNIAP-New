import asyncio
import asyncpg
from app.core.cache import cache
from app.core.config import settings

async def sync_nas_keys():
    print("Connecting to Redis...")
    await cache.init_cache()
    if not cache.redis:
        print("Redis connection failed.")
        return

    print("Connecting to Database...")
    conn = await asyncpg.connect(
        host=settings.POSTGRES_SERVER,
        port=settings.POSTGRES_PORT,
        user=settings.POSTGRES_USER,
        password=settings.POSTGRES_PASSWORD.get_secret_value(),
        database=settings.POSTGRES_DB
    )
    
    print("Fetching NAS from database...")
    rows = await conn.fetch("SELECT id, nasname, community FROM nas")
    
    count = 0
    for row in rows:
        nas_id = row['id']
        meta_key = f"nas:meta:{nas_id}"
        state_key = f"telemetry:nas:{nas_id}:state"
        
        # Set metadata
        await cache.redis.hset(
            meta_key,
            mapping={
                "ip": row['nasname'],
                "community": row['community'] or "public"
            }
        )
        
        # Initialize state if it doesn't exist
        await cache.redis.hsetnx(state_key, "status", "offline")
        count += 1
        
    print(f"Successfully seeded metadata and telemetry keys for {count} NAS devices.")
    await conn.close()
    await cache.close()

if __name__ == "__main__":
    asyncio.run(sync_nas_keys())
