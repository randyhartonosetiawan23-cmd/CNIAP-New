import asyncio

from app.core.config import settings
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine


async def main() -> None:
    engine = create_async_engine(str(settings.sqlalchemy_database_uri))
    async with engine.connect() as conn:
        result = await conn.execute(
            text(
                "SELECT hypertable_name, int_partitions, num_chunks FROM timescaledb_information.hypertables WHERE hypertable_name = 'traffic_flow_stats';",
            ),
        )
        for _row in result:
            pass

        result = await conn.execute(
            text(
                "SELECT hypertable_name, schedule_interval, config FROM timescaledb_information.jobs WHERE proc_name = 'policy_retention';",
            ),
        )
        for _row in result:
            pass


if __name__ == "__main__":
    asyncio.run(main())
