import asyncio
import os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

# Dev Database URL (Default for development/docker-compose.dev.yml)
DB_URL = "postgresql+asyncpg://postgres:postgres@localhost:5432/db_cniap"

async def audit_dev():
    print(f"=== CNIAP DEV DATABASE STABILITY AUDIT ===")
    
    try:
        engine = create_async_engine(DB_URL)
        async with engine.connect() as conn:
            # 1. Check Table Count
            result = await conn.execute(text("SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';"))
            count = result.scalar()
            print(f"📊 Total tables in 'public': {count}")
            
            # 2. Check Custom Radius Tables
            custom_tables = [
                'nas', 'radius_profiles', 'radius_bandwidth_profiles', 
                'radius_user_metadata', 'radius_dictionary_vendors'
            ]
            print("\n🔍 Checking Custom CNIAP Tables:")
            for table in custom_tables:
                res = await conn.execute(text(f"SELECT exists (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = '{table}');"))
                exists = res.scalar()
                status = "✅" if exists else "❌ MISSING"
                print(f"  {status} {table}")
                
            # 3. Check FreeRADIUS Standard Tables
            radius_tables = ['radacct', 'radcheck', 'radreply', 'radgroupcheck', 'radgroupreply', 'radusergroup']
            print("\n🔍 Checking Standard Radius Tables:")
            for table in radius_tables:
                res = await conn.execute(text(f"SELECT exists (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = '{table}');"))
                exists = res.scalar()
                status = "✅" if exists else "❌ MISSING"
                print(f"  {status} {table}")

            # 4. Check for Migration State
            try:
                res = await conn.execute(text("SELECT version_num FROM alembic_version;"))
                version = res.scalar()
                print(f"\n🚀 Alembic Version: {version}")
            except:
                print("\n⚠️ Alembic table not found or empty.")

        await engine.dispose()
    except Exception as e:
        print(f"❌ Error connecting to dev DB: {e}")

if __name__ == "__main__":
    asyncio.run(audit_dev())
