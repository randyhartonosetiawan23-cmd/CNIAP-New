import asyncio
import sys
from sqlalchemy import text
sys.path.append("/home/ict-sysadmin/cniap-project/backend")
from app.db.session import session_scope

async def check_data():
    async with session_scope() as session:
        res = await session.execute(text("SELECT count(*), is_finalized FROM analytics_user_daily_usage GROUP BY is_finalized"))
        print(f"Counts by is_finalized: {res.all()}")
        
        res = await session.execute(text("SELECT min(usage_date), max(usage_date) FROM analytics_user_daily_usage"))
        print(f"Date range: {res.all()}")

if __name__ == "__main__":
    asyncio.run(check_data())
