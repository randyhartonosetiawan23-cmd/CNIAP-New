import asyncio
import os
import sys
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

# Setup paths to import app modules
sys.path.append("/app")

from app.core.config import settings
from app.core.cache import cache
from app.security.encryption import field_encryption

async def sync_all_nas():
    print("Starting manual NAS to Redis sync (Robust v3)...")
    
    # 1. Initialize Cache (connects to Redis with SSL if needed)
    await cache.init_cache()
    
    # 2. Database setup using raw engine
    engine = create_async_engine(settings.sqlalchemy_database_uri)
    
    async with engine.connect() as conn:
        result = await conn.execute(text("SELECT id, nasname, community, secret FROM nas WHERE is_deleted = false"))
        rows = result.fetchall()
        
        print(f"Found {len(rows)} active NAS devices in DB.")
        
        for row in rows:
            nas_id, nasname, community, secret = row
            print(f"Syncing NAS: {nasname} (ID: {nas_id})")
            
            # Decrypt Community
            try:
                raw_community = field_encryption.decrypt(community) if community else "public"
            except Exception as e:
                print(f"  [ERROR] Failed to decrypt community for {nasname}: {e}")
                raw_community = "public"
            
            # Sync metadata
            await cache.hset(
                f"nas:meta:{nas_id}",
                mapping={
                    "ip": nasname,
                    "community": raw_community,
                },
                db_index=settings.REDIS_DB_GO,
            )
            
            # Sync secret
            if secret:
                await cache.set(
                    f"nas:secret:{nasname}",
                    secret,
                    ttl=None,
                    db_index=settings.REDIS_DB_GO,
                )
            
            # Sync lookup
            await cache.set(
                f"nas:lookup:ip:{nasname}",
                str(nas_id),
                db_index=settings.REDIS_DB_GO,
            )
            
            # Sync state
            await cache.hset(
                f"telemetry:nas:{nas_id}:state",
                mapping={
                    "status": "offline",
                    "last_seen": "never",
                    "active_sessions": 0,
                },
                db_index=settings.REDIS_DB_GO,
            )
            
            print(f"  - Synced {nasname} (Community decrypted: {raw_community != community})")

    print("Manual sync completed.")
    await cache.close()
    await engine.dispose()

if __name__ == "__main__":
    asyncio.run(sync_all_nas())
