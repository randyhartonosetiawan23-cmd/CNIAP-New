import asyncio
from sqlalchemy import text
from app.db.session import AsyncSessionLocal

async def main():
    async with AsyncSessionLocal() as session:
        # Get total active sessions
        res = await session.execute(text("SELECT COUNT(*) FROM radacct WHERE acctstoptime IS NULL"))
        count = res.scalar()
        print(f"Total Active Sessions: {count}")
        
        if count > 0:
            res = await session.execute(text("SELECT username, nasipaddress, acctsessionid FROM radacct WHERE acctstoptime IS NULL LIMIT 5"))
            for r in res:
                print(f"USER: {r.username} | NAS: {r.nasipaddress} | SID: {r.acctsessionid}")

if __name__ == "__main__":
    asyncio.run(main())
