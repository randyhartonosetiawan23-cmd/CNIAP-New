
import asyncio
from sqlalchemy import text
from app.db.session import engine

async def fix():
    async with engine.begin() as conn:
        print("Fixing RADIUS tables...")
        
        # radius_profiles
        await conn.execute(text("ALTER TABLE radius_profiles ADD COLUMN IF NOT EXISTS mikrotik_address_list VARCHAR(64)"))
        await conn.execute(text("ALTER TABLE radius_profiles ADD COLUMN IF NOT EXISTS mikrotik_group VARCHAR(64)"))
        await conn.execute(text("ALTER TABLE radius_profiles ADD COLUMN IF NOT EXISTS session_timeout INTEGER"))
        
        # radius_bandwidth_profiles
        await conn.execute(text("ALTER TABLE radius_bandwidth_profiles ADD COLUMN IF NOT EXISTS max_data_mb INTEGER"))
        
        # radcheck
        await conn.execute(text("ALTER TABLE radcheck ADD COLUMN IF NOT EXISTS comment VARCHAR(255)"))
        await conn.execute(text("ALTER TABLE radcheck ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW()"))
        await conn.execute(text("ALTER TABLE radcheck ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ"))
        await conn.execute(text("ALTER TABLE radcheck ADD COLUMN IF NOT EXISTS created_by VARCHAR(64)"))
        
        # radreply
        await conn.execute(text("ALTER TABLE radreply ADD COLUMN IF NOT EXISTS comment VARCHAR(255)"))
        await conn.execute(text("ALTER TABLE radreply ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW()"))
        await conn.execute(text("ALTER TABLE radreply ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ"))
        await conn.execute(text("ALTER TABLE radreply ADD COLUMN IF NOT EXISTS created_by VARCHAR(64)"))
        
        # radusergroup
        await conn.execute(text("ALTER TABLE radusergroup ADD COLUMN IF NOT EXISTS comment VARCHAR(255)"))
        await conn.execute(text("ALTER TABLE radusergroup ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW()"))
        
        print("All columns added successfully.")

if __name__ == "__main__":
    asyncio.run(fix())
