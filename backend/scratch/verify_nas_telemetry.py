# [2026-05-08] Antigravity
# CHANGE  : Created verification script for NAS telemetry integration
# REASON  : User requested re-validation of integration and implementation
# IMPACT  : Validation of NasService, DeviceStatus JOIN, and NasRead schema flattening
# REF     : VALIDATION-NAS-TELEMETRY

import asyncio
import json
from datetime import datetime
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select, func

import sys
import os

# Add project root to path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.core.db import get_async_session
# Import models to register them in SQLModel/SQLAlchemy
from app.domains.topology.models.topology import Site, Room, Rack
from app.domains.radius.models import Nas, RadAcct, RadCheck, RadReply, RadGroupCheck, RadGroupReply, RadUserGroup
from app.domains.observability.models.monitoring_model import DeviceStatus
from app.domains.radius.services.nas_service import nas_service
from app.domains.radius.schemas.nas import NasRead

async def verify_telemetry_integration():
    print("=== [VALIDATION] NAS Telemetry Integration Audit ===")
    
    async with get_async_session() as session:
        # 1. Check if we have any NAS devices
        nas_count = (await session.execute(select(func.count()).select_from(Nas))).scalar()
        print(f"[1/4] Total NAS in DB: {nas_count}")
        
        if nas_count == 0:
            print("!!! No NAS found. Integration test skipped.")
            return

        # 2. Check if we have any DeviceStatus records
        status_count = (await session.execute(select(func.count()).select_from(DeviceStatus))).scalar()
        print(f"[2/4] Total DeviceStatus records: {status_count}")
        
        # 3. Test Service Layer JOIN (get_multi_with_total)
        print(f"[3/4] Testing NasService.get_multi_with_total() enriched JOIN...")
        nas_list, total = await nas_service.get_multi_with_total(session, limit=5)
        
        for i, nas_obj in enumerate(nas_list):
            # Check if telemetry attributes exist on the object (from the JOIN)
            has_telemetry = hasattr(nas_obj, "is_online")
            print(f"   Node {i+1}: {nas_obj.nasname} | Telemetry Joined: {has_telemetry}")
            
            if has_telemetry:
                print(f"     - Online: {nas_obj.is_online}")
                print(f"     - CPU: {getattr(nas_obj, 'cpu_percent', 'N/A')}%")
                print(f"     - Uptime Secs: {getattr(nas_obj, 'uptime_seconds', 'N/A')}")
        
        # 4. Test Schema Validation (NasRead)
        print(f"[4/4] Testing NasRead Pydantic Schema flattening...")
        for nas_obj in nas_list:
            # Pydantic validation
            try:
                nas_read = NasRead.model_validate(nas_obj)
                print(f"   Schema Validation: SUCCESS for {nas_read.nasname}")
                print(f"     - Uptime Human: {nas_read.uptime_human}")
                print(f"     - Traffic In: {nas_read.traffic_in_bps} bps")
                
                # Check if secret is masked
                if nas_read.secret == "********":
                    print(f"     - Security: Secret successfully masked.")
                else:
                    print(f"     - Security: !!! SECRET NOT MASKED: {nas_read.secret}")
            except Exception as e:
                print(f"   Schema Validation: !!! FAILED for {nas_obj.nasname}: {str(e)}")

if __name__ == "__main__":
    asyncio.run(verify_telemetry_integration())
