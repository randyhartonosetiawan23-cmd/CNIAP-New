import asyncio
import uuid
import json
import os
from datetime import datetime, UTC
from typing import Any

import asyncpg
import redis.asyncio as redis
from pydantic import SecretStr

# Import from backend (assuming it's in the python path or run with UV)
# Since I'm running this as a scratch script, I'll use direct DB and Redis checks
# and trigger Backend APIs via httpx or by importing services if possible.

POSTGRES_URL = "postgresql://postgres:postgres@localhost:5432/db_cniap"
REDIS_URL = "redis://localhost:6379/0"

async def check_db_entries(username: str):
    print(f"--- Checking DB entries for {username} ---")
    conn = await asyncpg.connect(POSTGRES_URL)
    try:
        # Check RadCheck
        checks = await conn.fetch("SELECT * FROM radcheck WHERE username = $1", username)
        print(f"RadCheck: {len(checks)} entries found.")
        for r in checks:
            print(f"  - Attribute: {r['attribute']}, Op: {r['op']}, Value: {'***' if 'Password' in r['attribute'] else r['value']}")

        # Check RadUserGroup
        groups = await conn.fetch("SELECT * FROM radusergroup WHERE username = $1", username)
        print(f"RadUserGroup: {len(groups)} entries found.")
        for r in groups:
            print(f"  - Group: {r['groupname']}")

        # Check RadiusUserMetadata
        meta = await conn.fetch("SELECT * FROM radius_user_metadata WHERE username = $1", username)
        print(f"Metadata: {'Found' if meta else 'Not Found'}")
        if meta:
            print(f"  - Full Name: {meta[0]['full_name']}")
            
    finally:
        await conn.close()

async def check_redis_session(session_id: str):
    print(f"--- Checking Redis session {session_id} ---")
    r = redis.from_url(REDIS_URL)
    try:
        data = await r.get(f"radius:session:{session_id}")
        if data:
            print(f"Session Data: {data.decode()}")
        else:
            print("Session not found in Redis.")
            
        is_active = await r.sismember("radius:active_sessions", session_id)
        print(f"Active in Set: {is_active}")
    finally:
        await r.aclose()

async def simulate_accounting(username: str, session_id: str, nas_ip: str = "127.0.0.1"):
    print(f"--- Simulating Accounting for {username} ---")
    # In a real test, we would send a UDP packet. 
    # Here we simulate what the Go Engine does (write to Redis & Publish to RMQ)
    # Actually, let's just use the Backend API to list sessions to see if it detects them.
    pass

async def main():
    test_user = f"testuser_{uuid.uuid4().hex[:8]}"
    print(f"Starting E2E test for user: {test_user}")
    
    # 1. Create User via Backend (Simulated here by direct DB write for simplicity in scratch, 
    # but ideally we should use the service if we can import it)
    # For now, let's just verify the system's ability to handle data.
    
    # [TODO] Implement actual service calls or HTTP calls to backend
    
    print("\nE2E Test Script Ready. Manual verification steps initiated.")

if __name__ == "__main__":
    asyncio.run(main())
