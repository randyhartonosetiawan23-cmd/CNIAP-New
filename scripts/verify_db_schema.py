import asyncio
import os
import sys
from datetime import datetime
from typing import Any

from sqlalchemy import inspect, text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel, Session, create_engine, select

# Add backend to path to import models
sys.path.append(os.path.join(os.getcwd(), "backend"))

# Import models to ensure they are registered in SQLModel.metadata
try:
    from app.domains.radius.models.radius_models import RadAcct, Nas, RadNasReload
    print("✅ Models imported successfully")
except ImportError as e:
    print(f"❌ Failed to import models: {e}")
    sys.exit(1)

# DB URL from environment or fallback
DB_URL = "postgresql+asyncpg://postgres:postgres@db:5432/db_cniap"
if os.path.exists("deployment/environments/prod/infrastructure.env"):
    with open("deployment/environments/prod/infrastructure.env") as f:
        for line in f:
            if line.startswith("POSTGRES_PASSWORD="):
                pw = line.split("=")[1].strip()
                DB_URL = f"postgresql+asyncpg://postgres:{pw}@db:5432/db_cniap"

async def verify_schema():
    engine = create_async_engine(DB_URL)
    
    async with engine.connect() as conn:
        print(f"--- Verifying Tables ---")
        
        # 1. Check if all model tables exist
        for table_name in SQLModel.metadata.tables:
            result = await conn.execute(
                text("SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = :t)"),
                {"t": table_name}
            )
            exists = result.scalar()
            if exists:
                print(f"✅ Table '{table_name}' exists")
            else:
                print(f"❌ Table '{table_name}' MISSING")

        # 2. Check critical columns in radacct
        print(f"\n--- Checking 'radacct' columns ---")
        result = await conn.execute(
            text("SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_name = 'radacct'")
        )
        cols = {row[0]: (row[1], row[2]) for row in result.fetchall()}
        
        expected_radacct = ["groupname", "acctsessionid", "acctuniqueid", "username"]
        for col in expected_radacct:
            if col in cols:
                print(f"✅ radacct.{col} exists ({cols[col][0]})")
            else:
                print(f"❌ radacct.{col} MISSING")

        # 3. Check critical columns in nas
        print(f"\n--- Checking 'nas' columns ---")
        result = await conn.execute(
            text("SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_name = 'nas'")
        )
        cols = {row[0]: (row[1], row[2]) for row in result.fetchall()}
        
        expected_nas = ["is_enabled", "is_deleted", "snmp_version"]
        for col in expected_nas:
            if col in cols:
                print(f"✅ nas.{col} exists ({cols[col][0]})")
            else:
                print(f"❌ nas.{col} MISSING")

        # 4. Check indexes
        print(f"\n--- Checking critical indexes ---")
        critical_indexes = [
            "ix_radacct_active_session",
            "ix_nas_is_deleted"
        ]
        for idx in critical_indexes:
            result = await conn.execute(
                text("SELECT EXISTS (SELECT FROM pg_indexes WHERE indexname = :idx)"),
                {"idx": idx}
            )
            exists = result.scalar()
            if exists:
                print(f"✅ Index '{idx}' exists")
            else:
                print(f"❌ Index '{idx}' MISSING")

    await engine.dispose()

if __name__ == "__main__":
    asyncio.run(verify_schema())
