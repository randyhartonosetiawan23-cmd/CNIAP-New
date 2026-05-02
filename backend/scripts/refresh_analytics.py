import asyncio
from sqlalchemy import text
from app.db.session import engine

async def refresh_aggregates():
    async with engine.connect() as conn:
        await conn.execution_options(isolation_level="AUTOCOMMIT")
        print("🔄 Refreshing continuous aggregates...")
        try:
            # Refresh Hourly
            print("Refreshing analytics_hourly_usage...")
            await conn.execute(text("CALL refresh_continuous_aggregate('analytics_hourly_usage', NULL, NULL)"))
            
            # Refresh Daily
            print("Refreshing analytics_daily_usage...")
            await conn.execute(text("CALL refresh_continuous_aggregate('analytics_daily_usage', NULL, NULL)"))
            
            # No commit needed for CALL in autocommit mode
            print("✅ Continuous aggregates refreshed successfully.")
        except Exception as e:
            print(f"❌ Error refreshing aggregates: {e}")

if __name__ == "__main__":
    asyncio.run(refresh_aggregates())
