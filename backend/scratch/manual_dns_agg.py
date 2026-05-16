
import asyncio

from app.tasks.dns_aggregation import aggregate_dns_logs_hourly


async def run_manual_agg():
    print("Running manual DNS aggregation...")
    result = await aggregate_dns_logs_hourly()
    print(f"Result: {result}")

if __name__ == "__main__":
    asyncio.run(run_manual_agg())
