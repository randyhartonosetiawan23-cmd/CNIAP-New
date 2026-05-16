import asyncio
import sys
from sqlalchemy import text

# Add app to path
sys.path.append("/home/ict-sysadmin/cniap-project/backend")

from app.db.session import engine

async def reset_ml_tables():
    print("--- RESETTING ML TRAINING TABLES ---")
    async with engine.begin() as conn:
        # Drop tables with foreign keys first or use CASCADE
        await conn.execute(text("DROP TABLE IF EXISTS model_metrics_history CASCADE;"))
        await conn.execute(text("DROP TABLE IF EXISTS analytics_training_jobs CASCADE;"))
        print("Tables dropped successfully.")
    
    # Tables will be recreated by the app when it starts or via SQLModel metadata
    from app.domains.analytics.models.analytics_meta_model import SQLModel
    from app.domains.ai.models.ai_core_models import SQLModel as AI_SQLModel
    
    async with engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)
        # Note: SQLModel.metadata might not include AI_SQLModel if they are different metadata objects
        # But usually they share the same SQLModel.metadata if imported correctly
        await conn.run_sync(AI_SQLModel.metadata.create_all)
        print("Tables recreated with new schema.")

if __name__ == "__main__":
    asyncio.run(reset_ml_tables())
