import asyncio
import os
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker
from sqlalchemy import text
import subprocess

# RADIUS Constants
RADIUS_SECRET = "Sejak2009@cniap#radius"
RADIUS_SERVER = "127.0.0.1"
DATABASE_URL = "postgresql+asyncpg://postgres:postgres@127.0.0.1:5432/db_cniap?ssl=disable"

# Test User
TEST_USERNAME = "py_tester_2026"
TEST_PASSWORD = "SecretPassword123!"

async def setup_test_user():
    print(f"[*] Setting up test user: {TEST_USERNAME}")
    engine = create_async_engine(DATABASE_URL)
    async_session = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    
    async with async_session() as session:
        # Clean up existing
        await session.execute(text("DELETE FROM radcheck WHERE username = :u"), {"u": TEST_USERNAME})
        await session.execute(text("DELETE FROM radius_user_metadata WHERE username = :u"), {"u": TEST_USERNAME})
        
        # Insert into radcheck
        await session.execute(
            text("INSERT INTO radcheck (username, attribute, op, value) VALUES (:u, 'Cleartext-Password', ':=', :p)"),
            {"u": TEST_USERNAME, "p": TEST_PASSWORD}
        )
        
        # Insert into metadata
        await session.execute(
            text("INSERT INTO radius_user_metadata (username, full_name, is_active, is_deleted) VALUES (:u, 'Python E2E Tester', true, false)"),
            {"u": TEST_USERNAME}
        )
        
        await session.commit()
    print("[+] Test user created in database.")
    await engine.dispose()

def run_radtest():
    print(f"[*] Running radtest for user {TEST_USERNAME}...")
    # Using docker exec to run radtest inside the container
    cmd = [
        "docker", "exec", "cniap-v2-auth-radius",
        "radtest", TEST_USERNAME, TEST_PASSWORD, "127.0.0.1", "0", RADIUS_SECRET
    ]
    
    try:
        result = subprocess.run(cmd, capture_output=True, text=True)
        print("\n--- Radtest Output ---")
        print(result.stdout)
        if result.stderr:
            print("--- Error ---")
            print(result.stderr)
        
        if "Access-Accept" in result.stdout:
            print("\n[SUCCESS] RADIUS Authentication works!")
        else:
            print("\n[FAILURE] RADIUS Authentication failed.")
            
    except Exception as e:
        print(f"[ERROR] Failed to run radtest: {e}")

async def main():
    try:
        await setup_test_user()
        # Wait a bit for RADIUS to pick up changes if not using SQL (but we are using SQL)
        run_radtest()
    except Exception as e:
        print(f"[CRITICAL] Test failed: {e}")

if __name__ == "__main__":
    asyncio.run(main())
