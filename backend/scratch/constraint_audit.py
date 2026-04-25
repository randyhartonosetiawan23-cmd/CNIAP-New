import asyncio
import sys
import os

# Add parent directory to path to find app module
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

# Import app.db.base to register all models
import app.db.base
from sqlmodel import SQLModel
from app.core.models.base import Base
from app.db.session import engine
from sqlalchemy import inspect

async def check_constraints():
    print("--- Constraint & Index Audit ---")
    
    async with engine.connect() as conn:
        def get_inspector(sync_conn):
            return inspect(sync_conn)
        
        inspector = await conn.run_sync(get_inspector)
        
        # Aggregate all metadata
        metadata_list = [SQLModel.metadata, Base.metadata]
        
        for metadata in metadata_list:
            for table_name, table in metadata.tables.items():
                if table_name == 'sqlmodel':
                    continue
                
                print(f"\nChecking constraints for: {table_name}")
                
                # Get DB unique constraints
                try:
                    db_unique = await conn.run_sync(lambda sync_conn: inspect(sync_conn).get_unique_constraints(table_name))
                    db_unique_names = {c['name'] for c in db_unique}
                    
                    # Get model unique constraints
                    # This is harder to extract from table.constraints easily in a generic way,
                    # but we can check if expected ones exist.
                except Exception:
                    pass

                # Check Indexes
                try:
                    db_indexes = await conn.run_sync(lambda sync_conn: inspect(sync_conn).get_indexes(table_name))
                    print(f"  Indexes: {[idx['name'] for idx in db_indexes]}")
                except Exception:
                    pass

if __name__ == "__main__":
    asyncio.run(check_constraints())
