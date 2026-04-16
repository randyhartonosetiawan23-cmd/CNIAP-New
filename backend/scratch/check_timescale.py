import asyncio
import os
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy import text
from app.core.config import settings

async def main():
    engine = create_async_engine(str(settings.sqlalchemy_database_uri))
    async with engine.connect() as conn:
        print("Checking Hypertable 'traffic_flow_stats'...")
        result = await conn.execute(text("SELECT hypertable_name, int_partitions, num_chunks FROM timescaledb_information.hypertables WHERE hypertable_name = 'traffic_flow_stats';"))
        for row in result:
            print(dict(row._mapping))
            
        print("\nChecking Retention Policies...")
        result = await conn.execute(text("SELECT hypertable_name, schedule_interval, config FROM timescaledb_information.jobs WHERE proc_name = 'policy_retention';"))
        for row in result:
            print(dict(row._mapping))

if __name__ == "__main__":
    asyncio.run(main())
