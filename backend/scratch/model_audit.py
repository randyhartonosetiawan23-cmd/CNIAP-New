import asyncio
import sys
import os

# Add parent directory to path to find app module
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

# Import app.db.base to register all models
import app.db.base
from sqlmodel import SQLModel
from app.core.models.base import Base

def list_models():
    print("Tables registered in SQLModel.metadata:")
    for table_name in sorted(SQLModel.metadata.tables.keys()):
        print(f"- {table_name}")
    
    print("\nTables registered in Base.metadata:")
    for table_name in sorted(Base.metadata.tables.keys()):
        print(f"- {table_name}")

if __name__ == "__main__":
    list_models()
