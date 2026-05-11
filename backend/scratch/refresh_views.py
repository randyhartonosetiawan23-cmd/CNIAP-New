import asyncio

from app.db.session import engine
from sqlalchemy import text


async def refresh():
    # Use connection directly to set autocommit
    async with engine.connect() as conn:
        await conn.execution_options(isolation_level="AUTOCOMMIT")
        print("Refreshing analytics_hourly_usage...")
        await conn.execute(text("CALL refresh_continuous_aggregate('analytics_hourly_usage', NULL, NULL)"))
        print("Refreshing analytics_daily_usage...")
        await conn.execute(text("CALL refresh_continuous_aggregate('analytics_daily_usage', NULL, NULL)"))
        print("Refresh complete.")

if __name__ == "__main__":
    asyncio.run(refresh())
