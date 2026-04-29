import asyncio
import os
import sys
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

# DB URL from environment or fallback
DB_URL = "postgresql+asyncpg://postgres:postgres@db:5432/db_cniap"
if os.path.exists("deployment/environments/prod/infrastructure.env"):
    with open("deployment/environments/prod/infrastructure.env") as f:
        for line in f:
            if line.startswith("POSTGRES_PASSWORD="):
                pw = line.split("=")[1].strip()
                DB_URL = f"postgresql+asyncpg://postgres:{pw}@db:5432/db_cniap"

async def deep_audit():
    engine = create_async_engine(DB_URL)
    
    async with engine.connect() as conn:
        print(f"=== DEEP DATABASE AUDIT (CNIAP STABILITY) ===")
        
        # 1. Check for tables without Primary Keys
        print(f"\n1. Checking for tables without Primary Keys...")
        query = text("""
            SELECT relname FROM pg_class c 
            JOIN pg_namespace n ON n.oid = c.relnamespace 
            WHERE n.nspname = 'public' AND c.relkind = 'r' 
            AND NOT EXISTS (SELECT 1 FROM pg_index i WHERE i.indrelid = c.oid AND i.indisprimary);
        """)
        result = await conn.execute(query)
        rows = result.fetchall()
        if not rows:
            print("✅ All tables have Primary Keys.")
        else:
            for row in rows:
                print(f"⚠️ Table '{row[0]}' has NO Primary Key.")

        # 2. Check for Broken Foreign Keys (orphaned rows)
        # This is expensive, we'll just check if FK constraints exist for critical tables
        print(f"\n2. Checking Foreign Key constraints for critical tables...")
        critical_tables = ['radacct', 'nas', 'radusergroup', 'radgroupcheck', 'radgroupreply']
        for table in critical_tables:
            query = text("""
                SELECT conname, confrelid::regclass FROM pg_constraint 
                WHERE conrelid = CAST(:t AS regclass) AND contype = 'f';
            """)
            result = await conn.execute(query, {"t": table})
            rows = result.fetchall()
            if rows:
                print(f"✅ Table '{table}' has {len(rows)} Foreign Key constraints.")
            else:
                print(f"ℹ️ Table '{table}' has NO Foreign Key constraints (Expected for some RADIUS tables).")

        # 3. Check for Duplicate Indexes
        print(f"\n3. Checking for Duplicate Indexes...")
        query = text("""
            SELECT pg_size_pretty(SUM(pg_relation_size(idx))) as size,
                   (array_agg(idx))[1] as idx1, (array_agg(idx))[2] as idx2,
                   (array_agg(idx))[1]::regclass as table
            FROM (
                SELECT indexrelid::regclass as idx, (indrelid::text ||E'\n'|| indclass::text ||E'\n'|| indkey::text ||E'\n'|| coalesce(indexprs::text,'') ||E'\n'|| coalesce(indpred::text,'')) as key
                FROM pg_index
            ) sub
            GROUP BY key HAVING count(*) > 1;
        """)
        result = await conn.execute(query)
        rows = result.fetchall()
        if not rows:
            print("✅ No duplicate indexes found.")
        else:
            for row in rows:
                print(f"⚠️ Duplicate index found on '{row[3]}': {row[1]} and {row[2]}")

        # 4. Check for Bloat (Approximate)
        print(f"\n4. Checking for table bloat (estimated)...")
        # Just checking if any table is exceptionally large without reason
        query = text("""
            SELECT relname, pg_size_pretty(pg_total_relation_size(relid)) 
            FROM pg_stat_user_tables 
            ORDER BY pg_total_relation_size(relid) DESC LIMIT 5;
        """)
        result = await conn.execute(query)
        rows = result.fetchall()
        for row in rows:
            print(f"📊 Table '{row[0]}': {row[1]}")

        # 5. Check TimescaleDB Hypertables
        print(f"\n5. Verifying TimescaleDB Hypertables...")
        query = text("SELECT hypertable_name FROM timescaledb_information.hypertables;")
        try:
            result = await conn.execute(query)
            rows = result.fetchall()
            if rows:
                print(f"✅ Found {len(rows)} hypertables: {', '.join([r[0] for r in rows])}")
            else:
                print("⚠️ No hypertables found (Is TimescaleDB initialized?)")
        except Exception as e:
            print(f"❌ TimescaleDB Error: {e}")

    await engine.dispose()
    print(f"\n=== AUDIT COMPLETE ===")

if __name__ == "__main__":
    asyncio.run(deep_audit())
