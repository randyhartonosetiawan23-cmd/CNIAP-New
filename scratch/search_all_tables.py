# [DATE: 2026-05-20] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Created search_all_tables.py to locate the user in the database
# REASON  : User 'muhammadzuhdipratama' was rejected by RADIUS with No Auth-Type
# IMPACT  : none (scratch script)
# REF     : none

import asyncio
import os
import sys
from sqlalchemy import text

sys.path.append(os.path.join(os.getcwd(), 'backend'))
from app.core.db import get_async_session

async def run():
    async with get_async_session() as session:
        # Find all tables
        res = await session.execute(text("SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = 'public'"))
        tables = [r[0] for r in res.fetchall()]
        
        print(f"Searching for 'muhammadzuhdipratama' across {len(tables)} tables...")
        for table in tables:
            try:
                # Find character columns
                col_res = await session.execute(text(f"""
                    SELECT column_name 
                    FROM information_schema.columns 
                    WHERE table_name = '{table}' 
                      AND data_type IN ('character varying', 'text', 'character')
                """))
                cols = [r[0] for r in col_res.fetchall()]
                if not cols:
                    continue
                
                # Construct query
                where_clause = " OR ".join([f"LOWER({col}) LIKE LOWER(:query)" for col in cols])
                query_str = f"SELECT * FROM {table} WHERE {where_clause} LIMIT 5"
                
                search_res = await session.execute(text(query_str), {"query": "%muhammadzuhdipratama%"})
                rows = search_res.fetchall()
                if rows:
                    print(f"\nFOUND in table '{table}':")
                    for row in rows:
                        print(row)
            except Exception as e:
                # Some tables might fail (like postgis or system tables)
                pass

if __name__ == "__main__":
    asyncio.run(run())
