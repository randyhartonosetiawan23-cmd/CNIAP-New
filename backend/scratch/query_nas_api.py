# [2026-05-17] engineer@sistem.id
# CHANGE  : Query nas_service directly without HTTP requests
# REASON  : Bypasses auth credentials and directly validates Pydantic serialization
# IMPACT  : Diagnostic only
# REF     : none

import asyncio
import json
from app.db.session import AsyncSessionLocal
from app.domains.radius.services.nas_service import nas_service
from app.domains.radius.schemas.nas import NasRead

async def main():
    async with AsyncSessionLocal() as session:
        devices, total = await nas_service.get_multi_with_total(session)
        print("Total devices returned:", total)
        
        if devices:
            print("\n--- Direct SQLModel Attributes (first device) ---")
            device = devices[0]
            # Print attributes directly on SQLModel instance
            print("id:", device.id)
            print("nasname:", device.nasname)
            print("uptime_seconds:", getattr(device, "uptime_seconds", "MISSING"))
            print("uptime_human:", getattr(device, "uptime_human", "MISSING"))
            
            # Print dict attributes
            print("uptime_seconds in __dict__:", device.__dict__.get("uptime_seconds"))
            
            # Validate with NasRead schema
            print("\n--- NasRead Validation ---")
            try:
                nas_read = NasRead.model_validate(device)
                dumped = nas_read.model_dump(mode="json", by_alias=True)
                print(json.dumps(dumped, indent=2))
            except Exception as e:
                print("Validation failed:", str(e))

if __name__ == "__main__":
    asyncio.run(main())
