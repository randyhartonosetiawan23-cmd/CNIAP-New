import asyncio
from app.db.session import engine
from sqlalchemy import text

async def analyze():
    async with engine.connect() as conn:
        print("--- NAS Inventory ---")
        res = await conn.execute(text("SELECT id, nasname, shortname FROM nas"))
        for r in res:
            print(f"ID: {r[0]} | IP: {r[1]} | Name: {r[2]}")
            
        print("\n--- RadAcct Distinct NAS IPs ---")
        res = await conn.execute(text("SELECT DISTINCT nasipaddress FROM radacct"))
        for r in res:
            print(f"IP: {r[0]}")

if __name__ == "__main__":
    asyncio.run(analyze())
