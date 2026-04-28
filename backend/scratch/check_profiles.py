import asyncio
from sqlalchemy import text
from app.db.session import engine

async def check_profiles():
    async with engine.connect() as conn:
        print("--- Radius Profiles ---")
        res = await conn.execute(text("SELECT id, name, bandwidth_profile_id FROM radius_profiles"))
        for row in res:
            print(row)
        
        print("\n--- Bandwidth Profiles ---")
        res = await conn.execute(text("SELECT id, name, download_limit, upload_limit FROM radius_bandwidth_profiles"))
        for row in res:
            print(row)

        print("\n--- RadUserGroup ---")
        res = await conn.execute(text("SELECT username, groupname FROM radusergroup"))
        for row in res:
            print(row)

if __name__ == "__main__":
    asyncio.run(check_profiles())
