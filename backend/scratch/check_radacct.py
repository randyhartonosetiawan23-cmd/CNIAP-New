import asyncio
from sqlalchemy import text
from app.db.session import AsyncSessionLocal

async def check():
    async with AsyncSessionLocal() as session:
        count = (await session.execute(text("SELECT COUNT(*) FROM traffic_netflow_logs"))).scalar()
        print(f"Flow Logs Count: {count}")
        
        last = (await session.execute(text("SELECT timestamp FROM traffic_netflow_logs ORDER BY timestamp DESC LIMIT 1"))).scalar()
        print(f"Last Flow: {last}")

if __name__ == "__main__":
    asyncio.run(check())
