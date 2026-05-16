import asyncio
import os
import sys

# Add backend to path
sys.path.append(os.path.join(os.getcwd(), 'backend'))

from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy import select
from app.domains.radius.models.radius_models import Nas
from app.core.config import settings

async def check_db():
    engine = create_async_engine(settings.sqlalchemy_database_uri)
    SessionLocal = async_sessionmaker(autocommit=False, autoflush=False, bind=engine, class_=AsyncSession)
    
    async with SessionLocal() as session:
        stmt = select(Nas.id, Nas.nasname, Nas.snmp_version).where(Nas.is_deleted == False)
        result = await session.execute(stmt)
        rows = result.all()
        
        print(f"--- DAFTAR NAS DI DATABASE ---")
        if not rows:
            print("Database Kosong!")
        for row in rows:
            print(f"ID: {row.id}, IP: {row.nasname}, SNMP: {row.snmp_version}")
            
if __name__ == "__main__":
    asyncio.run(check_db())
