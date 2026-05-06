
import asyncio
# Import base first to register all models
import app.db.base # noqa: F401
from sqlmodel import select
from app.core.db import async_session_factory
from app.domains.radius.models import Nas

async def check_nas_data():
    async with async_session_factory() as session:
        stmt = select(Nas)
        result = await session.execute(stmt)
        devices = result.scalars().all()
        
        print(f"Total NAS in DB: {len(devices)}")
        for nas in devices:
            # We use getattr because type_ might be masked or handled differently
            nas_type = getattr(nas, "type_", "UNKNOWN")
            print(f"ID: {nas.id}, Name: {nas.nasname}, Type: {nas_type} ({type(nas_type)})")
            
if __name__ == "__main__":
    asyncio.run(check_nas_data())
