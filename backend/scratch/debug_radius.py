import asyncio

from app.db.session import engine
from sqlalchemy import text


async def debug_radius_data():
    async with engine.connect() as conn:
        print("--- RadCheck (Passwords/Checks) ---")
        res = await conn.execute(text("SELECT username, attribute, value FROM radcheck LIMIT 10"))
        for row in res:
            print(row)

        print("\n--- RadPostAuth (Login Attempts) ---")
        res = await conn.execute(text("SELECT username, reply, authdate FROM radpostauth ORDER BY authdate DESC LIMIT 10"))
        for row in res:
            print(row)

        print("\n--- RadAcct (Sessions) ---")
        res = await conn.execute(text("SELECT username, acctstarttime, acctstoptime, acctinputoctets, acctoutputoctets FROM radacct ORDER BY acctstarttime DESC LIMIT 10"))
        for row in res:
            print(row)

        print("\n--- RadGroupReply (Profile Attributes) ---")
        res = await conn.execute(text("SELECT groupname, attribute, value FROM radgroupreply LIMIT 20"))
        for row in res:
            print(row)

if __name__ == "__main__":
    asyncio.run(debug_radius_data())
