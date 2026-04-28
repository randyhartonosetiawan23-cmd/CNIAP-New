import asyncio
from sqlalchemy import text
from app.db.session import AsyncSessionLocal

async def check():
    async with AsyncSessionLocal() as session:
        print("--- Columns ---")
        res = await session.execute(text("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'nas'"))
        for row in res.all():
            print(row)
            
        print("\n--- Indexes ---")
        res = await session.execute(text("SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'radacct'"))
        for row in res.all():
            print(row)
            
        print("\n--- Constraints ---")
        res = await session.execute(text("""
            SELECT conname, pg_get_constraintdef(c.oid) 
            FROM pg_constraint c 
            JOIN pg_namespace n ON n.oid = c.connamespace 
            WHERE conrelid = 'radacct'::regclass
        """))
        for row in res.all():
            print(row)

if __name__ == "__main__":
    asyncio.run(check())
