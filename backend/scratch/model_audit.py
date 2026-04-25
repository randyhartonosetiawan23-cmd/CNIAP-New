import os
import sys

# Add parent directory to path to find app module
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

# Import app.db.base to register all models
from app.core.models.base import Base
from sqlmodel import SQLModel


def list_models():
    print("Tables registered in SQLModel.metadata:")
    for table_name in sorted(SQLModel.metadata.tables.keys()):
        print(f"- {table_name}")

    print("\nTables registered in Base.metadata:")
    for table_name in sorted(Base.metadata.tables.keys()):
        print(f"- {table_name}")

if __name__ == "__main__":
    list_models()
