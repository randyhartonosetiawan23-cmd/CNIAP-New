import asyncio
from app.db.session import engine
from sqlalchemy import text

async def update_nas():
    async with engine.connect() as conn:
        print("Updating GKT NAS IP to 10.200.0.254...")
        await conn.execute(text("UPDATE nas SET nasname = '10.200.0.254' WHERE shortname = 'GKT'"))
        await conn.commit()
        print("✅ Updated successfully.")

if __name__ == "__main__":
    asyncio.run(update_nas())
