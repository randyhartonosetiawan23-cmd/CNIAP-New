import asyncio
import os
import sys

# [PATCH] Python 3.14 Compatibility
sys.path.append(os.path.abspath(os.path.join(os.getcwd(), "backend")))

from sqlmodel import SQLModel
from app.db.session import engine
from app.core.models.base import Base
import app.models  # Register all models

async def init_schema():
    print("🏗️ Initializing all missing tables...")
    async with engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)
        await conn.run_sync(Base.metadata.create_all)
    print("✅ All tables ensured.")

if __name__ == "__main__":
    asyncio.run(init_schema())
