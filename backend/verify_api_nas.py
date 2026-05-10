
import asyncio
import os
import sys

# Add backend to path
sys.path.append("/app")

# Mock settings before importing app
os.environ["ENVIRONMENT"] = "development"
# Use container host name and password
os.environ["DATABASE_URL"] = "postgresql+asyncpg://postgres:postgres@cniap-v2-db-timescale:5432/db_cniap"

from app.domains.radius.services.nas_service import nas_service
from app.domains.radius.schemas.nas import NasRead
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker

async def check_api_data():
    # Use password in engine creation
    engine = create_async_engine("postgresql+asyncpg://postgres:postgres@cniap-v2-db-timescale:5432/db_cniap")
    async_session = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    
    async with async_session() as session:
        devices, total = await nas_service.get_multi_with_total(session)
        print(f"Total Devices: {total}")
        for d in devices:
            if d.nasname == "20.10.10.26":
                read_model = NasRead.model_validate(d)
                print(f"--- DEVICE 20.10.10.26 ---")
                print(f"Model (Registry)  : {read_model.model}")
                print(f"Vendor (Registry) : {read_model.vendor}")
                print(f"MAC (Registry)    : {read_model.management_mac}")
                print(f"Firmware (Reg)    : {read_model.firmware_version}")
                print(f"Real MAC (Tel)    : {read_model.mac_address}")
                print(f"Is Online         : {read_model.is_online}")
                print(f"Last Seen         : {read_model.last_seen}")

if __name__ == "__main__":
    asyncio.run(check_api_data())
