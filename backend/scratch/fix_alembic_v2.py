import asyncio
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from app.core.config import settings

async def run():
    engine = create_async_engine(settings.sqlalchemy_database_uri)
    async with engine.begin() as conn: # Use begin() for automatic commit
        await conn.execute(text("DELETE FROM alembic_version WHERE version_num = 'stabilize_db_fk_flow'"))
        print("Sent DELETE for 'stabilize_db_fk_flow'.")
        
        # Verify immediately
        res = await conn.execute(text("SELECT version_num FROM alembic_version"))
        versions = res.fetchall()
        print(f"Verified versions in DB: {versions}")
    await engine.dispose()

if __name__ == "__main__":
    asyncio.run(run())
