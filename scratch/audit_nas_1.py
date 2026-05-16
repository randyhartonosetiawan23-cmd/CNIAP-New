import asyncio
import os
import sys

# Add backend to path
sys.path.append(os.path.join(os.getcwd(), 'backend'))

from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker
from app.core.config import settings
from app.domains.radius.models.radius_models import Nas
from sqlalchemy import select

async def check():
    engine = create_async_engine(settings.sqlalchemy_database_uri)
    AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False)
    
    async with AsyncSessionLocal() as session:
        result = await session.execute(select(Nas).where(Nas.id == 1))
        nas = result.scalar()
        print(f"--- DB CHECK ID 1 ---")
        print(f"ID: {nas.id}")
        print(f"IP: {nas.nasname}")
        print(f"VER: {nas.snmp_version}")
        print(f"SEC_NAME: {nas.snmp_security_name}")
        print(f"AUTH_PROT: {nas.snmp_auth_protocol}")
        print(f"PRIV_PROT: {nas.snmp_priv_protocol}")
        print(f"MONITORED: {nas.is_monitored}")

if __name__ == "__main__":
    asyncio.run(check())
