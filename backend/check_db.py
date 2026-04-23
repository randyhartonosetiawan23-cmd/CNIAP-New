
import asyncio
from sqlalchemy import inspect, text
from app.db.session import engine

async def check():
    async with engine.connect() as conn:
        def get_cols(sync_conn):
            return inspect(sync_conn).get_columns('radius_profiles')
        
        columns = await conn.run_sync(get_cols)
        print("Columns in radius_profiles:")
        for c in columns:
            print(f"- {c['name']}")

if __name__ == "__main__":
    asyncio.run(check())
