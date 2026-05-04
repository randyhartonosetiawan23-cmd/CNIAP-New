import asyncio
import os
import sys
import json
from sqlalchemy import text

sys.path.append(os.path.join(os.getcwd(), 'backend'))
from app.core.db import get_async_session
from app.domains.radius.schemas.nas import NasRead
from app.domains.radius.models.radius_models import Nas

async def run():
    async with get_async_session() as session:
        print("=== FINAL API SCHEMA VALIDATION ===")
        
        # Fetch the GKT NAS from the View (which SQLModel treats as a table)
        res = await session.execute(text("SELECT * FROM nas WHERE nasname = '20.10.10.26'"))
        row = res.mappings().first()
        
        if row:
            # Manually simulate Pydantic conversion that the API does
            nas_read = NasRead.model_validate(row)
            print(f"NAS: {nas_read.nasname}")
            print(f"Has Secret (Audit): {nas_read.has_secret}")
            print(f"Masked Secret: {nas_read.secret}")
            
            if nas_read.has_secret:
                print("\n[STATUS] SUCCESS: Security indicator is now GREEN.")
            else:
                print("\n[STATUS] FAILURE: Security indicator is still YELLOW/RED.")
        else:
            print("GKT NAS not found.")

if __name__ == "__main__":
    asyncio.run(run())
