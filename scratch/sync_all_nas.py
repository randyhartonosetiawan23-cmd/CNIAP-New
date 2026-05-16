import asyncio
import os
import sys

# Add backend to path
sys.path.append(os.path.join(os.getcwd(), 'backend'))

from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker
from app.core.config import settings
from app.domains.radius.services.nas_service import nas_service
from app.domains.radius.models.radius_models import Nas
from sqlalchemy import select

async def sync():
    engine = create_async_engine(settings.sqlalchemy_database_uri)
    AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False)
    
    async with AsyncSessionLocal() as session:
        # Get all non-deleted NAS
        result = await session.execute(select(Nas).where(Nas.is_deleted == False))
        nas_list = result.scalars().all()
        
        print(f"--- STARTING FORCE SYNC FOR {len(nas_list)} NAS DEVICES ---")
        for nas in nas_list:
            print(f"Syncing ID: {nas.id}, IP: {nas.nasname}, Version: {nas.snmp_version}")
            try:
                # Trigger unified sync helper
                await nas_service._sync_to_external_engines(nas)
                print(f"  [SUCCESS] Metadata and Zabbix sync triggered.")
            except Exception as e:
                print(f"  [ERROR] Failed to sync ID {nas.id}: {str(e)}")
        
        print("--- SYNC COMPLETE ---")

if __name__ == "__main__":
    asyncio.run(sync())
