import asyncio

from app.core.config import settings
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine


async def check_schema():
    engine = create_async_engine(settings.sqlalchemy_database_uri)
    async with engine.connect() as conn:
        tables = ['radcheck', 'radreply', 'radusergroup', 'radacct', 'radius_user_metadata']
        for table in tables:
            print(f"--- Schema for {table} ---")
            try:
                res = await conn.execute(text(f"""
                    SELECT column_name, data_type 
                    FROM information_schema.columns 
                    WHERE table_name = '{table}'
                """))
                columns = res.fetchall()
                for col in columns:
                    print(f"  {col[0]}: {col[1]}")
            except Exception as e:
                print(f"  Error reading {table}: {e}")
    await engine.dispose()

if __name__ == "__main__":
    asyncio.run(check_schema())
