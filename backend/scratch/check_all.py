import asyncio
from sqlalchemy import text
from app.db.session import AsyncSessionLocal

async def check():
    async with AsyncSessionLocal() as session:
        count = (await session.execute(text("SELECT COUNT(*) FROM radacct"))).scalar()
        print(f"RadAcct Count: {count}")
        
        active = (await session.execute(text("SELECT COUNT(*) FROM radacct WHERE acctstoptime IS NULL"))).scalar()
        print(f"Active Sessions: {active}")
        
        print("\n--- radusergroup for Ujicoba ---")
        res = await session.execute(text("SELECT * FROM radusergroup WHERE username = 'Ujicoba'"))
        groups = res.all()
        for row in groups:
            print(row)
            
        if groups:
            groupnames = [row[2] if len(row) > 2 else row.groupname for row in groups]
            print(f"\n--- radgroupreply for {groupnames} ---")
            res = await session.execute(text(f"SELECT * FROM radgroupreply WHERE groupname IN {tuple(groupnames) if len(groupnames) > 1 else '(' + repr(groupnames[0]) + ')'}"))
            for row in res.all():
                print(row)

if __name__ == "__main__":
    asyncio.run(check())
