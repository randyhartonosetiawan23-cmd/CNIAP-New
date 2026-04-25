import os
import sys

# Add current directory to path
sys.path.append(os.getcwd())

try:
    from sqlalchemy.orm import configure_mappers
    from sqlmodel import SQLModel

    print("Attempting to configure mappers...")
    configure_mappers()
    print("✅ All mappers configured successfully. Relationships are valid.")

    # List all tables detected in metadata
    tables = SQLModel.metadata.tables.keys()
    print(f"Total tables in registry: {len(tables)}")

except Exception as e:
    print(f"❌ Mapper configuration failed: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)
