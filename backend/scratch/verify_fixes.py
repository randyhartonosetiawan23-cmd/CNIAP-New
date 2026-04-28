import asyncio
from sqlalchemy import text
from app.db.session import engine

async def verify():
    async with engine.connect() as conn:
        print("--- RadGroupReply ---")
        res = await conn.execute(text("SELECT groupname, attribute, value FROM radgroupreply"))
        for row in res:
            print(row)
        
        print("\n--- RadUserGroup ---")
        res = await conn.execute(text("SELECT username, groupname FROM radusergroup"))
        for row in res:
            print(row)
            
        print("\n--- Access Devices ---")
        res = await conn.execute(text("SELECT id, mac_address, oauth_identity_id, status FROM access_devices"))
        for row in res:
            print(row)

if __name__ == "__main__":
    asyncio.run(verify())
